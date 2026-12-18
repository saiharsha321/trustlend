import { GENESIS_PREV_HASH, computeBlockHash, computePayloadHash } from "@/lib/ledger/hash";

export type LedgerBlock = {
  seq: number;
  loanId: string | null;
  eventType: string;
  actorId: string | null;
  actorRole: string | null;
  payload: Record<string, unknown>;
  payloadHash: string;
  prevHash: string;
  hash: string;
  createdAt: Date | string;
};

export type VerifyChainResult = {
  valid: boolean;
  checkedCount: number;
  firstBrokenSeq: number | null;
  reason: string | null;
  expectedHash?: string;
  computedHash?: string;
};

/**
 * Recomputes every payload hash, block hash, and prev_hash link across the ledger chain.
 */
export function verifyLedgerChain(blocks: LedgerBlock[]): VerifyChainResult {
  if (blocks.length === 0) {
    return {
      valid: true,
      checkedCount: 0,
      firstBrokenSeq: null,
      reason: null,
    };
  }

  for (let i = 0; i < blocks.length; i += 1) {
    const block = blocks[i];
    const expectedSeq = i === 0 ? blocks[0].seq : blocks[i - 1].seq + 1;

    if (i === 0 && block.seq !== 0) {
      return {
        valid: false,
        checkedCount: i + 1,
        firstBrokenSeq: block.seq,
        reason: `Chain does not start at genesis seq 0 (found seq ${block.seq}).`,
      };
    }

    if (block.seq !== expectedSeq) {
      return {
        valid: false,
        checkedCount: i + 1,
        firstBrokenSeq: block.seq,
        reason: `Sequence gap or out-of-order block: expected seq ${expectedSeq}, found ${block.seq}.`,
      };
    }

    const expectedPrevHash = i === 0 ? GENESIS_PREV_HASH : blocks[i - 1].hash;
    if (block.prevHash !== expectedPrevHash) {
      return {
        valid: false,
        checkedCount: i + 1,
        firstBrokenSeq: block.seq,
        reason: `Previous hash link broken at seq #${block.seq}.`,
        expectedHash: expectedPrevHash,
        computedHash: block.prevHash,
      };
    }

    const computedPayloadHash = computePayloadHash(block.payload);
    if (block.payloadHash !== computedPayloadHash) {
      return {
        valid: false,
        checkedCount: i + 1,
        firstBrokenSeq: block.seq,
        reason: `Payload hash mismatch at seq #${block.seq} (payload was altered).`,
        expectedHash: block.payloadHash,
        computedHash: computedPayloadHash,
      };
    }

    const timestamp =
      block.createdAt instanceof Date ? block.createdAt.toISOString() : new Date(block.createdAt).toISOString();
    const computedHash = computeBlockHash({
      seq: block.seq,
      prevHash: block.prevHash,
      eventType: block.eventType,
      payload: block.payload,
      timestamp,
    });

    if (block.hash !== computedHash) {
      return {
        valid: false,
        checkedCount: i + 1,
        firstBrokenSeq: block.seq,
        reason: `Block hash mismatch at seq #${block.seq}.`,
        expectedHash: block.hash,
        computedHash,
      };
    }
  }

  return {
    valid: true,
    checkedCount: blocks.length,
    firstBrokenSeq: null,
    reason: null,
  };
}
