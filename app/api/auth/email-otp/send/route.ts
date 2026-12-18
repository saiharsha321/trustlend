import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { emailOtpCodes, users } from "@/db/schema";
import { generateSixDigitOtp, hashEmailOtp } from "@/lib/auth/email-otp";
import { getDb } from "@/lib/db";
import { sendEmailOtp } from "@/lib/email/smtp";
import { hasSameOrigin, jsonError } from "@/lib/http";
import { consumeRateLimit, getClientAddress } from "@/lib/rate-limit";

const sendSchema = z.object({
  email: z.string().trim().email().max(320).transform((v) => v.toLowerCase()),
  purpose: z.enum(["signup", "login"]).default("signup"),
});

export async function POST(request: Request) {
  if (!hasSameOrigin(request)) return jsonError("Request origin could not be verified.", 403);

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return jsonError("Provide a valid email address.", 400);
  }
  const parsed = sendSchema.safeParse(input);
  if (!parsed.success) return jsonError("Enter a valid email address.", 400);

  const { email, purpose } = parsed.data;

  const [ipLimit, emailLimit] = await Promise.all([
    consumeRateLimit("email-otp-ip", getClientAddress(request), 20, 15 * 60),
    consumeRateLimit("email-otp-send", email, 5, 15 * 60),
  ]);
  const blocked = [ipLimit, emailLimit].find((l) => !l.allowed);
  if (blocked) {
    return Response.json(
      { error: "Too many verification code requests. Please try again later." },
      { status: 429, headers: { "Retry-After": String(blocked.retryAfterSeconds) } },
    );
  }

  const db = getDb();
  const [existingUser] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (purpose === "signup" && existingUser) {
    return jsonError("An account with this email already exists. Try signing in instead.", 409);
  }
  if (purpose === "login" && !existingUser) {
    return jsonError("No account found for this email.", 404);
  }

  const code = generateSixDigitOtp();
  const codeHash = hashEmailOtp(email, code, purpose);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 10 * 60 * 1000);

  // Send via SMTP first so we don't store unusable codes if SMTP isn't configured
  try {
    await sendEmailOtp({ to: email, code, purpose });
  } catch (err) {
    const message = err instanceof Error ? err.message : "SMTP delivery failed.";
    console.error("SMTP OTP send failed:", message);
    return jsonError(
      message.includes("SMTP_")
        ? "SMTP server is not configured. Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and SMTP_FROM in env."
        : "Could not send verification email via SMTP. Check your SMTP settings and try again.",
      503,
    );
  }

  await db.transaction(async (tx) => {
    await tx
      .update(emailOtpCodes)
      .set({ consumedAt: now })
      .where(and(eq(emailOtpCodes.email, email), eq(emailOtpCodes.purpose, purpose), isNull(emailOtpCodes.consumedAt)));

    await tx.insert(emailOtpCodes).values({
      email,
      codeHash,
      purpose,
      attempts: 0,
      expiresAt,
    });
  });

  return Response.json({ sent: true, expiresInSeconds: 600 });
}
