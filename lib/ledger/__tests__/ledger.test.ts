import { describe, expect, it } from "vitest";
import {
  GENESIS_PREV_HASH,
  canonicalJson,
  computeBlockHash,
  computePayloadHash,
} from "@/lib/ledger/hash";
import { verifyLedgerChain, type LedgerBlock } from "@/lib/ledger/verify";

function buildValidChain(): LedgerBlock[] {
  const t0 = new Date("2026-01-01T00:00:00.000Z");
  const p0 = { message: "genesis" };
  const b0: LedgerBlock = {
    seq: 0,
    loanId: null,
    eventType: "GENESIS",
    actorId: null,
    actorRole: "system",
    payload: p0,
    payloadHash: computePayloadHash(p0),
    prevHash: GENESIS_PREV_HASH,
    hash: computeBlockHash({
      seq: 0,
      prevHash: GENESIS_PREV_HASH,
      eventType: "GENESIS",
      payload: p0,
      timestamp: t0.toISOString(),
    }),
    createdAt: t0,
  };

  const t1 = new Date("2026-01-01T00:01:00.000Z");
  const p1 = { loanId: "loan-1", amount: 50000, b: 2, a: 1 };
  const b1: LedgerBlock = {
    seq: 1,
    loanId: "loan-1",
    eventType: "LOAN_APPLIED",
    actorId: "user-1",
    actorRole: "borrower",
    payload: p1,
    payloadHash: computePayloadHash(p1),
    prevHash: b0.hash,
    hash: computeBlockHash({
      seq: 1,
      prevHash: b0.hash,
      eventType: "LOAN_APPLIED",
      payload: p1,
      timestamp: t1.toISOString(),
    }),
    createdAt: t1,
  };

  const t2 = new Date("2026-01-01T00:02:00.000Z");
  const p2 = { loanId: "loan-1", riskScore: 780, riskBand: "Low" };
  const b2: LedgerBlock = {
    seq: 2,
    loanId: "loan-1",
    eventType: "RISK_SCORED",
    actorId: "user-1",
    actorRole: "system",
    payload: p2,
    payloadHash: computePayloadHash(p2),
    prevHash: b1.hash,
    hash: computeBlockHash({
      seq: 2,
      prevHash: b1.hash,
      eventType: "RISK_SCORED",
      payload: p2,
      timestamp: t2.toISOString(),
    }),
    createdAt: t2,
  };

  return [b0, b1, b2];
}

describe("hash-linked ledger verification", () => {
  it("produces deterministic canonical JSON regardless of key order", () => {
    expect(canonicalJson({ z: 1, a: { d: 4, c: 3 } })).toBe('{"a":{"c":3,"d":4},"z":1}');
  });

  it("verifies a valid chain from genesis", () => {
    const chain = buildValidChain();
    const res = verifyLedgerChain(chain);
    expect(res.valid).toBe(true);
    expect(res.checkedCount).toBe(3);
    expect(res.firstBrokenSeq).toBeNull();
  });

  it("detects payload tampering", () => {
    const chain = buildValidChain();
    chain[1] = { ...chain[1], payload: { ...chain[1].payload, amount: 999999 } };
    const res = verifyLedgerChain(chain);
    expect(res.valid).toBe(false);
    expect(res.firstBrokenSeq).toBe(1);
    expect(res.reason).toContain("Payload hash mismatch");
  });

  it("detects block hash tampering", () => {
    const chain = buildValidChain();
    chain[1] = { ...chain[1], hash: "f".repeat(64) };
    const res = verifyLedgerChain(chain);
    expect(res.valid).toBe(false);
    expect(res.firstBrokenSeq).toBe(1);
  });

  it("detects deleting a block from the middle", () => {
    const chain = buildValidChain();
    const withDeletion = [chain[0], chain[2]];
    const res = verifyLedgerChain(withDeletion);
    expect(res.valid).toBe(false);
    expect(res.firstBrokenSeq).toBe(2);
    expect(res.reason).toContain("Sequence gap");
  });

  it("detects reordering blocks", () => {
    const chain = buildValidChain();
    const reordered = [chain[0], chain[2], chain[1]];
    const res = verifyLedgerChain(reordered);
    expect(res.valid).toBe(false);
    expect(res.firstBrokenSeq).toBe(2);
  });
});
