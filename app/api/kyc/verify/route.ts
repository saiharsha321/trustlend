import { hasSameOrigin, jsonError } from "@/lib/http";
import { consumeRateLimit, getClientAddress } from "@/lib/rate-limit";
import { loadKycPdfTrustedRoots, verifySignedKycPdf } from "@/lib/kyc/verifySignedKycPdf";

export async function POST(request: Request) {
  if (!hasSameOrigin(request)) return jsonError("Request origin could not be verified.", 403);

  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.includes("multipart/form-data")) {
    return jsonError("Upload a signed synthetic identity PDF.", 400);
  }
  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > 4 * 1024 * 1024 + 64 * 1024) {
    return jsonError("The PDF upload exceeds the 4 MB limit.", 413);
  }

  const rateLimit = await consumeRateLimit("kyc-pdf-ip", getClientAddress(request), 15, 60 * 60);
  if (!rateLimit.allowed) {
    return Response.json({ error: "Too many PDF verification attempts. Please try again later." }, {
      status: 429,
      headers: { "Retry-After": String(rateLimit.retryAfterSeconds) },
    });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return jsonError("Upload a valid PDF file.", 400);
  }
  const file = form.get("file");
  const fullName = form.get("fullName");
  if (typeof fullName !== "string" || fullName.trim().length < 2 || fullName.trim().length > 120) {
    return jsonError("Enter the account name before verifying the PDF.", 400);
  }
  if (!(file instanceof File) || file.size < 1 || file.size > 4 * 1024 * 1024) {
    return jsonError("Select a non-empty PDF (maximum 4 MB).", 400);
  }
  if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
    return jsonError("Only PDF identity proofs are accepted.", 400);
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (Buffer.from(bytes.subarray(0, 5)).toString("ascii") !== "%PDF-") {
    return jsonError("The uploaded file is not a valid PDF.", 400);
  }

  try {
    const trustedRoots = loadKycPdfTrustedRoots();
    const verification = await verifySignedKycPdf(bytes, fullName.trim(), trustedRoots);
    return Response.json({ verification }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof Error && error.message.includes("KYC_PDF_TRUSTED_ROOTS")) {
      return jsonError("The TrustLend demo PDF trust certificate is not configured.", 503);
    }
    if (error instanceof Error && error.message.includes("IDENTITY_SECRET")) {
      return jsonError("The server-side identity signing secret is not configured.", 503);
    }
    console.error("KYC PDF verification failed:", error instanceof Error ? error.message : "unknown error");
    return jsonError("This PDF could not be safely verified. Try a readable, unencrypted PDF with a supported digital signature.", 400);
  }
}
