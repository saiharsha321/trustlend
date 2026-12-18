import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { loans } from "@/db/schema";
import { getCurrentSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { hasSameOrigin, jsonError } from "@/lib/http";
import { consumeRateLimit } from "@/lib/rate-limit";
import { storeDocumentBytes, type DocumentKind } from "@/lib/storage/documents";

const MAX_FILE_SIZE = 2 * 1024 * 1024;
const allowedTypes = new Set(["application/pdf", "image/png", "image/jpeg"]);

function isAllowedContent(file: File, bytes: Uint8Array) {
  if (file.type === "application/pdf") return Buffer.from(bytes.slice(0, 5)).toString() === "%PDF-";
  if (file.type === "image/png") {
    return Buffer.from(bytes.slice(0, 8)).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  }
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
    return Response.json(
      { error: "Too many uploads. Please try again later." },
      { status: 429, headers: { "Retry-After": String(rateLimit.retryAfterSeconds) } },
    );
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
    const [loan] = await getDb()
      .select({ id: loans.id })
      .from(loans)
      .where(and(eq(loans.id, loanId.data), eq(loans.borrowerId, session.user.id)))
      .limit(1);
    if (!loan) return jsonError("The requested loan was not found.", 404);
  }

  const rawKind = form.get("kind");
  const kindParsed = z.enum(["INCOME_PROOF", "OTHER"]).safeParse(rawKind ?? "INCOME_PROOF");
  const kind: DocumentKind = kindParsed.success ? kindParsed.data : "INCOME_PROOF";

  const bytes = new Uint8Array(await candidate.arrayBuffer());
  if (!isAllowedContent(candidate, bytes)) {
    return jsonError("The file contents do not match its selected file type.", 400);
  }

  const safeName = candidate.name.replace(/[^\w.-]/g, "_").slice(0, 180) || "loan-document";
  let stored: Awaited<ReturnType<typeof storeDocumentBytes>>;
  try {
    stored = await storeDocumentBytes({
      loanId: loanId?.success ? loanId.data : null,
      uploadedBy: session.user.id,
      actorRole: session.user.role,
      kind,
      fileName: safeName,
      mediaType: candidate.type,
      bytes,
    });
  } catch (error) {
    console.error("Document storage failed:", error instanceof Error ? error.message : "unknown error");
    return jsonError("Document storage failed. Check the storage configuration and try again.", 502);
  }

  return Response.json(
    {
      cid: stored.cid,
      sha256: stored.sha256,
      storageBackend: stored.storageBackend,
      gatewayUrl: stored.gatewayUrl,
      fileName: safeName,
      storage: stored.storageBackend === "ipfs-pinata" ? "IPFS via Pinata" : "Centralized PostgreSQL CIDv1 test store",
    },
    { status: 201 },
  );
}
