import { eq } from "drizzle-orm";
import { getCurrentSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getPinataConfig } from "@/lib/env";
import { jsonError } from "@/lib/http";
import { loanDocuments } from "@/db/schema";

export async function GET(_request: Request, context: RouteContext<"/api/documents/[cid]">) {
  const session = await getCurrentSession();
  if (!session) return jsonError("Sign in to retrieve this document.", 401);

  const { cid } = await context.params;
  const [document] = await getDb()
    .select({
      cid: loanDocuments.cid,
      uploadedBy: loanDocuments.uploadedBy,
      fileName: loanDocuments.fileName,
      mediaType: loanDocuments.mediaType,
    })
    .from(loanDocuments)
    .where(eq(loanDocuments.cid, cid))
    .limit(1);
  if (!document) return jsonError("The document was not found.", 404);
  if (session.user.role === "borrower" && document.uploadedBy !== session.user.id) {
    return jsonError("You do not have access to this document.", 403);
  }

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

  const headers = new Headers({
    "Content-Type": document.mediaType,
    "Content-Disposition": `attachment; filename="${document.fileName.replace(/["\\\r\n]/g, "_")}"`,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  });
  return new Response(upstream.body, { status: 200, headers });
}
