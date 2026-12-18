import { randomBytes, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { googleOAuthStates } from "@/db/schema";
import { getCurrentSession, portalPath } from "@/lib/auth";
import { buildGoogleAuthUrl, createPkcePair, sha256Hex } from "@/lib/auth/google";
import { getDb } from "@/lib/db";
import { getGoogleOAuthConfig } from "@/lib/env";

const intentSchema = z.enum(["login", "signup", "link"]);
const roleSchema = z.enum(["borrower", "lender"]);

export async function GET(request: Request) {
  const url = new URL(request.url);
  const intentParsed = intentSchema.safeParse(url.searchParams.get("intent") ?? "login");
  if (!intentParsed.success) {
    return NextResponse.redirect(new URL("/login?error=Invalid+Google+sign-in+request.", request.url));
  }
  const intent = intentParsed.data;

  let config: ReturnType<typeof getGoogleOAuthConfig>;
  try {
    config = getGoogleOAuthConfig();
  } catch {
    const target = intent === "signup" ? "/signup" : "/login";
    return NextResponse.redirect(
      new URL(`${target}?error=Google+OAuth+is+not+configured+on+the+server.`, request.url),
    );
  }

  let userId: string | null = null;
  let role: "borrower" | "lender" | null = null;

  if (intent === "link") {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.redirect(new URL("/login?error=Sign+in+with+MFA+to+link+Google.", request.url));
    }
    userId = session.user.id;
  } else if (intent === "signup") {
    const roleParsed = roleSchema.safeParse(url.searchParams.get("role") ?? "borrower");
    if (!roleParsed.success) {
      return NextResponse.redirect(new URL("/signup?error=Choose+borrower+or+lender+role.", request.url));
    }
    role = roleParsed.data;
    if (role === "lender") {
      const provided = Buffer.from(url.searchParams.get("lenderInviteCode") ?? "");
      const expected = Buffer.from(process.env.LENDER_SIGNUP_CODE ?? "");
      const validCode = expected.length > 0 && provided.length === expected.length && timingSafeEqual(provided, expected);
      if (!validCode) {
        return NextResponse.redirect(
          new URL("/signup?error=Valid+lender+invitation+code+is+required.", request.url),
        );
      }
    }
  }

  const state = randomBytes(32).toString("base64url");
  const nonce = randomBytes(32).toString("base64url");
  const { codeVerifier, codeChallenge } = createPkcePair();

  try {
    await getDb().insert(googleOAuthStates).values({
      stateHash: sha256Hex(state),
      nonce,
      codeVerifier,
      intent,
      userId,
      role,
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    });
  } catch {
    const fallback = intent === "link" ? portalPath("borrower") : `/${intent}`;
    return NextResponse.redirect(new URL(`${fallback}?error=Could+not+start+Google+OAuth.`, request.url));
  }

  const redirectUri = `${config.appUrl}/api/auth/google/callback`;
  const authUrl = buildGoogleAuthUrl({
    clientId: config.clientId,
    redirectUri,
    state,
    nonce,
    codeChallenge,
  });

  return NextResponse.redirect(authUrl);
}
