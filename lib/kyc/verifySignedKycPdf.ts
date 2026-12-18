import "server-only";
import { Effect, Layer } from "effect";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { pdfCoreFileLayer } from "@signature-kit/pdf-core/file";
import { PdfCore } from "@signature-kit/pdf-core/pdf-core";
import { verifyPdfSignatures } from "@signature-kit/pdf/verify";
import { createHash } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { z } from "zod";
import { getIdentitySecret } from "@/lib/env";
import {
  assessPdfSignatures,
  extractSyntheticHolderName,
  normalizeKycName,
  SYNTHETIC_PROOF_MARKER,
} from "@/lib/kyc/pdfVerificationRules";

const KYC_ATTESTATION_ISSUER = "TrustLend KYC PDF verifier";
const KYC_ATTESTATION_AUDIENCE = "trustlend-signup";

const kycAttestationSchema = z.object({
  fullName: z.string().min(2).max(120),
  documentSha256: z.string().regex(/^[a-f0-9]{64}$/),
});

export type KycPdfVerification = {
  valid: boolean;
  tampered: boolean;
  reason: string;
  fileSha256: string;
  signatureCount: number;
  revocationStatus: "checked" | "not_checked";
  attestation?: string;
};

export function loadKycPdfTrustedRoots(value = process.env.KYC_PDF_TRUSTED_ROOTS): Uint8Array[] {
  if (!value?.trim()) throw new Error("KYC_PDF_TRUSTED_ROOTS is not configured.");

  const configured = value.replace(/\\n/g, "\n");
  const pemCertificates = [
    ...configured.matchAll(/-----BEGIN CERTIFICATE-----([\s\S]*?)-----END CERTIFICATE-----/g),
  ];
  if (pemCertificates.length > 0) {
    return pemCertificates.map((match) => {
      const base64 = match[1].replace(/\s/g, "");
      const der = Buffer.from(base64, "base64");
      if (der.toString("base64").replace(/=+$/, "") !== base64.replace(/=+$/, "")) {
        throw new Error("KYC_PDF_TRUSTED_ROOTS contains an invalid PEM certificate.");
      }
      if (der.length < 64 || der.length > 64 * 1024) {
        throw new Error("KYC_PDF_TRUSTED_ROOTS contains a certificate with an invalid size.");
      }
      return new Uint8Array(der);
    });
  }

  const base64 = configured.replace(/\s/g, "");
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) {
    throw new Error("KYC_PDF_TRUSTED_ROOTS must contain PEM or base64 DER certificates.");
  }
  const der = Buffer.from(base64, "base64");
  if (
    der.toString("base64").replace(/=+$/, "") !== base64.replace(/=+$/, "") ||
    der.length < 64 ||
    der.length > 64 * 1024
  ) {
    throw new Error("KYC_PDF_TRUSTED_ROOTS contains an invalid base64 DER certificate.");
  }
  return [new Uint8Array(der)];
}

async function createAttestation(fullName: string, documentSha256: string) {
  return new SignJWT({ fullName, documentSha256 })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer(KYC_ATTESTATION_ISSUER)
    .setAudience(KYC_ATTESTATION_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(new TextEncoder().encode(getIdentitySecret()));
}

export async function verifySignedKycPdf(
  bytes: Uint8Array,
  submittedName: string,
  trustedRoots: readonly Uint8Array[],
): Promise<KycPdfVerification> {
  const fileSha256 = createHash("sha256").update(bytes).digest("hex");
  const coreLayer = pdfCoreFileLayer.pipe(Layer.provide(NodeServices.layer));

  const result = await Effect.runPromise(
    Effect.gen(function* () {
      const core = yield* PdfCore;
      const [pageTexts, signatureReport] = yield* Effect.all([
        core.text(bytes),
        core.signatures(bytes, "verification"),
      ]);
      const signatureSlotCount = signatureReport.dictionaries.filter(
        (dictionary) => !dictionary.unsignedPlaceholder && dictionary.byteRangeValues && dictionary.contents,
      ).length;
      const signatures = signatureSlotCount > 0
        ? yield* verifyPdfSignatures({ pdf: bytes, trustedRoots: [...trustedRoots] })
        : [];
      return {
        pageTexts,
        signatures,
        signatureParseFailed:
          signatureReport.parseFailed ||
          signatureReport.streamFailed ||
          signatureReport.streamUncertain ||
          signatureReport.limitExceeded ||
          Boolean(signatureReport.failure),
      };
    }).pipe(Effect.provide(coreLayer)),
  );

  const { cryptographicIntegrityValid, trusted, tampered, revocationStatus } =
    assessPdfSignatures(result.signatures);
  const signatureCount = result.signatures.length;
  const holderName = extractSyntheticHolderName(result.pageTexts);
  if (!holderName) {
    return {
      valid: false,
      tampered: result.signatureParseFailed,
      reason: `PDF must contain the marker "${SYNTHETIC_PROOF_MARKER}" and exactly one readable "Holder Name:" line.`,
      fileSha256,
      signatureCount,
      revocationStatus,
    };
  }
  if (normalizeKycName(holderName) !== normalizeKycName(submittedName)) {
    return {
      valid: false,
      tampered: result.signatureParseFailed,
      reason: "The holder name in the signed PDF does not match the account name.",
      fileSha256,
      signatureCount,
      revocationStatus,
    };
  }

  const signatures = result.signatures;

  if (!cryptographicIntegrityValid) {
    return {
      valid: false,
      tampered: tampered || result.signatureParseFailed,
      reason: signatures.length === 0
        ? "No embedded cryptographic PDF signature was found."
        : "The PDF signature is invalid or does not cover the complete document.",
      fileSha256,
      signatureCount,
      revocationStatus,
    };
  }
  if (!trusted) {
    return {
      valid: false,
      tampered: false,
      reason: "The PDF signature is intact, but its certificate chain is not trusted by the configured TrustLend demo roots.",
      fileSha256,
      signatureCount,
      revocationStatus,
    };
  }

  return {
    valid: true,
    tampered: false,
    reason: revocationStatus === "checked"
      ? "The PDF signature, document coverage, TrustLend demo certificate chain, and holder name are verified."
      : "The PDF signature, document coverage, TrustLend demo certificate chain, and holder name are verified. Certificate revocation was not checked.",
    fileSha256,
    signatureCount,
    revocationStatus,
    attestation: await createAttestation(holderName, fileSha256),
  };
}

export async function verifyKycPdfAttestation(token: string, submittedName: string) {
  const secret = new TextEncoder().encode(getIdentitySecret());
  try {
    const { payload } = await jwtVerify(token, secret, {
      issuer: KYC_ATTESTATION_ISSUER,
      audience: KYC_ATTESTATION_AUDIENCE,
      algorithms: ["HS256"],
    });
    const parsed = kycAttestationSchema.safeParse(payload);
    if (!parsed.success || normalizeKycName(parsed.data.fullName) !== normalizeKycName(submittedName)) {
      return null;
    }
    return parsed.data;
  } catch {
    return null;
  }
}
