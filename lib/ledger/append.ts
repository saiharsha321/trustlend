import { desc, sql } from "drizzle-orm";
import { ledgerEvents } from "@/db/schema";
import { getDb } from "@/lib/db";
import { GENESIS_PREV_HASH, computeBlockHash, computePayloadHash } from "@/lib/ledger/hash";

export type LedgerEventType =
  | "GENESIS"
  | "IDENTITY_REGISTERED"
  | "LOAN_APPLIED"
  | "RISK_SCORED"
  | "DECISION"
  | "DOCUMENT_STORED"
  | "CONTRACT_DISBURSED"
  | "CONTRACT_REPAYMENT"
  | "CONTRACT_REJECTED_ACTION"
  | "LOAN_CLOSED";

export type AppendLedgerInput = {
  loanId?: string | null;
  eventType: LedgerEventType;
  actorId?: string | null;
  actorRole?: string | null;
  payload: Record<string, unknown>;
};

type DbInstance = ReturnType<typeof getDb>;
type DbTransaction = Parameters<Parameters<DbInstance["transaction"]>[0]>[0];
export type LedgerExecutor = DbInstance | DbTransaction;

const LEDGER_LOCK_ID = 74829101;

async function appendInsideTx(tx: DbTransaction, input: AppendLedgerInput) {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(${LEDGER_LOCK_ID})`);

  const [head] = await tx
    .select({ seq: ledgerEvents.seq, hash: ledgerEvents.hash })
    .from(ledgerEvents)
    .orderBy(desc(ledgerEvents.seq))
    .limit(1)
    .for("update");

  let prevSeq = head?.seq ?? -1;
  let prevHash = head?.hash ?? GENESIS_PREV_HASH;

  if (!head && input.eventType !== "GENESIS") {
    const genesisTimestamp = new Date();
    const genesisPayload = { message: "TrustLend hash-linked ledger genesis block" };
    const genesisPayloadHash = computePayloadHash(genesisPayload);
    const genesisHash = computeBlockHash({
      seq: 0,
      prevHash: GENESIS_PREV_HASH,
      eventType: "GENESIS",
      payload: genesisPayload,
      timestamp: genesisTimestamp.toISOString(),
    });
    await tx.insert(ledgerEvents).values({
      seq: 0,
      loanId: null,
      eventType: "GENESIS",
      actorId: null,
      actorRole: "system",
      payload: genesisPayload,
      payloadHash: genesisPayloadHash,
      prevHash: GENESIS_PREV_HASH,
      hash: genesisHash,
      createdAt: genesisTimestamp,
    });
    prevSeq = 0;
    prevHash = genesisHash;
  }

  const nextSeq = prevSeq + 1;
  const timestamp = new Date();
  const payloadHash = computePayloadHash(input.payload);
  const hash = computeBlockHash({
    seq: nextSeq,
    prevHash,
    eventType: input.eventType,
    payload: input.payload,
    timestamp: timestamp.toISOString(),
  });

  const [inserted] = await tx
    .insert(ledgerEvents)
    .values({
      seq: nextSeq,
      loanId: input.loanId ?? null,
      eventType: input.eventType,
      actorId: input.actorId ?? null,
      actorRole: input.actorRole ?? null,
      payload: input.payload,
      payloadHash,
      prevHash,
      hash,
      createdAt: timestamp,
    })
    .returning();

  return inserted;
}

export async function appendLedgerEvent(input: AppendLedgerInput, executor?: LedgerExecutor) {
  const db = executor ?? getDb();
  if ("transaction" in db && typeof db.transaction === "function") {
    return db.transaction((tx) => appendInsideTx(tx, input));
  }
  return appendInsideTx(db as DbTransaction, input);
}
