import { createPublicKey, createPrivateKey, createHash, generateKeyPairSync, sign, verify } from "node:crypto";
import { canonicalJson } from "@/lib/ledger/hash";

export type KycDocType = "SYNTHETIC_E_AADHAAR" | "SYNTHETIC_E_PAN";

export type SignedKycEnvelope = {
  docType: KycDocType;
  issuer: string;
  syntheticNotice: string;
  payload: {
    holderName: string;
    syntheticId: string;
    issuedAt: string;
  };
  payloadHash: string;
  signatureAlg: "ECDSA-P256-SHA256";
  signature: string;
};

// Deterministic demo issuer keypair generated once per process from server secret or static demo seed.
// In a real deployment, this would be the UIDAI / NSDL X.509 public certificate.
let cachedKeys: { privateKeyPem: string; publicKeyPem: string } | null = null;

function getDemoIssuerKeys() {
  if (!cachedKeys) {
    const { privateKey, publicKey } = generateKeyPairSync("ec", {
      namedCurve: "prime256v1",
      publicKeyEncoding: { type: "spki", format: "pem" },
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
    });
    cachedKeys = { privateKeyPem: privateKey, publicKeyPem: publicKey };
  }
  return cachedKeys;
}

export function sha256Canonical(payload: Record<string, unknown>): string {
  return createHash("sha256").update(canonicalJson(payload)).digest("hex");
}

export function createSignedSyntheticKyc(docType: KycDocType, holderName: string): SignedKycEnvelope {
  const { privateKeyPem } = getDemoIssuerKeys();
  const suffix = Math.floor(1000 + Math.random() * 9000);
  const syntheticId = docType === "SYNTHETIC_E_AADHAAR" ? `DEMO-AADHAAR-0000-${suffix}` : `DEMOPAN${suffix}Z`;

  const payload = {
    holderName: holderName.trim() || "Demo Borrower",
    syntheticId,
    issuedAt: new Date().toISOString(),
  };

  const payloadHash = sha256Canonical(payload);
  const sig = sign("sha256", Buffer.from(payloadHash, "utf8"), createPrivateKey(privateKeyPem));

  return {
    docType,
    issuer: docType === "SYNTHETIC_E_AADHAAR" ? "TrustLend Demo UIDAI-Equivalent" : "TrustLend Demo NSDL-Equivalent",
    syntheticNotice: "SYNTHETIC DEMO DOCUMENT ONLY - DO NOT USE REAL AADHAAR OR PAN",
    payload,
    payloadHash,
    signatureAlg: "ECDSA-P256-SHA256",
    signature: sig.toString("base64"),
  };
}

export function verifySignedKycDocument(envelope: SignedKycEnvelope): {
  valid: boolean;
  tampered: boolean;
  computedHash: string;
  claimedHash: string;
  reason: string;
} {
  const computedHash = sha256Canonical(envelope.payload);
  const claimedHash = envelope.payloadHash;

  if (computedHash !== claimedHash) {
    return {
      valid: false,
      tampered: true,
      computedHash,
      claimedHash,
      reason: "Document payload was modified: computed SHA-256 does not match signed payloadHash.",
    };
  }

  try {
    const { publicKeyPem } = getDemoIssuerKeys();
    const ok = verify(
      "sha256",
      Buffer.from(computedHash, "utf8"),
      createPublicKey(publicKeyPem),
      Buffer.from(envelope.signature, "base64"),
    );

    if (!ok) {
      return {
        valid: false,
        tampered: true,
        computedHash,
        claimedHash,
        reason: "Digital signature verification failed against issuer public key.",
      };
    }

    return {
      valid: true,
      tampered: false,
      computedHash,
      claimedHash,
      reason: "Digital signature and SHA-256 hash verified.",
    };
  } catch {
    return {
      valid: false,
      tampered: true,
      computedHash,
      claimedHash,
      reason: "Malformed digital signature.",
    };
  }
}
