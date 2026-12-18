import { createHash } from "node:crypto";
import { CID } from "multiformats/cid";
import * as raw from "multiformats/codecs/raw";
import { sha256 as multihashSha256 } from "multiformats/hashes/sha2";

export function sha256Bytes(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/**
 * Computes a real IPFS-compatible CIDv1 (raw codec, sha2-256 multihash, base32).
 */
export async function computeCidV1(bytes: Uint8Array): Promise<string> {
  const hash = await multihashSha256.digest(bytes);
  const cid = CID.createV1(raw.code, hash);
  return cid.toString();
}
