import { describe, expect, it } from "vitest";
import { approveOrReject, ContractRevertError, disburse, repay } from "@/lib/contract/loanContract";
import { buildAmortizationSchedule, calculateEmi } from "@/lib/finance";
import {
  GENESIS_PREV_HASH,
  computeBlockHash,
  computePayloadHash,
} from "@/lib/ledger/hash";
import { verifyLedgerChain, type LedgerBlock } from "@/lib/ledger/verify";
import { scoreLoan } from "@/lib/ml/score";
import { computeCidV1, sha256Bytes } from "@/lib/storage/cid";

describe("end-to-end lending lifecycle flow", () => {
  it("walks register -> apply -> score -> approve -> agreement -> disburse -> repay -> failed repay -> verify -> tamper", async () => {
    const chain: LedgerBlock[] = [];
    const append = (
      eventType: string,
      loanId: string | null,
      actorId: string | null,
      actorRole: string,
      payload: Record<string, unknown>,
    ) => {
      const seq = chain.length;
      const prevHash = seq === 0 ? GENESIS_PREV_HASH : chain[seq - 1].hash;
      const createdAt = new Date(Date.UTC(2026, 11, 18, 12, 0, seq));
      const payloadHash = computePayloadHash(payload);
      const hash = computeBlockHash({
        seq,
        prevHash,
        eventType,
        payload,
        timestamp: createdAt.toISOString(),
      });
      chain.push({
        seq,
        loanId,
        eventType,
        actorId,
        actorRole,
        payload,
        payloadHash,
        prevHash,
        hash,
        createdAt,
      });
    };

    const borrowerId = "borrower-e2e";
    const lenderId = "lender-e2e";
    const loanId = "loan-e2e";

    // 1. Genesis & identity registration
    append("GENESIS", null, null, "system", { message: "genesis" });
    append("IDENTITY_REGISTERED", null, borrowerId, "borrower", { userId: borrowerId, role: "borrower" });

    // 2. Apply & ML score
    const amount = 20000;
    const tenureMonths = 2;
    const annualRateBps = 1200;
    const emi = calculateEmi(amount, annualRateBps, tenureMonths);
    const schedule = buildAmortizationSchedule(amount, annualRateBps, tenureMonths);

    const score = scoreLoan({
      monthlyIncome: 60000,
      requestedAmount: amount,
      tenureMonths,
      existingEmiDebt: 2000,
      onTimeRepaymentRatio: 0.98,
      employmentYears: 4,
      priorDefaults: 0,
    });
    expect(score.riskBand).toBe("Low");
    append("LOAN_APPLIED", loanId, borrowerId, "borrower", { loanId, amount, tenureMonths });
    append("RISK_SCORED", loanId, borrowerId, "system", {
      loanId,
      riskScore: score.trustScore,
      riskBand: score.riskBand,
    });

    // 3. Lender approves
    const loanState = {
      id: loanId,
      borrowerId,
      status: "RISK_SCORED" as const,
      amount,
      annualRateBps,
      tenureMonths,
      emiAmount: emi,
      outstandingPrincipal: amount,
    };
    const decision = approveOrReject(loanState, { id: lenderId, role: "lender" }, "APPROVED", "Strong synthetic profile");
    expect(decision.nextStatus).toBe("APPROVED");
    append("DECISION", loanId, lenderId, "lender", { loanId, decision: "APPROVED", reason: decision.decisionReason });

    // 4. Store agreement (CIDv1 + SHA-256)
    const agreementBytes = new TextEncoder().encode(`Agreement for ${loanId}`);
    const cid = await computeCidV1(agreementBytes);
    const sha256 = sha256Bytes(agreementBytes);
    expect(cid.startsWith("bafk")).toBe(true);
    append("DOCUMENT_STORED", loanId, lenderId, "lender", { loanId, cid, sha256, kind: "LOAN_AGREEMENT" });

    // 5. Disburse
    const disbursed = disburse({ ...loanState, status: "APPROVED" }, { id: lenderId, role: "lender" });
    expect(disbursed.nextStatus).toBe("DISBURSED");
    append("CONTRACT_DISBURSED", loanId, lenderId, "lender", { loanId, amount });

    // 6. Repay installment 1
    const inst1 = {
      id: "rep-1",
      installmentNo: 1,
      amount: schedule[0].amount,
      principalPart: schedule[0].principalPart,
      interestPart: schedule[0].interestPart,
      status: "PENDING" as const,
    };
    const rep1 = repay({ ...loanState, status: "DISBURSED" }, { id: borrowerId, role: "borrower" }, inst1.amount, inst1);
    expect(rep1.nextStatus).toBe("REPAYING");
    append("CONTRACT_REPAYMENT", loanId, borrowerId, "borrower", {
      loanId,
      installmentNo: 1,
      amount: inst1.amount,
    });

    // 7. Failed repay (overpayment) -> recorded as CONTRACT_REJECTED_ACTION
    let failedCode = "";
    try {
      repay(
        { ...loanState, status: "REPAYING", outstandingPrincipal: rep1.nextOutstandingPrincipal },
        { id: borrowerId, role: "borrower" },
        inst1.amount + 5000,
        {
          id: "rep-2",
          installmentNo: 2,
          amount: schedule[1].amount,
          principalPart: schedule[1].principalPart,
          interestPart: schedule[1].interestPart,
          status: "PENDING",
        },
      );
    } catch (err) {
      failedCode = (err as ContractRevertError).code;
      append("CONTRACT_REJECTED_ACTION", loanId, borrowerId, "borrower", {
        loanId,
        errorCode: failedCode,
      });
    }
    expect(failedCode).toBe("ERR_OVERPAYMENT");

    // 8. Verify intact chain
    const verified = verifyLedgerChain(chain);
    expect(verified.valid).toBe(true);
    expect(verified.checkedCount).toBe(9);

    // 9. Simulate tampering in-memory and detect it
    const tampered = chain.map((b) => ({ ...b, payload: { ...b.payload } }));
    tampered[3].payload.riskScore = 900;
    const tamperCheck = verifyLedgerChain(tampered);
    expect(tamperCheck.valid).toBe(false);
    expect(tamperCheck.firstBrokenSeq).toBe(3);
  });
});
