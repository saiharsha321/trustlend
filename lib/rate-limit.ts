import "server-only";
import { createHash } from "node:crypto";
import { lt, sql } from "drizzle-orm";
import { authRateLimits } from "@/db/schema";
import { getDb } from "@/lib/db";

export async function consumeRateLimit(scope: string, identifier: string, maximum: number, windowSeconds: number) {
  const now = new Date();
  const resetBefore = new Date(now.getTime() - windowSeconds * 1000);
  const expiredBefore = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const resetBeforeIso = resetBefore.toISOString();
  const nowIso = now.toISOString();
  const keyHash = createHash("sha256").update(`${scope}\0${identifier}`).digest("hex");
  const database = getDb();
  if (Math.random() < 0.05) {
    await database.delete(authRateLimits).where(lt(authRateLimits.updatedAt, expiredBefore));
  }
  const [record] = await database
    .insert(authRateLimits)
    .values({ keyHash, windowStartedAt: now, attempts: 1, updatedAt: now })
    .onConflictDoUpdate({
      target: authRateLimits.keyHash,
      set: {
        windowStartedAt: sql`CASE WHEN ${authRateLimits.windowStartedAt} <= ${resetBeforeIso}::timestamptz THEN ${nowIso}::timestamptz ELSE ${authRateLimits.windowStartedAt} END`,
        attempts: sql`CASE WHEN ${authRateLimits.windowStartedAt} <= ${resetBeforeIso}::timestamptz THEN 1 ELSE ${authRateLimits.attempts} + 1 END`,
        updatedAt: now,
      },
    })
    .returning({
      attempts: authRateLimits.attempts,
      windowStartedAt: authRateLimits.windowStartedAt,
    });

  if (!record) throw new Error("Rate limit state could not be persisted.");
  const resetAt = record.windowStartedAt.getTime() + windowSeconds * 1000;
  return {
    allowed: record.attempts <= maximum,
    retryAfterSeconds: Math.max(1, Math.ceil((resetAt - now.getTime()) / 1000)),
  };
}

export function getClientAddress(request: Request) {
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}
