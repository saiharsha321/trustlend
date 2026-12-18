import { asc, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { loanDocuments, loanProducts, loans, repayments, users } from "@/db/schema";
import { getCurrentSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { buildAmortizationSchedule, calculateEmi } from "@/lib/finance";
import { hasSameOrigin, jsonError } from "@/lib/http";
import { appendLedgerEvent } from "@/lib/ledger";
import { scoreLoan } from "@/lib/ml/score";

const createLoanSchema = z.object({
  productId: z.string().uuid("Select a valid loan product."),
  amount: z.number().int().min(1000).max(10_000_000),
  tenureMonths: z.number().int().min(1).max(120),
  purpose: z.string().trim().min(5, "Describe the loan purpose (at least 5 characters).").max(500),
  monthlyIncome: z.number().int().min(1000, "Monthly income must be at least 1,000 demo INR.").max(10_000_000),
  existingEmiDebt: z.number().int().min(0).max(10_000_000),
  onTimeRepaymentRatio: z.number().min(0).max(1),
  employmentYears: z.number().min(0).max(60),
  priorDefaults: z.number().int().min(0).max(20),
  syntheticAcknowledged: z.literal(true, {
    message: "Please confirm you are submitting synthetic demo data only.",
  }),
});

export async function GET() {
  const session = await getCurrentSession();
  if (!session) return jsonError("Sign in to view loans.", 401);

  const db = getDb();
  const baseQuery = db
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
    .innerJoin(loanProducts, eq(loans.productId, loanProducts.id));

  const loanRows =
    session.user.role === "borrower"
      ? await baseQuery.where(eq(loans.borrowerId, session.user.id)).orderBy(desc(loans.createdAt))
      : await baseQuery.orderBy(desc(loans.createdAt));

  if (!loanRows.length) {
    return Response.json({ loans: [] });
  }

  const loanIds = loanRows.map((l) => l.id);
  const [allRepayments, allDocs] = await Promise.all([
    db
      .select()
      .from(repayments)
      .where(inArray(repayments.loanId, loanIds))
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
      .where(inArray(loanDocuments.loanId, loanIds)),
  ]);

  const repaymentsByLoan = new Map<string, typeof allRepayments>();
  for (const r of allRepayments) {
    const list = repaymentsByLoan.get(r.loanId) ?? [];
    list.push(r);
    repaymentsByLoan.set(r.loanId, list);
  }

  const docsByLoan = new Map<string, typeof allDocs>();
  for (const d of allDocs) {
    if (!d.loanId) continue;
    const list = docsByLoan.get(d.loanId) ?? [];
    list.push(d);
    docsByLoan.set(d.loanId, list);
  }

  const enriched = loanRows.map((loan) => ({
    ...loan,
    repayments: repaymentsByLoan.get(loan.id) ?? [],
    documents: docsByLoan.get(loan.id) ?? [],
  }));

  return Response.json({ loans: enriched });
}

export async function POST(request: Request) {
  if (!hasSameOrigin(request)) return jsonError("Request origin could not be verified.", 403);
  const session = await getCurrentSession();
  if (!session) return jsonError("Sign in to apply for a loan.", 401);
  if (session.user.role !== "borrower") {
    return jsonError("Only borrowers can submit loan applications.", 403);
  }

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return jsonError("Invalid application payload.", 400);
  }

  const parsed = createLoanSchema.safeParse(input);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message ?? "Check your loan application fields.", 400);
  }

  const data = parsed.data;
  const db = getDb();

  const [product] = await db
    .select()
    .from(loanProducts)
    .where(eq(loanProducts.id, data.productId))
    .limit(1);

  if (!product || !product.active) {
    return jsonError("Selected loan product is not available.", 400);
  }
  if (data.amount < product.minAmount || data.amount > product.maxAmount) {
    return jsonError(
      `Amount must be between ${product.minAmount} and ${product.maxAmount} demo INR for ${product.name}.`,
      400,
    );
  }
  if (data.tenureMonths < product.minTenureMonths || data.tenureMonths > product.maxTenureMonths) {
    return jsonError(
      `Tenure must be between ${product.minTenureMonths} and ${product.maxTenureMonths} months for ${product.name}.`,
      400,
    );
  }

  const emiAmount = calculateEmi(data.amount, product.annualRateBps, data.tenureMonths);
  const schedule = buildAmortizationSchedule(data.amount, product.annualRateBps, data.tenureMonths);
  const scored = scoreLoan({
    monthlyIncome: data.monthlyIncome,
    requestedAmount: data.amount,
    tenureMonths: data.tenureMonths,
    existingEmiDebt: data.existingEmiDebt,
    onTimeRepaymentRatio: data.onTimeRepaymentRatio,
    employmentYears: data.employmentYears,
    priorDefaults: data.priorDefaults,
  });

  const created = await db.transaction(async (tx) => {
    const [loan] = await tx
      .insert(loans)
      .values({
        borrowerId: session.user.id,
        productId: product.id,
        amount: data.amount,
        tenureMonths: data.tenureMonths,
        purpose: data.purpose,
        monthlyIncome: data.monthlyIncome,
        existingEmiDebt: data.existingEmiDebt,
        onTimeRepaymentRatio: data.onTimeRepaymentRatio,
        employmentYears: data.employmentYears,
        priorDefaults: data.priorDefaults,
        status: "RISK_SCORED",
        riskScore: scored.trustScore,
        riskBand: scored.riskBand,
        riskExplanation: scored.explanation,
        annualRateBps: product.annualRateBps,
        emiAmount,
        outstandingPrincipal: data.amount,
      })
      .returning();

    const now = Date.now();
    await tx.insert(repayments).values(
      schedule.map((item) => ({
        loanId: loan.id,
        installmentNo: item.installmentNo,
        amount: item.amount,
        principalPart: item.principalPart,
        interestPart: item.interestPart,
        status: "PENDING" as const,
        dueDate: new Date(now + item.installmentNo * 30 * 24 * 60 * 60 * 1000),
      })),
    );

    await appendLedgerEvent(
      {
        loanId: loan.id,
        eventType: "LOAN_APPLIED",
        actorId: session.user.id,
        actorRole: session.user.role,
        payload: {
          loanId: loan.id,
          productId: product.id,
          amount: data.amount,
          tenureMonths: data.tenureMonths,
          annualRateBps: product.annualRateBps,
        },
      },
      tx,
    );

    await appendLedgerEvent(
      {
        loanId: loan.id,
        eventType: "RISK_SCORED",
        actorId: session.user.id,
        actorRole: "system",
        payload: {
          loanId: loan.id,
          riskScore: scored.trustScore,
          riskBand: scored.riskBand,
          probabilityOfDefault: scored.probabilityOfDefault,
          modelVersion: scored.explanation.modelVersion,
        },
      },
      tx,
    );

    return loan;
  });

  return Response.json({ loan: created }, { status: 201 });
}
