import { randomBytes } from "node:crypto";
import { userMfa } from "@/db/schema";
import { getCurrentAuthChallenge } from "@/lib/auth/challenge";
import { encodeBase32, encryptTotpSecret } from "@/lib/auth/totp";
import { getDb } from "@/lib/db";
import { getMfaEncryptionKey } from "@/lib/env";
import { hasSameOrigin, jsonError } from "@/lib/http";

export async function POST(request: Request) {
  if (!hasSameOrigin(request)) return jsonError("Request origin could not be verified.", 403);

  const challenge = await getCurrentAuthChallenge();
  if (!challenge) return jsonError("Sign in first to enroll MFA.", 401);
  if (challenge.purpose !== "mfa_enroll") {
    return jsonError("MFA is already enrolled for this account.", 409);
  }

  let key: Buffer;
  try {
    key = getMfaEncryptionKey();
  } catch {
    return jsonError("MFA_ENCRYPTION_KEY is not configured on the server.", 503);
  }

  const secret = encodeBase32(randomBytes(20));
  const secretCiphertext = encryptTotpSecret(secret, key);
  const now = new Date();
  const pendingExpiresAt = new Date(now.getTime() + 10 * 60 * 1000);

  await getDb()
    .insert(userMfa)
    .values({
      userId: challenge.userId,
      secretCiphertext,
      enabledAt: null,
      pendingExpiresAt,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: userMfa.userId,
      set: {
        secretCiphertext,
        enabledAt: null,
        pendingExpiresAt,
        updatedAt: now,
      },
    });

  const label = encodeURIComponent(`TrustLend:${challenge.email}`);
  const otpauthUri = `otpauth://totp/${label}?secret=${secret}&issuer=TrustLend&algorithm=SHA1&digits=6&period=30`;

  return Response.json({ secret, otpauthUri });
}
