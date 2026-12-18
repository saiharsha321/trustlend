import { randomUUID } from "node:crypto";
import { and, eq, gt, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { googleOAuthStates, oauthAccounts, users } from "@/db/schema";
import { createDid, getCurrentSession, issueIdentityCredential, portalPath } from "@/lib/auth";
import { createAuthChallenge } from "@/lib/auth/challenge";
import { exchangeGoogleCode, sha256Hex, verifyGoogleIdToken } from "@/lib/auth/google";
import { getDb } from "@/lib/db";
import { getGoogleOAuthConfig } from "@/lib/env";
import { appendLedgerEvent } from "@/lib/ledger";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const oauthError = url.searchParams.get("error");

  let config: ReturnType<typeof getGoogleOAuthConfig>;
  try {
    config = getGoogleOAuthConfig();
  } catch {
    return NextResponse.redirect(new URL("/login?error=Google+OAuth+is+not+configured.", request.url));
  }

  if (oauthError || !code || !state) {
    return NextResponse.redirect(new URL("/login?error=Google+sign-in+was+cancelled+or+failed.", request.url));
  }

  const db = getDb();
  const [oauthState] = await db
    .delete(googleOAuthStates)
    .where(and(eq(googleOAuthStates.stateHash, sha256Hex(state)), gt(googleOAuthStates.expiresAt, sql`NOW()`)))
    .returning();

  if (!oauthState) {
    return NextResponse.redirect(new URL("/login?error=Google+sign-in+state+expired.+Please+try+again.", request.url));
  }

  let googleUser: { sub: string; email: string; name: string };
  try {
    const redirectUri = `${config.appUrl}/api/auth/google/callback`;
    const idToken = await exchangeGoogleCode({
      code,
      codeVerifier: oauthState.codeVerifier,
      clientId: config.clientId,
      clientSecret: config.clientSecret,
      redirectUri,
    });
    googleUser = await verifyGoogleIdToken({
      idToken,
      clientId: config.clientId,
      expectedNonce: oauthState.nonce,
    });
  } catch {
    const target = oauthState.intent === "signup" ? "/signup" : "/login";
    return NextResponse.redirect(new URL(`${target}?error=Google+identity+verification+failed.`, request.url));
  }

  if (oauthState.intent === "link") {
    const session = await getCurrentSession();
    if (!session || session.user.id !== oauthState.userId) {
      return NextResponse.redirect(new URL("/login?error=MFA-verified+session+required+to+link+Google.", request.url));
    }

    const [alreadyLinked] = await db
      .select({ userId: oauthAccounts.userId })
      .from(oauthAccounts)
      .where(and(eq(oauthAccounts.provider, "google"), eq(oauthAccounts.providerAccountId, googleUser.sub)))
      .limit(1);

    if (alreadyLinked && alreadyLinked.userId !== session.user.id) {
      return NextResponse.redirect(
        new URL(`${portalPath(session.user.role)}?error=This+Google+account+is+already+linked+to+another+user.`, request.url),
      );
    }

    if (!alreadyLinked) {
      await db
        .insert(oauthAccounts)
        .values({
          userId: session.user.id,
          provider: "google",
          providerAccountId: googleUser.sub,
          providerEmail: googleUser.email,
        })
        .onConflictDoNothing();
    }

    return NextResponse.redirect(new URL(`${portalPath(session.user.role)}?linked=google`, request.url));
  }

  const [linked] = await db
    .select({
      userId: oauthAccounts.userId,
      isActive: users.isActive,
    })
    .from(oauthAccounts)
    .innerJoin(users, eq(oauthAccounts.userId, users.id))
    .where(and(eq(oauthAccounts.provider, "google"), eq(oauthAccounts.providerAccountId, googleUser.sub)))
    .limit(1);

  if (oauthState.intent === "login") {
    if (!linked) {
      return NextResponse.redirect(
        new URL(
          "/login?error=No+TrustLend+account+is+linked+to+this+Google+identity.+Sign+in+with+password+and+link+Google+after+MFA,+or+sign+up.",
          request.url,
        ),
      );
    }
    if (!linked.isActive) {
      return NextResponse.redirect(new URL("/login?error=This+account+has+been+deactivated.", request.url));
    }

    await createAuthChallenge(linked.userId);
    return NextResponse.redirect(new URL("/mfa", request.url));
  }

  // intent === "signup"
  if (linked) {
    if (!linked.isActive) {
      return NextResponse.redirect(new URL("/login?error=This+account+has+been+deactivated.", request.url));
    }
    await createAuthChallenge(linked.userId);
    return NextResponse.redirect(new URL("/mfa", request.url));
  }

  const [existingEmail] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, googleUser.email))
    .limit(1);

  if (existingEmail) {
    return NextResponse.redirect(
      new URL(
        "/signup?error=An+account+with+this+email+already+exists.+Sign+in+with+password+and+link+Google+after+MFA.",
        request.url,
      ),
    );
  }

  const role = oauthState.role ?? "borrower";
  const id = randomUUID();
  const did = createDid();
  const credential = await issueIdentityCredential({
    id,
    fullName: googleUser.name,
    role,
    did,
  });

  await db.transaction(async (tx) => {
    await tx.insert(users).values({
      id,
      fullName: googleUser.name,
      email: googleUser.email,
      passwordHash: null,
      role,
      did,
      identityCredential: credential,
    });
    await tx.insert(oauthAccounts).values({
      userId: id,
      provider: "google",
      providerAccountId: googleUser.sub,
      providerEmail: googleUser.email,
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
          authMethod: "google_oauth",
        },
      },
      tx,
    );
  });

  await createAuthChallenge(id);
  return NextResponse.redirect(new URL("/mfa", request.url));
}
