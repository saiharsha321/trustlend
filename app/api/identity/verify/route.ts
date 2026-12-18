import { jwtVerify } from "jose";
import { z } from "zod";
import { getCurrentSession } from "@/lib/auth";
import { getIdentitySecret } from "@/lib/env";
import { hasSameOrigin, jsonError } from "@/lib/http";

const verifySchema = z.object({ credential: z.string().min(1).max(10_000) });

export async function POST(request: Request) {
  if (!hasSameOrigin(request)) return jsonError("Request origin could not be verified.", 403);
  let session: Awaited<ReturnType<typeof getCurrentSession>>;
  try {
    session = await getCurrentSession();
  } catch {
    console.error("Identity verification service unavailable.");
    return jsonError("Identity verification is temporarily unavailable.", 503);
  }
  if (!session) return jsonError("Sign in to verify a credential.", 401);

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return jsonError("Submit a valid credential to verify.", 400);
  }
  const parsed = verifySchema.safeParse(input);
  if (!parsed.success) return jsonError("Submit a valid credential to verify.", 400);

  let secret: Uint8Array;
  try {
    secret = new TextEncoder().encode(getIdentitySecret());
  } catch {
    console.error("Identity signing configuration unavailable.");
    return jsonError("Identity verification is temporarily unavailable.", 503);
  }
  try {
    const { payload } = await jwtVerify(parsed.data.credential, secret, {
      algorithms: ["HS256"],
      issuer: "TrustLend Demo Issuer",
    });
    return Response.json({ valid: payload.sub === session.user.id && payload.did === session.user.did });
  } catch {
    return Response.json({ valid: false });
  }
}
