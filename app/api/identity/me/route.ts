import { eq } from "drizzle-orm";
import { getCurrentSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { jsonError } from "@/lib/http";
import { users } from "@/db/schema";

export const instant = false;

export async function GET() {
  try {
    const session = await getCurrentSession();
    if (!session) return jsonError("Sign in to view your digital identity.", 401);
    const [user] = await getDb()
      .select({ did: users.did, credential: users.identityCredential })
      .from(users)
      .where(eq(users.id, session.user.id))
      .limit(1);
    if (!user) return jsonError("Your digital identity could not be found.", 404);
    return Response.json(user, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    console.error("Identity lookup service unavailable.");
    return jsonError("Your digital identity is temporarily unavailable.", 503);
  }
}
