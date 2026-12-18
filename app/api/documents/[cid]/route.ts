import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { casBlobs, ledgerEvents, loanDocuments, loans } from "@/db/schema";
import { getCurrentSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getPinataConfig } from "@/lib/env";
import { jsonError } from "@/lib/http";
import { sha256Bytes } from "@/lib/storage/cid";

export async function GET(request: Request, context: RouteContext<"/api/documents/[cid]">) {
  const session = await getCurrentSession();
  if (!session) return jsonError("Sign in to retrieve this document.", 401);

  const { cid } = await context.params;
  const db = getDb();

  const [document] = await db
    .select()
    .from(loanDocuments)
    .where(eq(loanDocuments.cid, cid))
    .orderBy(desc(loanDocuments.createdAt))
    .limit(1);

  if (!document) return jsonError("The document was not found.", 404);

  const [loan] = document.loanId
    ? await db.select().from(loans).where(eq(loans.id, document.loanId)).limit(1)
    : [null];

  // Strict access control:
  // - borrower: owning borrower or uploader only
  // - lender: only if document belongs to a loan they decided on or a loan in review/undecided
  // - admin / auditor: allowed
  if (session.user.role === "borrower") {
    const isOwner = loan ? loan.borrowerId === session.user.id : document.uploadedBy === session.user.id;
    if (!isOwner) return jsonError("You do not have access to this document.", 403);
  } else if (session.user.role === "lender") {
    if (!loan) return jsonError("Lenders can only access documents tied to a loan.", 403);
    const canReview =
      loan.decisionBy === session.user.id ||
      loan.decisionBy === null ||
      loan.status === "APPLIED" ||
      loan.status === "RISK_SCORED";
    if (!canReview) return jsonError("You are not authorized to access this loan's documents.", 403);
  }

  let bytes: Uint8Array;
  if (document.storageBackend === "local-cas") {
    const [blob] = await db.select().from(casBlobs).where(eq(casBlobs.cid, cid)).limit(1);
    if (!blob) return jsonError("Document content missing from local CAS store.", 404);
    bytes = Uint8Array.from(Buffer.from(blob.contentBase64, "base64"));
  } else {
    let pinata: ReturnType<typeof getPinataConfig>;
    try {
      pinata = getPinataConfig();
    } catch {
      return jsonError("Decentralized storage is not configured on the server.", 503);
    }
    const gatewayUrl = `${pinata.gateway}/${encodeURIComponent(cid)}`;
    let upstream: Response;
    try {
      upstream = await fetch(gatewayUrl, {
        headers: { Authorization: `Bearer ${pinata.token}` },
        signal: AbortSignal.timeout(15_000),
        cache: "no-store",
      });
    } catch {
      return jsonError("IPFS storage could not be reached. Try again later.", 502);
    }
    if (!upstream.ok) return jsonError("The document is not available from IPFS.", 502);
    bytes = new Uint8Array(await upstream.arrayBuffer());
  }

  const computedSha256 = sha256Bytes(bytes);
  const [ledgerDocEvent] = await db
    .select({ payload: ledgerEvents.payload })
    .from(ledgerEvents)
    .where(
      and(
        eq(ledgerEvents.eventType, "DOCUMENT_STORED"),
        document.loanId ? eq(ledgerEvents.loanId, document.loanId) : isNull(ledgerEvents.loanId),
        sql`${ledgerEvents.payload}->>'documentId' = ${document.id}`,
        sql`${ledgerEvents.payload}->>'cid' = ${cid}`,
      ),
    )
    .orderBy(desc(ledgerEvents.seq))
    .limit(1);

  const ledgerSha =
    typeof ledgerDocEvent?.payload?.sha256 === "string" ? ledgerDocEvent.payload.sha256 : null;
  const hashMatchesRecord = computedSha256 === document.sha256;
  const hashMatchesLedger = ledgerSha !== null && computedSha256 === ledgerSha;
  const integrityVerified = hashMatchesRecord && hashMatchesLedger;

  const verifyOnly = new URL(request.url).searchParams.get("verify") === "1";
  if (verifyOnly) {
    return Response.json({
      cid,
      fileName: document.fileName,
      kind: document.kind,
      storageBackend: document.storageBackend,
      storedSha256: document.sha256,
      computedSha256,
      ledgerSha256: ledgerSha,
      integrityVerified,
    });
  }

  if (!integrityVerified) {
    return jsonError("Document integrity check failed: SHA-256 mismatch.", 409);
  }

  const headers = new Headers({
    "Content-Type": document.mediaType,
    "Content-Disposition": `attachment; filename="${document.fileName.replace(/["\\\r\n]/g, "_")}"`,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "X-TrustLend-Integrity": "verified",
    "X-TrustLend-SHA256": computedSha256,
  });
  return new Response(Buffer.from(bytes), { status: 200, headers });
}
