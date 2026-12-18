import { describe, expect, it } from "vitest";
import { computeCidV1, sha256Bytes } from "@/lib/storage/cid";

describe("content-addressed storage helpers", () => {
  it("computes deterministic CIDv1 (base32) and sha256 for identical bytes", async () => {
    const bytes = new TextEncoder().encode("TrustLend synthetic agreement");
    const cid1 = await computeCidV1(bytes);
    const cid2 = await computeCidV1(bytes);
    expect(cid1).toBe(cid2);
    expect(cid1.startsWith("bafk")).toBe(true);
    expect(sha256Bytes(bytes)).toHaveLength(64);
  });

  it("produces different CIDs when content changes", async () => {
    const a = await computeCidV1(new TextEncoder().encode("payload-a"));
    const b = await computeCidV1(new TextEncoder().encode("payload-b"));
    expect(a).not.toBe(b);
  });
});
