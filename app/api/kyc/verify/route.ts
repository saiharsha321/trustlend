import { z } from "zod";
import { hasSameOrigin, jsonError } from "@/lib/http";
import {
  createSignedSyntheticKyc,
  verifySignedKycDocument,
  type SignedKycEnvelope,
} from "@/lib/kyc/verifyDocumentSignature";

const generateSchema = z.object({
  action: z.literal("generate"),
  docType: z.enum(["SYNTHETIC_E_AADHAAR", "SYNTHETIC_E_PAN"]),
  holderName: z.string().trim().min(2).max(120),
});

const verifySchema = z.object({
  action: z.literal("verify"),
  envelope: z.object({
    docType: z.enum(["SYNTHETIC_E_AADHAAR", "SYNTHETIC_E_PAN"]),
    issuer: z.string(),
    syntheticNotice: z.string(),
    payload: z.object({
      holderName: z.string(),
      syntheticId: z.string(),
      issuedAt: z.string(),
    }),
    payloadHash: z.string(),
    signatureAlg: z.literal("ECDSA-P256-SHA256"),
    signature: z.string(),
  }),
});

export async function POST(request: Request) {
  if (!hasSameOrigin(request)) return jsonError("Request origin could not be verified.", 403);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid KYC request payload.", 400);
  }

  const genParsed = generateSchema.safeParse(body);
  if (genParsed.success) {
    const envelope = createSignedSyntheticKyc(genParsed.data.docType, genParsed.data.holderName);
    const verification = verifySignedKycDocument(envelope);
    return Response.json({ envelope, verification });
  }

  const verParsed = verifySchema.safeParse(body);
  if (verParsed.success) {
    const verification = verifySignedKycDocument(verParsed.data.envelope as SignedKycEnvelope);
    return Response.json({ verification });
  }

  return jsonError("Provide either action=generate or action=verify with a valid KYC envelope.", 400);
}
