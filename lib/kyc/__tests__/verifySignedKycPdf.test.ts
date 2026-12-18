import { describe, expect, it, vi } from "vitest";
import type { PdfSignatureVerificationResult } from "@signature-kit/pdf/config";
import { verifySignedKycPdf } from "@/lib/kyc/verifySignedKycPdf";
import {
  assessPdfSignatures,
  extractSyntheticHolderName,
  normalizeKycName,
  SYNTHETIC_PROOF_MARKER,
} from "@/lib/kyc/pdfVerificationRules";

vi.mock("server-only", () => ({}));

function signature(overrides: Partial<PdfSignatureVerificationResult> = {}): PdfSignatureVerificationResult {
  return {
    signatureIndex: 0,
    valid: true,
    cryptographicValid: true,
    coverageValid: true,
    chainValid: true,
    revocationStatus: "not_checked",
    byteRange: [0, 100, 200, 300],
    signerSerialNumber: "1234",
    revisionEnd: 500,
    coversFileEnd: true,
    ...overrides,
  };
}

function createSyntheticPdf(text: string) {
  const content = `BT /F1 12 Tf 50 700 Td (${text}) Tj ET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const xrefOffset = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) {
    pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return new Uint8Array(Buffer.from(pdf, "ascii"));
}

describe("synthetic signed PDF verification rules", () => {
  it("uses the PDF runtime to extract a synthetic proof and rejects an unsigned file", async () => {
    const pdf = createSyntheticPdf(`${SYNTHETIC_PROOF_MARKER}) Tj 0 -18 Td (Holder Name: Aarav Mehta`);
    const result = await verifySignedKycPdf(pdf, "Aarav Mehta", []);

    expect(result.valid).toBe(false);
    expect(result.tampered).toBe(false);
    expect(result.signatureCount).toBe(0);
    expect(result.reason).toContain("No embedded cryptographic PDF signature");
  });

  it("extracts one holder name only from the required synthetic proof", () => {
    expect(extractSyntheticHolderName([
      `${SYNTHETIC_PROOF_MARKER}\nHolder Name: Aarav Mehta`,
    ])).toBe("Aarav Mehta");
    expect(extractSyntheticHolderName(["Holder Name: Aarav Mehta"])).toBeNull();
    expect(extractSyntheticHolderName([
      `${SYNTHETIC_PROOF_MARKER}\nHolder Name: Aarav Mehta\nHolder Name: Other Person`,
    ])).toBeNull();
  });

  it("normalizes whitespace and Unicode before matching the submitted name", () => {
    expect(normalizeKycName("  José   Mehta ")).toBe(normalizeKycName("Jose\u0301 Mehta"));
    expect(normalizeKycName("Aarav Mehta")).not.toBe(normalizeKycName("Aarav Sharma"));
  });

  it("requires a valid signature that covers the complete file and chains to a trusted root", () => {
    expect(assessPdfSignatures([signature()])).toMatchObject({
      cryptographicIntegrityValid: true,
      trusted: true,
      tampered: false,
      revocationStatus: "not_checked",
    });
    expect(assessPdfSignatures([])).toMatchObject({
      cryptographicIntegrityValid: false,
      trusted: false,
      tampered: false,
    });
    expect(assessPdfSignatures([signature({ chainValid: false })])).toMatchObject({
      cryptographicIntegrityValid: true,
      trusted: false,
      tampered: false,
    });
  });

  it("detects altered signatures and bytes appended after the final signature", () => {
    expect(assessPdfSignatures([signature({ cryptographicValid: false })])).toMatchObject({
      cryptographicIntegrityValid: false,
      tampered: true,
    });
    expect(assessPdfSignatures([signature({ coversFileEnd: false })])).toMatchObject({
      cryptographicIntegrityValid: false,
      tampered: true,
    });
  });

  it("reports revocation checks only when every signature includes checked status", () => {
    expect(assessPdfSignatures([signature({ revocationStatus: "checked" })]).revocationStatus).toBe("checked");
    expect(assessPdfSignatures([
      signature({ revocationStatus: "checked" }),
      signature({ signatureIndex: 1, revocationStatus: "not_checked" }),
    ]).revocationStatus).toBe("not_checked");
  });
});
