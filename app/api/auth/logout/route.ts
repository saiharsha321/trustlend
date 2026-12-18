import { revokeCurrentSession } from "@/lib/auth";
import { hasSameOrigin, jsonError } from "@/lib/http";

export async function POST(request: Request) {
  if (!hasSameOrigin(request)) return jsonError("Request origin could not be verified.", 403);
  try {
    await revokeCurrentSession();
    return Response.json({ ok: true });
  } catch {
    console.error("Session revocation service unavailable.");
    return jsonError("Sign out could not reach the session store. Please retry.", 503);
  }
}
