import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { emailOtpCodes, users } from "@/db/schema";
import { createAuthChallenge } from "@/lib/auth/challenge";
import {
  hashEmailOtp,
  issueEmailVerificationToken,
  timingSafeHashEquals,
} from "@/lib/auth/email-otp";
import { getDb } from "@/lib/db";
import { hasSameOrigin, jsonError } from "@/lib/http";
import { consumeRateLimit } from "@/lib/rate-limit";

const verifySchema = z.object({
  email: z.string().trim().email().max(320).transform((v) => v.toLowerCase()),
  code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit verification code."),
  purpose: z.enum(["signup", "login"]).default("signup"),
});

export async function POST(request: Request) {
  if (!hasSameOrigin(request)) return jsonError("Request origin could not be verified.", 403);

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return jsonError("Provide your email and 6-digit code.", 400);
  }
  const parsed = verifySchema.safeParse(input);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message ?? "Enter a valid email and 6-digit code.", 400);
  }

  const { email, code, purpose } = parsed.data;
  const limit = await consumeRateLimit("email-otp-verify", email, 10, 15 * 60);
  if (!limit.allowed) {
    return Response.json(
      { error: "Too many verification attempts. Request a new code later." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const db = getDb();
  const [record] = await db
    .select()
    .from(emailOtpCodes)
    .where(
      and(
        eq(emailOtpCodes.email, email),
        eq(emailOtpCodes.purpose, purpose),
        isNull(emailOtpCodes.consumedAt),
        gt(emailOtpCodes.expiresAt, sql`NOW()`),
      ),
    )
    .orderBy(desc(emailOtpCodes.createdAt))
    .limit(1);

  if (!record || record.attempts >= 5) {
    return jsonError("Verification code expired or locked. Request a new code.", 400);
  }

  const submittedHash = hashEmailOtp(email, code, purpose);
  if (!timingSafeHashEquals(submittedHash, record.codeHash)) {
    await db
      .update(emailOtpCodes)
      .set({ attempts: record.attempts + 1 })
      .where(eq(emailOtpCodes.id, record.id));
    return jsonError("Incorrect verification code.", 401);
  }

  await db
    .update(emailOtpCodes)
    .set({ consumedAt: new Date() })
    .where(eq(emailOtpCodes.id, record.id));

  if (purpose === "login") {
    const [user] = await db
      .select({ id: users.id, isActive: users.isActive })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);
    if (!user || !user.isActive) {
      return jsonError("Account not found or deactivated.", 403);
    }
    const challenge = await createAuthChallenge(user.id);
    return Response.json({ verified: true, redirectTo: challenge.redirectTo });
  }

  const verificationToken = await issueEmailVerificationToken(email, "signup");
  return Response.json({ verified: true, verificationToken });
}
