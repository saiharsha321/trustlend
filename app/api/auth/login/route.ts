import { compare } from "bcryptjs";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { createAuthChallenge } from "@/lib/auth/challenge";
import { getDb } from "@/lib/db";
import { hasSameOrigin, jsonError } from "@/lib/http";
import { consumeRateLimit, getClientAddress } from "@/lib/rate-limit";
import { users } from "@/db/schema";

const loginSchema = z.object({
  email: z.string().trim().email().max(320).transform((value) => value.toLowerCase()),
  password: z.string().min(1).max(128),
});

export async function POST(request: Request) {
  if (!hasSameOrigin(request)) return jsonError("Request origin could not be verified.", 403);

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return jsonError("Enter your email and password.", 400);
  }
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) return jsonError("Enter a valid email and password.", 400);

  try {
    const [ipLimit, emailLimit] = await Promise.all([
      consumeRateLimit("login-ip", getClientAddress(request), 60, 15 * 60),
      consumeRateLimit("login-email", parsed.data.email, 12, 15 * 60),
    ]);
    const blocked = [ipLimit, emailLimit].find((limit) => !limit.allowed);
    if (blocked) {
      return Response.json({ error: "Too many sign-in attempts. Please try again later." }, {
        status: 429,
        headers: { "Retry-After": String(blocked.retryAfterSeconds) },
      });
    }
    const [user] = await getDb()
      .select({ id: users.id, role: users.role, passwordHash: users.passwordHash, isActive: users.isActive })
      .from(users)
      .where(eq(users.email, parsed.data.email))
      .limit(1);

    if (!user) {
      return jsonError("Email or password is incorrect.", 401);
    }
    if (!user.passwordHash) {
      return jsonError("This account uses Google Sign-In. Continue with Google instead.", 401);
    }
    if (!(await compare(parsed.data.password, user.passwordHash))) {
      return jsonError("Email or password is incorrect.", 401);
    }
    if (!user.isActive) {
      return jsonError("This demo account has been deactivated by an administrator.", 403);
    }

    const challenge = await createAuthChallenge(user.id);
    return Response.json({ redirectTo: challenge.redirectTo, mfaRequired: true, purpose: challenge.purpose });
  } catch (error) {
    console.error("Login service unavailable:", error instanceof Error ? error.message : String(error));
    return jsonError("Sign in is temporarily unavailable. Try again shortly.", 503);
  }
}
