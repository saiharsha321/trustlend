import type { PdfSignatureVerificationResult } from "@signature-kit/pdf/config";

export const SYNTHETIC_PROOF_MARKER = "TRUSTLEND SYNTHETIC IDENTITY PROOF";

export function normalizeKycName(name: string) {
  return name.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("en-US");
}

export function extractSyntheticHolderName(pageTexts: readonly string[]) {
  const text = pageTexts.join("\n");
  if (!text.toUpperCase().includes(SYNTHETIC_PROOF_MARKER)) return null;

  const names = [...text.matchAll(/^[ \t]*Holder[ \t]+Name[ \t]*:[ \t]*(.+?)[ \t]*$/gim)]
    .map((match) => match[1].trim())
    .filter(Boolean);
  return names.length === 1 ? names[0] : null;
}

export function assessPdfSignatures(signatures: readonly PdfSignatureVerificationResult[]) {
  const cryptographicIntegrityValid =
    signatures.length > 0 &&
    signatures.every((signature) => signature.valid && signature.cryptographicValid && signature.coverageValid) &&
    signatures[signatures.length - 1].coversFileEnd;
  const trusted = signatures.length > 0 && signatures.every((signature) => signature.chainValid);
  const tampered =
    signatures.some((signature) => !signature.cryptographicValid || !signature.coverageValid) ||
    (signatures.length > 0 && !signatures[signatures.length - 1].coversFileEnd);
  const revocationStatus: "checked" | "not_checked" =
    signatures.length > 0 && signatures.every((signature) => signature.revocationStatus === "checked")
      ? "checked"
      : "not_checked";

  return { cryptographicIntegrityValid, trusted, tampered, revocationStatus };
}
