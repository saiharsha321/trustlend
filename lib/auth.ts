import "server-only";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { and, eq, gt, sql } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { SignJWT } from "jose";
import { getDb } from "@/lib/db";
import { getIdentitySecret } from "@/lib/env";
import { sessions, users, userRole } from "@/db/schema";

export const SESSION_COOKIE = "trustlend_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 8;
export type UserRole = (typeof userRole.enumValues)[number];

export type SafeUser = {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  did: string;
};

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function portalPath(role: UserRole) {
  return `/${role}`;
}

export async function issueIdentityCredential(user: Pick<SafeUser, "id" | "fullName" | "role" | "did">) {
  const secret = new TextEncoder().encode(getIdentitySecret());
  return new SignJWT({
    did: user.did,
    name: user.fullName,
    role: user.role,
    issuedAt: new Date().toISOString(),
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer("TrustLend Demo Issuer")
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime("10y")
    .sign(secret);
}

async function isHttpsRequest() {
  const h = await headers();
  const proto = h.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (proto) return proto === "https";
  return false;
}

export async function createMfaVerifiedSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000);
  await getDb().insert(sessions).values({
    userId,
    tokenHash: hashToken(token),
    mfaVerified: true,
    expiresAt,
  });

  const cookieStore = await cookies();
  const secure = await isHttpsRequest();
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function getCurrentSession() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const [record] = await getDb()
    .select({
      sessionId: sessions.id,
      id: users.id,
      fullName: users.fullName,
      email: users.email,
      role: users.role,
      did: users.did,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(
      and(
        eq(sessions.tokenHash, hashToken(token)),
        eq(sessions.mfaVerified, true),
        gt(sessions.expiresAt, sql`NOW()`),
        eq(users.isActive, true),
      ),
    )
    .limit(1);

  if (!record) return null;
  const { sessionId, ...user } = record;
  return { sessionId, user };
}

export async function revokeCurrentSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const secure = await isHttpsRequest();
  cookieStore.set(SESSION_COOKIE, "", {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  if (token) {
    await getDb().delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
  }
}

export function createDid() {
  return `did:trustlend:${randomUUID()}`;
}
