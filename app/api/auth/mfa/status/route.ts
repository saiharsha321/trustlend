import { eq } from "drizzle-orm";
import { oauthAccounts, userMfa } from "@/db/schema";
import { getCurrentSession } from "@/lib/auth";
import { getCurrentAuthChallenge } from "@/lib/auth/challenge";
import { getDb } from "@/lib/db";
import { jsonError } from "@/lib/http";

export async function GET() {
  const session = await getCurrentSession();
  if (session) {
    const db = getDb();
    const [mfa, linked] = await Promise.all([
      db.select({ enabledAt: userMfa.enabledAt }).from(userMfa).where(eq(userMfa.userId, session.user.id)).limit(1),
      db
        .select({ provider: oauthAccounts.provider, providerEmail: oauthAccounts.providerEmail })
        .from(oauthAccounts)
        .where(eq(oauthAccounts.userId, session.user.id)),
    ]);

    return Response.json({
      authenticated: true,
      mfaEnabled: Boolean(mfa[0]?.enabledAt),
      linkedAccounts: linked,
    });
  }

  const challenge = await getCurrentAuthChallenge();
  if (!challenge) return jsonError("Authentication required.", 401);

  return Response.json({
    authenticated: false,
    challenge: {
      purpose: challenge.purpose,
      email: challenge.email,
      fullName: challenge.fullName,
      role: challenge.role,
    },
  });
}
