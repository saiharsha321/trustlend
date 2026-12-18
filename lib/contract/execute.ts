import { asc, eq } from "drizzle-orm";
import { loanProducts, loans, repayments, users } from "@/db/schema";
import { getDb } from "@/lib/db";
import {
  ContractRevertError,
  approveOrReject,
  disburse,
  repay,
  type ContractActor,
} from "@/lib/contract/loanContract";
import { appendLedgerEvent } from "@/lib/ledger";
import { generateLoanAgreementBytes, storeDocumentBytes } from "@/lib/storage/documents";

async function recordRejection(
  loanId: string,
  actor: ContractActor,
  action: string,
  error: ContractRevertError,
) {
  await appendLedgerEvent({
    loanId,
    eventType: "CONTRACT_REJECTED_ACTION",
    actorId: actor.id,
    actorRole: actor.role,
    payload: {
      loanId,
      action,
      errorCode: error.code,
      reason: error.message,
    },
  });
}

export async function executeContractDecision(
  loanId: string,
  actor: ContractActor,
  decision: "APPROVED" | "REJECTED",
  reason: string,
) {
  const db = getDb();
  try {
    return await db.transaction(async (tx) => {
      const [loan] = await tx.select().from(loans).where(eq(loans.id, loanId)).limit(1).for("update");
      if (!loan) throw new ContractRevertError("ERR_LOAN_NOT_FOUND", "Loan not found.");

      const result = approveOrReject(loan, actor, decision, reason);
      const now = new Date();
      const [updated] = await tx
        .update(loans)
        .set({
          status: result.nextStatus,
          decisionBy: result.decisionBy,
          decisionReason: result.decisionReason,
          approvedAt: result.nextStatus === "APPROVED" ? now : null,
          updatedAt: now,
        })
        .where(eq(loans.id, loanId))
        .returning();

      await appendLedgerEvent(
        {
          loanId,
          eventType: "DECISION",
          actorId: actor.id,
          actorRole: actor.role,
          payload: {
            loanId,
            decision: result.nextStatus,
            reason: result.decisionReason,
          },
        },
        tx,
      );

      if (result.nextStatus === "APPROVED") {
        const [borrower] = await tx
          .select({ fullName: users.fullName, did: users.did })
          .from(users)
          .where(eq(users.id, loan.borrowerId))
          .limit(1);
        const [product] = await tx
          .select({ name: loanProducts.name })
          .from(loanProducts)
          .where(eq(loanProducts.id, loan.productId))
          .limit(1);

        const agreementBytes = generateLoanAgreementBytes({
          loanId,
          borrowerName: borrower?.fullName ?? "Demo Borrower",
          borrowerDid: borrower?.did ?? "did:trustlend:demo",
          productName: product?.name ?? "Demo Loan",
          amount: loan.amount,
          annualRateBps: loan.annualRateBps,
          tenureMonths: loan.tenureMonths,
          emiAmount: loan.emiAmount,
          approvedAt: now,
        });

        await storeDocumentBytes({
          loanId,
          uploadedBy: actor.id,
          actorRole: actor.role,
          kind: "LOAN_AGREEMENT",
          fileName: `loan-agreement-${loanId.slice(0, 8)}.txt`,
          mediaType: "text/plain",
          bytes: agreementBytes,
          executor: tx,
        });
      }

      return updated;
    });
  } catch (err) {
    if (err instanceof ContractRevertError && err.code !== "ERR_LOAN_NOT_FOUND") {
      await recordRejection(loanId, actor, `DECISION_${decision}`, err);
    }
    throw err;
  }
}

export async function executeContractDisburse(loanId: string, actor: ContractActor) {
  const db = getDb();
  try {
    return await db.transaction(async (tx) => {
      const [loan] = await tx.select().from(loans).where(eq(loans.id, loanId)).limit(1).for("update");
      if (!loan) throw new ContractRevertError("ERR_LOAN_NOT_FOUND", "Loan not found.");

      const result = disburse(loan, actor);
      const now = new Date();
      const [updated] = await tx
        .update(loans)
        .set({
          status: result.nextStatus,
          outstandingPrincipal: result.outstandingPrincipal,
          disbursedAt: now,
          updatedAt: now,
        })
        .where(eq(loans.id, loanId))
        .returning();

      await appendLedgerEvent(
        {
          loanId,
          eventType: "CONTRACT_DISBURSED",
          actorId: actor.id,
          actorRole: actor.role,
          payload: {
            loanId,
            amount: loan.amount,
            emiAmount: loan.emiAmount,
            disbursedAt: now.toISOString(),
          },
        },
        tx,
      );

      return updated;
    });
  } catch (err) {
    if (err instanceof ContractRevertError && err.code !== "ERR_LOAN_NOT_FOUND") {
      await recordRejection(loanId, actor, "DISBURSE", err);
    }
    throw err;
  }
}

export async function executeContractRepay(loanId: string, actor: ContractActor, amount: number) {
  const db = getDb();
  try {
    return await db.transaction(async (tx) => {
      const [loan] = await tx.select().from(loans).where(eq(loans.id, loanId)).limit(1).for("update");
      if (!loan) throw new ContractRevertError("ERR_LOAN_NOT_FOUND", "Loan not found.");

      const schedule = await tx
        .select()
        .from(repayments)
        .where(eq(repayments.loanId, loanId))
        .orderBy(asc(repayments.installmentNo))
        .for("update");

      const nextInstallment = schedule.find((r) => r.status !== "PAID") ?? null;
      const result = repay(loan, actor, amount, nextInstallment);
      const now = new Date();

      await tx
        .update(repayments)
        .set({
          status: "PAID",
          paidAt: now,
        })
        .where(eq(repayments.id, result.installmentId));

      const [updated] = await tx
        .update(loans)
        .set({
          status: result.nextStatus,
          outstandingPrincipal: result.nextOutstandingPrincipal,
          closedAt: result.closed ? now : null,
          updatedAt: now,
        })
        .where(eq(loans.id, loanId))
        .returning();

      await appendLedgerEvent(
        {
          loanId,
          eventType: "CONTRACT_REPAYMENT",
          actorId: actor.id,
          actorRole: actor.role,
          payload: {
            loanId,
            installmentNo: result.installmentNo,
            amount,
            principalPart: result.principalPart,
            interestPart: result.interestPart,
            outstandingPrincipal: result.nextOutstandingPrincipal,
          },
        },
        tx,
      );

      if (result.closed) {
        await appendLedgerEvent(
          {
            loanId,
            eventType: "LOAN_CLOSED",
            actorId: actor.id,
            actorRole: "system",
            payload: {
              loanId,
              closedAt: now.toISOString(),
            },
          },
          tx,
        );
      }

      return updated;
    });
  } catch (err) {
    if (err instanceof ContractRevertError && err.code !== "ERR_LOAN_NOT_FOUND") {
      await recordRejection(loanId, actor, "REPAY", err);
    }
    throw err;
  }
}
