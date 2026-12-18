import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { mfaRecoveryCodes, userMfa } from "@/db/schema";
import { createMfaVerifiedSession, portalPath } from "@/lib/auth";
import { consumeAuthChallenge, getCurrentAuthChallenge } from "@/lib/auth/challenge";
import { decryptTotpSecret, generateRecoveryCodes, hashRecoveryCode, verifyTotp } from "@/lib/auth/totp";
import { getDb } from "@/lib/db";
import { getMfaEncryptionKey } from "@/lib/env";
import { hasSameOrigin, jsonError } from "@/lib/http";
import { consumeRateLimit } from "@/lib/rate-limit";

const verifySchema = z.object({
  code: z.string().trim().min(6).max(32),
});

export async function POST(request: Request) {
  if (!hasSameOrigin(request)) return jsonError("Request origin could not be verified.", 403);

  const challenge = await getCurrentAuthChallenge();
  if (!challenge) return jsonError("Your MFA challenge has expired. Please sign in again.", 401);

  const rateLimit = await consumeRateLimit("mfa-verify", challenge.userId, 10, 15 * 60);
  if (!rateLimit.allowed) {
    return Response.json(
      { error: "Too many MFA attempts. Please try again later." },
      { status: 429, headers: { "Retry-After": String(rateLimit.retryAfterSeconds) } },
    );
  }

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return jsonError("Enter your 6-digit authenticator code.", 400);
  }
  const parsed = verifySchema.safeParse(input);
  if (!parsed.success) return jsonError("Enter a valid 6-digit code or recovery code.", 400);

  let key: Buffer;
  try {
    key = getMfaEncryptionKey();
  } catch {
    return jsonError("MFA_ENCRYPTION_KEY is not configured on the server.", 503);
  }

  const db = getDb();
  const code = parsed.data.code.replace(/\s+/g, "");

  if (challenge.purpose === "mfa_enroll") {
    const [mfa] = await db
      .select()
      .from(userMfa)
      .where(and(eq(userMfa.userId, challenge.userId), gt(userMfa.pendingExpiresAt, sql`NOW()`)))
      .limit(1);

    if (!mfa) {
      return jsonError("MFA enrollment setup expired. Click Regenerate secret and try again.", 400);
    }

    const secret = decryptTotpSecret(mfa.secretCiphertext, key);
    if (!verifyTotp(secret, code)) {
      return jsonError("Invalid 6-digit authenticator code. Check your device clock and try again.", 401);
    }

    const recoveryCodes = generateRecoveryCodes(10);
    const now = new Date();

    await db.transaction(async (tx) => {
      await tx
        .update(userMfa)
        .set({ enabledAt: now, pendingExpiresAt: null, updatedAt: now })
        .where(eq(userMfa.userId, challenge.userId));

      await tx.delete(mfaRecoveryCodes).where(eq(mfaRecoveryCodes.userId, challenge.userId));
      await tx.insert(mfaRecoveryCodes).values(
        recoveryCodes.map((raw) => ({
          userId: challenge.userId,
          codeHash: hashRecoveryCode(raw)!,
        })),
      );
    });

    await consumeAuthChallenge(challenge.challengeId);
    await createMfaVerifiedSession(challenge.userId);

    return Response.json({
      redirectTo: portalPath(challenge.role),
      recoveryCodes,
    });
  }

  // mfa_verify
  const [mfa] = await db.select().from(userMfa).where(eq(userMfa.userId, challenge.userId)).limit(1);
  if (!mfa || !mfa.enabledAt) {
    return jsonError("MFA is not enrolled on this account.", 400);
  }

  const secret = decryptTotpSecret(mfa.secretCiphertext, key);
  let verified = verifyTotp(secret, code);

  if (!verified) {
    const recoveryHash = hashRecoveryCode(code);
    if (recoveryHash) {
      const [unused] = await db
        .update(mfaRecoveryCodes)
        .set({ usedAt: new Date() })
        .where(
          and(
            eq(mfaRecoveryCodes.userId, challenge.userId),
            eq(mfaRecoveryCodes.codeHash, recoveryHash),
            isNull(mfaRecoveryCodes.usedAt),
          ),
        )
        .returning({ id: mfaRecoveryCodes.id });
      verified = Boolean(unused);
    }
  }

  if (!verified) {
    return jsonError("Invalid authenticator or recovery code.", 401);
  }

  await consumeAuthChallenge(challenge.challengeId);
  await createMfaVerifiedSession(challenge.userId);

  return Response.json({
    redirectTo: portalPath(challenge.role),
  });
}
