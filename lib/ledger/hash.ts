import { createHash } from "node:crypto";

export const GENESIS_PREV_HASH = "0".repeat(64);

/**
 * Produces a deterministic canonical JSON string with recursively sorted object keys.
 */
export function canonicalJson(value: unknown): string {
  if (value === null || value === undefined) return "null";
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  const entries = keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`);
  return `{${entries.join(",")}}`;
}

export function sha256Hex(input: string | Uint8Array): string {
  return createHash("sha256").update(input).digest("hex");
}

export function computePayloadHash(payload: Record<string, unknown>): string {
  return sha256Hex(canonicalJson(payload));
}

export function computeBlockHash(params: {
  seq: number;
  prevHash: string;
  eventType: string;
  payload: Record<string, unknown>;
  timestamp: string;
}): string {
  const preimage = `${params.seq}|${params.prevHash}|${params.eventType}|${canonicalJson(params.payload)}|${params.timestamp}`;
  return sha256Hex(preimage);
}
