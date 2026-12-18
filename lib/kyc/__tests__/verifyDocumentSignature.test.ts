import { describe, expect, it } from "vitest";
import { createSignedSyntheticKyc, verifySignedKycDocument } from "@/lib/kyc/verifyDocumentSignature";

describe("KYC digital signature verification", () => {
  it("verifies an untampered signed synthetic e-Aadhaar", () => {
    const doc = createSignedSyntheticKyc("SYNTHETIC_E_AADHAAR", "Aarav Mehta");
    const res = verifySignedKycDocument(doc);
    expect(res.valid).toBe(true);
    expect(res.tampered).toBe(false);
    expect(res.computedHash).toBe(res.claimedHash);
  });

  it("detects tampering when document payload is altered", () => {
    const doc = createSignedSyntheticKyc("SYNTHETIC_E_PAN", "Priya Sharma");
    const tampered = {
      ...doc,
      payload: { ...doc.payload, holderName: "Tampered Name" },
    };
    const res = verifySignedKycDocument(tampered);
    expect(res.valid).toBe(false);
    expect(res.tampered).toBe(true);
    expect(res.computedHash).not.toBe(res.claimedHash);
  });

  it("detects tampering when digital signature is altered", () => {
    const doc = createSignedSyntheticKyc("SYNTHETIC_E_AADHAAR", "Rohan Das");
    const tampered = {
      ...doc,
      signature: Buffer.from("forged-signature").toString("base64"),
    };
    const res = verifySignedKycDocument(tampered);
    expect(res.valid).toBe(false);
    expect(res.tampered).toBe(true);
  });
});
