import { hash } from "bcryptjs";
import { randomUUID, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { createDid, issueIdentityCredential } from "@/lib/auth";
import { createAuthChallenge } from "@/lib/auth/challenge";
import { verifyEmailVerificationToken } from "@/lib/auth/email-otp";
import { getDb } from "@/lib/db";
import { hasSameOrigin, isUniqueViolation, jsonError } from "@/lib/http";
import { appendLedgerEvent } from "@/lib/ledger";
import { verifyKycPdfAttestation } from "@/lib/kyc/verifySignedKycPdf";
import { consumeRateLimit, getClientAddress } from "@/lib/rate-limit";
import { users } from "@/db/schema";

function isAdultDob(dobStr: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dobStr)) return false;
  const dob = new Date(`${dobStr}T00:00:00Z`);
  if (Number.isNaN(dob.getTime())) return false;
  const now = new Date();
  let age = now.getUTCFullYear() - dob.getUTCFullYear();
  const m = now.getUTCMonth() - dob.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < dob.getUTCDate())) {
    age -= 1;
  }
  return age >= 18 && age <= 120;
}

const signupSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(320).transform((value) => value.toLowerCase()),
  dob: z.string().trim().refine(isAdultDob, "Enter a valid date of birth (must be at least 18 years old)."),
  emailVerificationToken: z.string().min(10, "Verify your email address with the OTP sent to your inbox first."),
  password: z.string().min(6, "Password must be at least 6 characters.").max(128),
  role: z.enum(["borrower", "lender"]),
  lenderInviteCode: z.string().max(200).optional(),
  kycPdfAttestation: z.string().min(1).max(4096).optional(),
});

export async function POST(request: Request) {
  if (!hasSameOrigin(request)) return jsonError("Request origin could not be verified.", 403);

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return jsonError("Please submit valid account details.", 400);
  }
  const parsed = signupSchema.safeParse(input);
  if (!parsed.success) {
    return jsonError(
      parsed.error.issues[0]?.message ?? "Enter a name, valid email, password of at least 6 characters, and account type.",
      400,
    );
  }

  try {
    const { fullName, email, dob, emailVerificationToken, password, role, lenderInviteCode, kycPdfAttestation } = parsed.data;
    const emailVerified = await verifyEmailVerificationToken(emailVerificationToken, email, "signup").catch(() => false);
    if (!emailVerified) {
      return jsonError("Email verification expired or invalid. Verify your email with a new OTP.", 403);
    }
    const rateLimit = await consumeRateLimit("signup-ip", getClientAddress(request), 10, 60 * 60);
    if (!rateLimit.allowed) {
      return Response.json({ error: "Too many signup attempts. Please try again later." }, {
        status: 429,
        headers: { "Retry-After": String(rateLimit.retryAfterSeconds) },
      });
    }
    if (role === "lender") {
      const expectedCode = process.env.LENDER_SIGNUP_CODE;
      const provided = Buffer.from(lenderInviteCode ?? "");
      const expected = Buffer.from(expectedCode ?? "");
      const validCode = expected.length > 0 && provided.length === expected.length && timingSafeEqual(provided, expected);
      if (!validCode) return jsonError("Lender accounts are invitation-only. Contact the platform team for access.", 403);
    }
    if (role !== "borrower" && kycPdfAttestation) {
      return jsonError("PDF identity verification is only supported for borrower signup.", 400);
    }
    const verifiedKyc = kycPdfAttestation
      ? await verifyKycPdfAttestation(kycPdfAttestation, fullName)
      : null;
    if (kycPdfAttestation && !verifiedKyc) {
      return jsonError("The signed PDF verification has expired or does not match this account name. Verify the PDF again.", 400);
    }
    const did = createDid();
    const id = randomUUID();
    const credential = await issueIdentityCredential({ id, fullName, role, did });
    const passwordHash = await hash(password, 12);
    await getDb().transaction(async (tx) => {
      await tx.insert(users).values({
        id,
        fullName,
        email,
        dob,
        emailVerifiedAt: new Date(),
        passwordHash,
        role,
        did,
        identityCredential: credential,
      });
      await appendLedgerEvent(
        {
          eventType: "IDENTITY_REGISTERED",
          actorId: id,
          actorRole: role,
          payload: {
            userId: id,
            did,
            role,
            kycVerified: Boolean(verifiedKyc),
            kycDocType: verifiedKyc ? "TRUSTLEND_SYNTHETIC_IDENTITY_PDF" : null,
            kycPayloadHash: verifiedKyc?.documentSha256 ?? null,
          },
        },
        tx,
      );
    });
    try {
      const challenge = await createAuthChallenge(id);
      return Response.json(
        { redirectTo: challenge.redirectTo, mfaRequired: true, purpose: challenge.purpose },
        { status: 201 },
      );
    } catch {
      console.error("New account MFA challenge could not be created.");
      return jsonError("Your account was created, but sign-in could not start. Please sign in with your new credentials.", 503);
    }
  } catch (error) {
    if (isUniqueViolation(error)) return jsonError("An account with this email already exists. Try signing in instead.", 409);
    console.error("Registration service unavailable:", error instanceof Error ? error.message : String(error));
    return jsonError("Account setup is temporarily unavailable. Check the server configuration and try again.", 503);
  }
}
