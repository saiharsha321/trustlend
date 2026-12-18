import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNotNull, sql } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { authChallenges, userMfa, users, type UserRole } from "@/lib/auth-types";
import { getDb } from "@/lib/db";

export const CHALLENGE_COOKIE = "trustlend_challenge";
export const CHALLENGE_TTL_SECONDS = 60 * 10;

export type ChallengePurpose = "mfa_enroll" | "mfa_verify";

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

async function isHttpsRequest() {
  const h = await headers();
  const proto = h.get("x-forwarded-proto")?.split(",")[0]?.trim();
  return proto === "https";
}

export async function createAuthChallenge(userId: string): Promise<{ purpose: ChallengePurpose; redirectTo: string }> {
  const db = getDb();
  const [mfa] = await db
    .select({ enabledAt: userMfa.enabledAt })
    .from(userMfa)
    .where(and(eq(userMfa.userId, userId), isNotNull(userMfa.enabledAt)))
    .limit(1);

  const purpose: ChallengePurpose = mfa ? "mfa_verify" : "mfa_enroll";
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + CHALLENGE_TTL_SECONDS * 1000);

  await db.insert(authChallenges).values({
    userId,
    tokenHash: hashToken(token),
    purpose,
    expiresAt,
  });

  const cookieStore = await cookies();
  cookieStore.set(CHALLENGE_COOKIE, token, {
    httpOnly: true,
    secure: await isHttpsRequest(),
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });

  return { purpose, redirectTo: "/mfa" };
}

export type ActiveChallenge = {
  challengeId: string;
  userId: string;
  purpose: ChallengePurpose;
  email: string;
  fullName: string;
  role: UserRole;
};

export async function getCurrentAuthChallenge(): Promise<ActiveChallenge | null> {
  const token = (await cookies()).get(CHALLENGE_COOKIE)?.value;
  if (!token) return null;

  const [record] = await getDb()
    .select({
      challengeId: authChallenges.id,
      userId: authChallenges.userId,
      purpose: authChallenges.purpose,
      email: users.email,
      fullName: users.fullName,
      role: users.role,
    })
    .from(authChallenges)
    .innerJoin(users, eq(authChallenges.userId, users.id))
    .where(
      and(
        eq(authChallenges.tokenHash, hashToken(token)),
        gt(authChallenges.expiresAt, sql`NOW()`),
        eq(users.isActive, true),
      ),
    )
    .limit(1);

  if (!record) return null;
  if (record.purpose !== "mfa_enroll" && record.purpose !== "mfa_verify") return null;

  return {
    challengeId: record.challengeId,
    userId: record.userId,
    purpose: record.purpose,
    email: record.email,
    fullName: record.fullName,
    role: record.role,
  };
}

export async function consumeAuthChallenge(challengeId: string) {
  await getDb().delete(authChallenges).where(eq(authChallenges.id, challengeId));
  const cookieStore = await cookies();
  cookieStore.set(CHALLENGE_COOKIE, "", {
    httpOnly: true,
    secure: await isHttpsRequest(),
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}
