import { and, eq } from "drizzle-orm";
import { oauthAccounts } from "@/db/schema";
import { getCurrentSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { hasSameOrigin, jsonError } from "@/lib/http";

export async function GET() {
  const session = await getCurrentSession();
  if (!session) return jsonError("MFA-authenticated session required.", 401);

  const accounts = await getDb()
    .select({
      provider: oauthAccounts.provider,
      providerEmail: oauthAccounts.providerEmail,
      createdAt: oauthAccounts.createdAt,
    })
    .from(oauthAccounts)
    .where(eq(oauthAccounts.userId, session.user.id));

  return Response.json({ accounts });
}

export async function DELETE(request: Request) {
  if (!hasSameOrigin(request)) return jsonError("Request origin could not be verified.", 403);
  const session = await getCurrentSession();
  if (!session) return jsonError("MFA-authenticated session required.", 401);

  const provider = new URL(request.url).searchParams.get("provider");
  if (provider !== "google") return jsonError("Unsupported provider.", 400);

  await getDb()
    .delete(oauthAccounts)
    .where(and(eq(oauthAccounts.userId, session.user.id), eq(oauthAccounts.provider, "google")));

  return Response.json({ unlinked: "google" });
}
