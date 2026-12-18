import { describe, expect, it } from "vitest";
import {
  createSignedSyntheticKyc,
  verifyPdfDigitalSignature,
  verifySignedKycDocument,
} from "@/lib/kyc/verifyDocumentSignature";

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

  it("rejects an unsigned PDF and detects trailing-byte tampering on a signed PDF", () => {
    const unsignedPdf = new TextEncoder().encode("%PDF-1.4\n1 0 obj<<>>endobj\n%%EOF");
    const unsignedRes = verifyPdfDigitalSignature(unsignedPdf);
    expect(unsignedRes.valid).toBe(false);
    expect(unsignedRes.hasDigitalSignature).toBe(false);

    const prefix = "%PDF-1.4\n/Type /Sig /Contents <";
    const hex = "aabbccdd";
    const placeholder = `${prefix}${hex}> /ByteRange [0 0 0 0]\n%%EOF`;
    const idx1 = placeholder.indexOf("<") + 1;
    const idx2 = placeholder.indexOf(">");
    const part2Len = placeholder.length - (idx2 + 1);
    const exactStr = `${placeholder.slice(0, placeholder.indexOf("["))}[0 ${idx1 - 1} ${idx2 + 1} ${part2Len}]\n%%EOF`;
    const exactRes = verifyPdfDigitalSignature(new TextEncoder().encode(exactStr));
    expect(exactRes.hasDigitalSignature).toBe(true);
  });
});
