import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getCurrentSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getPinataConfig } from "@/lib/env";
import { hasSameOrigin, jsonError } from "@/lib/http";
import { consumeRateLimit } from "@/lib/rate-limit";
import { loanDocuments, loans } from "@/db/schema";

const MAX_FILE_SIZE = 2 * 1024 * 1024;
const allowedTypes = new Set(["application/pdf", "image/png", "image/jpeg"]);

function isAllowedContent(file: File, bytes: Uint8Array) {
  if (file.type === "application/pdf") return Buffer.from(bytes.slice(0, 5)).toString() === "%PDF-";
  if (file.type === "image/png") return Buffer.from(bytes.slice(0, 8)).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (file.type === "image/jpeg") return bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  return false;
}

export async function POST(request: Request) {
  if (!hasSameOrigin(request)) return jsonError("Request origin could not be verified.", 403);
  const session = await getCurrentSession();
  if (!session) return jsonError("Sign in to upload a document.", 401);
  if (session.user.role !== "borrower") return jsonError("Only borrowers can upload loan documents.", 403);
  const rateLimit = await consumeRateLimit("document-upload", session.user.id, 20, 60 * 60);
  if (!rateLimit.allowed) {
    return Response.json({ error: "Too many uploads. Please try again later." }, {
      status: 429,
      headers: { "Retry-After": String(rateLimit.retryAfterSeconds) },
    });
  }
  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_FILE_SIZE + 64 * 1024) {
    return jsonError("The upload must be smaller than 2 MB.", 413);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return jsonError("Choose a PDF, PNG or JPG document and try again.", 400);
  }
  const candidate = form.get("file");
  if (!(candidate instanceof File)) return jsonError("Choose a document to upload.", 400);
  if (candidate.size < 1 || candidate.size > MAX_FILE_SIZE) return jsonError("The document must be smaller than 2 MB.", 400);
  if (!allowedTypes.has(candidate.type)) return jsonError("Only PDF, PNG and JPG documents are accepted.", 400);

  const loanIdValue = form.get("loanId");
  const loanId = loanIdValue ? z.string().uuid().safeParse(loanIdValue) : null;
  if (loanId && !loanId.success) return jsonError("The loan reference is invalid.", 400);
  if (loanId?.success) {
    const [loan] = await getDb().select({ id: loans.id }).from(loans).where(
      and(eq(loans.id, loanId.data), eq(loans.borrowerId, session.user.id)),
    ).limit(1);
    if (!loan) return jsonError("The requested loan was not found.", 404);
  }

  let pinata: ReturnType<typeof getPinataConfig>;
  try {
    pinata = getPinataConfig();
  } catch {
    return jsonError("Decentralized storage is not configured. Set PINATA_JWT and PINATA_GATEWAY on the server.", 503);
  }

  const bytes = new Uint8Array(await candidate.arrayBuffer());
  if (!isAllowedContent(candidate, bytes)) return jsonError("The file contents do not match its selected file type.", 400);
  const safeName = candidate.name.replace(/[^\w.-]/g, "_").slice(0, 180) || "loan-document";
  const upload = new FormData();
  upload.append("file", new Blob([bytes], { type: candidate.type }), safeName);
  upload.append("pinataMetadata", JSON.stringify({
    name: safeName,
    keyvalues: { uploadedBy: session.user.id },
  }));

  let response: Response;
  try {
    response = await fetch("https://api.pinata.cloud/pinning/pinFileToIPFS", {
      method: "POST",
      headers: { Authorization: `Bearer ${pinata.token}` },
      body: upload,
      signal: AbortSignal.timeout(20_000),
      cache: "no-store",
    });
  } catch {
    return jsonError("IPFS storage could not be reached. Try again later.", 502);
  }
  if (!response.ok) return jsonError("IPFS could not store this document. Try again later.", 502);

  let cid: string;
  try {
    const payload: unknown = await response.json();
    const parsed = z.object({ IpfsHash: z.string().min(10).max(200) }).safeParse(payload);
    if (!parsed.success) return jsonError("IPFS returned an invalid content reference.", 502);
    cid = parsed.data.IpfsHash;
  } catch {
    return jsonError("IPFS returned an invalid response.", 502);
  }

  try {
    await getDb().insert(loanDocuments).values({
      loanId: loanId?.success ? loanId.data : null,
      uploadedBy: session.user.id,
      cid,
      fileName: safeName,
      mediaType: candidate.type,
      sizeBytes: candidate.size,
    });
  } catch {
    return jsonError("The file was pinned, but its reference could not be saved. Contact support with CID: " + cid, 503);
  }

  return Response.json({
    cid,
    gatewayUrl: `${pinata.gateway}/${encodeURIComponent(cid)}`,
    fileName: safeName,
    storage: "IPFS via Pinata",
  }, { status: 201 });
}
