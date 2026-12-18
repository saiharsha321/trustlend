import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { loanDocuments, loanProducts, loans, repayments, users } from "@/db/schema";
import { getCurrentSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { jsonError } from "@/lib/http";

export async function GET(_request: Request, context: RouteContext<"/api/loans/[id]">) {
  const session = await getCurrentSession();
  if (!session) return jsonError("Sign in to view this loan.", 401);

  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) return jsonError("Invalid loan ID.", 400);

  const db = getDb();
  const [loan] = await db
    .select({
      id: loans.id,
      borrowerId: loans.borrowerId,
      borrowerName: users.fullName,
      borrowerEmail: users.email,
      borrowerDid: users.did,
      productId: loans.productId,
      productName: loanProducts.name,
      amount: loans.amount,
      tenureMonths: loans.tenureMonths,
      purpose: loans.purpose,
      monthlyIncome: loans.monthlyIncome,
      existingEmiDebt: loans.existingEmiDebt,
      onTimeRepaymentRatio: loans.onTimeRepaymentRatio,
      employmentYears: loans.employmentYears,
      priorDefaults: loans.priorDefaults,
      status: loans.status,
      riskScore: loans.riskScore,
      riskBand: loans.riskBand,
      riskExplanation: loans.riskExplanation,
      decisionBy: loans.decisionBy,
      decisionReason: loans.decisionReason,
      annualRateBps: loans.annualRateBps,
      emiAmount: loans.emiAmount,
      outstandingPrincipal: loans.outstandingPrincipal,
      approvedAt: loans.approvedAt,
      disbursedAt: loans.disbursedAt,
      closedAt: loans.closedAt,
      createdAt: loans.createdAt,
      updatedAt: loans.updatedAt,
    })
    .from(loans)
    .innerJoin(users, eq(loans.borrowerId, users.id))
    .innerJoin(loanProducts, eq(loans.productId, loanProducts.id))
    .where(eq(loans.id, id))
    .limit(1);

  if (!loan) return jsonError("Loan not found.", 404);
  if (session.user.role === "borrower" && loan.borrowerId !== session.user.id) {
    return jsonError("You do not have access to this loan.", 403);
  }

  const [schedule, documents] = await Promise.all([
    db
      .select()
      .from(repayments)
      .where(eq(repayments.loanId, id))
      .orderBy(asc(repayments.installmentNo)),
    db
      .select({
        id: loanDocuments.id,
        loanId: loanDocuments.loanId,
        cid: loanDocuments.cid,
        kind: loanDocuments.kind,
        sha256: loanDocuments.sha256,
        storageBackend: loanDocuments.storageBackend,
        fileName: loanDocuments.fileName,
        mediaType: loanDocuments.mediaType,
        sizeBytes: loanDocuments.sizeBytes,
        createdAt: loanDocuments.createdAt,
      })
      .from(loanDocuments)
      .where(eq(loanDocuments.loanId, id)),
  ]);

  return Response.json({
    loan: {
      ...loan,
      repayments: schedule,
      documents,
    },
  });
}
