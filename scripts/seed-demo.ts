import { loadEnvConfig } from "@next/env";
import { hash } from "bcryptjs";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { SignJWT } from "jose";
import { randomUUID } from "node:crypto";
import postgres from "postgres";
import {
  casBlobs,
  ledgerEvents,
  loanDocuments,
  loanProducts,
  loans,
  repayments,
  users,
  type RiskExplanation,
} from "../db/schema";
import { buildAmortizationSchedule, calculateEmi } from "../lib/finance";
import { computeBlockHash, computePayloadHash, GENESIS_PREV_HASH } from "../lib/ledger/hash";
import { scoreLoan } from "../lib/ml/score";
import { computeCidV1, sha256Bytes } from "../lib/storage/cid";

loadEnvConfig(process.cwd());

const DEMO_USERS = [
  {
    fullName: "Aarav Mehta (Demo Borrower)",
    email: "borrower@demo.trustlend.local",
    password: "DemoBorrower#2026",
    role: "borrower" as const,
  },
  {
    fullName: "Lena Iyer (Demo Lender)",
    email: "lender@demo.trustlend.local",
    password: "DemoLender#2026",
    role: "lender" as const,
  },
  {
    fullName: "Vikram Rao (Demo Admin)",
    email: "admin@demo.trustlend.local",
    password: "DemoAdmin#2026",
    role: "admin" as const,
  },
  {
    fullName: "Maya Nair (Demo Auditor)",
    email: "auditor@demo.trustlend.local",
    password: "DemoAuditor#2026",
    role: "auditor" as const,
  },
];

const DEMO_PRODUCTS = [
  {
    name: "MSME Working Capital",
    minAmount: 10000,
    maxAmount: 250000,
    minTenureMonths: 3,
    maxTenureMonths: 24,
    annualRateBps: 1200,
  },
  {
    name: "Micro-Enterprise Equipment",
    minAmount: 25000,
    maxAmount: 500000,
    minTenureMonths: 6,
    maxTenureMonths: 36,
    annualRateBps: 1350,
  },
  {
    name: "Short-Term Inventory Bridge",
    minAmount: 5000,
    maxAmount: 100000,
    minTenureMonths: 3,
    maxTenureMonths: 12,
    annualRateBps: 1050,
  },
];

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  const identitySecret = process.env.IDENTITY_SECRET;
  if (!databaseUrl || !identitySecret || identitySecret.length < 32) {
    throw new Error("Set DATABASE_URL and a 32+ character IDENTITY_SECRET before running db:seed:demo.");
  }

  const client = postgres(databaseUrl, { prepare: false, max: 1, connect_timeout: 10 });
  const db = drizzle(client);

  try {
    const userMap = new Map<string, { id: string; did: string; fullName: string; role: string }>();

    for (const u of DEMO_USERS) {
      const [existing] = await db.select().from(users).where(eq(users.email, u.email)).limit(1);
      if (existing) {
        userMap.set(u.role, {
          id: existing.id,
          did: existing.did,
          fullName: existing.fullName,
          role: existing.role,
        });
        continue;
      }
      const id = randomUUID();
      const did = `did:trustlend:${randomUUID()}`;
      const credential = await new SignJWT({
        did,
        name: u.fullName,
        role: u.role,
        issuedAt: new Date().toISOString(),
      })
        .setProtectedHeader({ alg: "HS256", typ: "JWT" })
        .setIssuer("TrustLend Demo Issuer")
        .setSubject(id)
        .setIssuedAt()
        .setExpirationTime("10y")
        .sign(new TextEncoder().encode(identitySecret));

      await db.insert(users).values({
        id,
        fullName: u.fullName,
        email: u.email,
        passwordHash: await hash(u.password, 12),
        role: u.role,
        did,
        identityCredential: credential,
        isActive: true,
      });

      userMap.set(u.role, { id, did, fullName: u.fullName, role: u.role });
      console.log(`Seeded ${u.role}: ${u.email}`);
    }

    const productIds: string[] = [];
    for (const p of DEMO_PRODUCTS) {
      const [existing] = await db.select().from(loanProducts).where(eq(loanProducts.name, p.name)).limit(1);
      if (existing) {
        productIds.push(existing.id);
      } else {
        const [inserted] = await db.insert(loanProducts).values(p).returning({ id: loanProducts.id });
        productIds.push(inserted.id);
        console.log(`Seeded loan product: ${p.name}`);
      }
    }

    const existingLoans = await db.select({ id: loans.id }).from(loans).limit(1);
    if (existingLoans.length > 0) {
      console.log("Loans already exist; skipping sample loan seeding.");
      return;
    }

    const borrower = userMap.get("borrower")!;
    const lender = userMap.get("lender")!;

    let nextSeq = 0;
    let prevHash = GENESIS_PREV_HASH;
    const existingHead = await db.select({ seq: ledgerEvents.seq, hash: ledgerEvents.hash }).from(ledgerEvents);
    if (existingHead.length > 0) {
      const sorted = existingHead.sort((a, b) => b.seq - a.seq);
      nextSeq = sorted[0].seq + 1;
      prevHash = sorted[0].hash;
    }

    async function writeEvent(
      loanId: string | null,
      eventType: string,
      actorId: string | null,
      actorRole: string,
      payload: Record<string, unknown>,
    ) {
      const ts = new Date();
      const payloadHash = computePayloadHash(payload);
      const blockHash = computeBlockHash({
        seq: nextSeq,
        prevHash,
        eventType,
        payload,
        timestamp: ts.toISOString(),
      });
      await db.insert(ledgerEvents).values({
        seq: nextSeq,
        loanId,
        eventType,
        actorId,
        actorRole,
        payload,
        payloadHash,
        prevHash,
        hash: blockHash,
        createdAt: ts,
      });
      prevHash = blockHash;
      nextSeq += 1;
    }

    if (nextSeq === 0) {
      await writeEvent(null, "GENESIS", null, "system", { message: "TrustLend hash-linked ledger genesis block" });
    }

    // 1. RISK_SCORED loan (ready for lender decision)
    const loan1Id = randomUUID();
    const s1 = scoreLoan({
      monthlyIncome: 52000,
      requestedAmount: 45000,
      tenureMonths: 12,
      existingEmiDebt: 3500,
      onTimeRepaymentRatio: 0.96,
      employmentYears: 4,
      priorDefaults: 0,
    });
    const emi1 = calculateEmi(45000, 1200, 12);
    await db.insert(loans).values({
      id: loan1Id,
      borrowerId: borrower.id,
      productId: productIds[0],
      amount: 45000,
      tenureMonths: 12,
      purpose: "Synthetic demo: retail inventory restocking",
      monthlyIncome: 52000,
      existingEmiDebt: 3500,
      onTimeRepaymentRatio: 0.96,
      employmentYears: 4,
      priorDefaults: 0,
      status: "RISK_SCORED",
      riskScore: s1.trustScore,
      riskBand: s1.riskBand,
      riskExplanation: s1.explanation as RiskExplanation,
      annualRateBps: 1200,
      emiAmount: emi1,
      outstandingPrincipal: 45000,
    });
    await db.insert(repayments).values(
      buildAmortizationSchedule(45000, 1200, 12).map((r) => ({
        loanId: loan1Id,
        installmentNo: r.installmentNo,
        amount: r.amount,
        principalPart: r.principalPart,
        interestPart: r.interestPart,
        status: "PENDING" as const,
      })),
    );
    await writeEvent(loan1Id, "LOAN_APPLIED", borrower.id, "borrower", { loanId: loan1Id, amount: 45000 });
    await writeEvent(loan1Id, "RISK_SCORED", borrower.id, "system", {
      loanId: loan1Id,
      riskScore: s1.trustScore,
      riskBand: s1.riskBand,
    });

    // 2. APPROVED loan (ready for disbursement)
    const loan2Id = randomUUID();
    const s2 = scoreLoan({
      monthlyIncome: 70000,
      requestedAmount: 80000,
      tenureMonths: 12,
      existingEmiDebt: 5000,
      onTimeRepaymentRatio: 0.98,
      employmentYears: 5,
      priorDefaults: 0,
    });
    const emi2 = calculateEmi(80000, 1350, 12);
    await db.insert(loans).values({
      id: loan2Id,
      borrowerId: borrower.id,
      productId: productIds[1],
      amount: 80000,
      tenureMonths: 12,
      purpose: "Synthetic demo: commercial sewing unit upgrade",
      monthlyIncome: 70000,
      existingEmiDebt: 5000,
      onTimeRepaymentRatio: 0.98,
      employmentYears: 5,
      priorDefaults: 0,
      status: "APPROVED",
      riskScore: s2.trustScore,
      riskBand: s2.riskBand,
      riskExplanation: s2.explanation as RiskExplanation,
      decisionBy: lender.id,
      decisionReason: "Low-risk score with strong synthetic cashflow.",
      approvedAt: new Date(),
      annualRateBps: 1350,
      emiAmount: emi2,
      outstandingPrincipal: 80000,
    });
    await db.insert(repayments).values(
      buildAmortizationSchedule(80000, 1350, 12).map((r) => ({
        loanId: loan2Id,
        installmentNo: r.installmentNo,
        amount: r.amount,
        principalPart: r.principalPart,
        interestPart: r.interestPart,
        status: "PENDING" as const,
      })),
    );
    await writeEvent(loan2Id, "LOAN_APPLIED", borrower.id, "borrower", { loanId: loan2Id, amount: 80000 });
    await writeEvent(loan2Id, "RISK_SCORED", borrower.id, "system", {
      loanId: loan2Id,
      riskScore: s2.trustScore,
      riskBand: s2.riskBand,
    });
    await writeEvent(loan2Id, "DECISION", lender.id, "lender", {
      loanId: loan2Id,
      decision: "APPROVED",
      reason: "Low-risk score with strong synthetic cashflow.",
    });

    // 3. REPAYING loan (2 of 6 installments paid, with agreement document + full ledger history)
    const loan3Id = randomUUID();
    const s3 = scoreLoan({
      monthlyIncome: 48000,
      requestedAmount: 30000,
      tenureMonths: 6,
      existingEmiDebt: 2000,
      onTimeRepaymentRatio: 0.95,
      employmentYears: 3,
      priorDefaults: 0,
    });
    const schedule3 = buildAmortizationSchedule(30000, 1050, 6);
    const emi3 = calculateEmi(30000, 1050, 6);
    const paidPrincipal = schedule3[0].principalPart + schedule3[1].principalPart;
    await db.insert(loans).values({
      id: loan3Id,
      borrowerId: borrower.id,
      productId: productIds[2],
      amount: 30000,
      tenureMonths: 6,
      purpose: "Synthetic demo: seasonal stock purchase",
      monthlyIncome: 48000,
      existingEmiDebt: 2000,
      onTimeRepaymentRatio: 0.95,
      employmentYears: 3,
      priorDefaults: 0,
      status: "REPAYING",
      riskScore: s3.trustScore,
      riskBand: s3.riskBand,
      riskExplanation: s3.explanation as RiskExplanation,
      decisionBy: lender.id,
      decisionReason: "Approved for short-term synthetic bridge.",
      approvedAt: new Date(),
      disbursedAt: new Date(),
      annualRateBps: 1050,
      emiAmount: emi3,
      outstandingPrincipal: 30000 - paidPrincipal,
    });
    await db.insert(repayments).values(
      schedule3.map((r, idx) => ({
        loanId: loan3Id,
        installmentNo: r.installmentNo,
        amount: r.amount,
        principalPart: r.principalPart,
        interestPart: r.interestPart,
        status: idx < 2 ? ("PAID" as const) : ("PENDING" as const),
        paidAt: idx < 2 ? new Date() : null,
      })),
    );

    const agreementBytes = new TextEncoder().encode(
      `TRUSTLEND DEMO LOAN AGREEMENT\nLoan: ${loan3Id}\nBorrower: ${borrower.fullName}\nAmount: 30000 demo INR\n`,
    );
    const cid3 = await computeCidV1(agreementBytes);
    const sha3 = sha256Bytes(agreementBytes);
    await db.insert(casBlobs).values({
      cid: cid3,
      sha256: sha3,
      contentBase64: Buffer.from(agreementBytes).toString("base64"),
      sizeBytes: agreementBytes.byteLength,
    });
    await db.insert(loanDocuments).values({
      loanId: loan3Id,
      uploadedBy: lender.id,
      kind: "LOAN_AGREEMENT",
      cid: cid3,
      sha256: sha3,
      storageBackend: "local-cas",
      fileName: `loan-agreement-${loan3Id.slice(0, 8)}.txt`,
      mediaType: "text/plain",
      sizeBytes: agreementBytes.byteLength,
    });

    await writeEvent(loan3Id, "LOAN_APPLIED", borrower.id, "borrower", { loanId: loan3Id, amount: 30000 });
    await writeEvent(loan3Id, "RISK_SCORED", borrower.id, "system", {
      loanId: loan3Id,
      riskScore: s3.trustScore,
      riskBand: s3.riskBand,
    });
    await writeEvent(loan3Id, "DECISION", lender.id, "lender", {
      loanId: loan3Id,
      decision: "APPROVED",
      reason: "Approved for short-term synthetic bridge.",
    });
    await writeEvent(loan3Id, "DOCUMENT_STORED", lender.id, "lender", {
      loanId: loan3Id,
      cid: cid3,
      sha256: sha3,
      kind: "LOAN_AGREEMENT",
    });
    await writeEvent(loan3Id, "CONTRACT_DISBURSED", lender.id, "lender", {
      loanId: loan3Id,
      amount: 30000,
    });
    await writeEvent(loan3Id, "CONTRACT_REPAYMENT", borrower.id, "borrower", {
      loanId: loan3Id,
      installmentNo: 1,
      amount: schedule3[0].amount,
    });
    await writeEvent(loan3Id, "CONTRACT_REPAYMENT", borrower.id, "borrower", {
      loanId: loan3Id,
      installmentNo: 2,
      amount: schedule3[1].amount,
    });

    console.log("Seeded 3 demo loans and full hash-linked ledger history.");
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("Demo seed failed:", err);
  process.exitCode = 1;
});
