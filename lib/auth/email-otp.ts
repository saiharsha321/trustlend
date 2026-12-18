import "server-only";
import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { getIdentitySecret } from "@/lib/env";

export type EmailOtpPurpose = "signup" | "login";

export function generateSixDigitOtp() {
  return String(randomInt(100_000, 1_000_000));
}

export function hashEmailOtp(email: string, code: string, purpose: EmailOtpPurpose) {
  return createHash("sha256")
    .update(`${email.toLowerCase()}\0${code}\0${purpose}`)
    .digest("hex");
}

export function timingSafeHashEquals(aHex: string, bHex: string) {
  const a = Buffer.from(aHex, "hex");
  const b = Buffer.from(bHex, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function issueEmailVerificationToken(email: string, purpose: EmailOtpPurpose) {
  const secret = new TextEncoder().encode(getIdentitySecret());
  return new SignJWT({
    email: email.toLowerCase(),
    purpose,
    type: "email_otp_verified",
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer("TrustLend Email Verifier")
    .setIssuedAt()
    .setExpirationTime("20m")
    .sign(secret);
}

export async function verifyEmailVerificationToken(
  token: string,
  expectedEmail: string,
  expectedPurpose: EmailOtpPurpose,
) {
  const secret = new TextEncoder().encode(getIdentitySecret());
  const { payload } = await jwtVerify(token, secret, {
    issuer: "TrustLend Email Verifier",
  });
  return (
    payload.type === "email_otp_verified" &&
    payload.email === expectedEmail.toLowerCase() &&
    payload.purpose === expectedPurpose
  );
}
