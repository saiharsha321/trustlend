import { z } from "zod";
import { hasSameOrigin, jsonError } from "@/lib/http";
import {
  createSignedSyntheticKyc,
  verifyPdfDigitalSignature,
  verifySignedKycDocument,
  type SignedKycEnvelope,
} from "@/lib/kyc/verifyDocumentSignature";

const envelopeSchema = z.object({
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
});

export async function GET(request: Request) {
  const url = new URL(request.url);
  const docType = url.searchParams.get("docType") === "SYNTHETIC_E_PAN" ? "SYNTHETIC_E_PAN" : "SYNTHETIC_E_AADHAAR";
  const holderName = url.searchParams.get("holderName")?.trim() || "Demo Borrower";
  const envelope = createSignedSyntheticKyc(docType, holderName);

  return new Response(JSON.stringify(envelope, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="${docType.toLowerCase()}.json"`,
      "Cache-Control": "no-store",
    },
  });
}

export async function POST(request: Request) {
  if (!hasSameOrigin(request)) return jsonError("Request origin could not be verified.", 403);

  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("multipart/form-data")) {
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return jsonError("Upload a valid PDF or signed JSON file.", 400);
    }
    const file = form.get("file");
    if (!(file instanceof File) || file.size < 1 || file.size > 4 * 1024 * 1024) {
      return jsonError("Select a non-empty file (max 4 MB) to verify.", 400);
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
    if (isPdf) {
      const pdfResult = verifyPdfDigitalSignature(bytes);
      return Response.json({
        verification: {
          valid: pdfResult.valid,
          tampered: pdfResult.tampered,
          computedHash: pdfResult.signedBytesSha256 ?? pdfResult.fileSha256,
          fileSha256: pdfResult.fileSha256,
          reason: pdfResult.reason,
          docType: "PDF_SIGNATURE",
        },
      });
    }

    try {
      const parsedJson = JSON.parse(Buffer.from(bytes).toString("utf8"));
      const parsed = envelopeSchema.safeParse(parsedJson);
      if (!parsed.success) {
        return jsonError("JSON file is not a valid signed KYC envelope.", 400);
      }
      const verification = verifySignedKycDocument(parsed.data as SignedKycEnvelope);
      return Response.json({
        verification: {
          ...verification,
          docType: parsed.data.docType,
        },
      });
    } catch {
      return jsonError("Unsupported file. Upload a PDF or a signed synthetic KYC JSON file.", 400);
    }
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid KYC request payload.", 400);
  }

  const parsed = z.object({ action: z.literal("verify"), envelope: envelopeSchema }).safeParse(body);
  if (!parsed.success) {
    return jsonError("Upload a file or provide a valid KYC envelope to verify.", 400);
  }

  const verification = verifySignedKycDocument(parsed.data.envelope as SignedKycEnvelope);
  return Response.json({ verification });
}
