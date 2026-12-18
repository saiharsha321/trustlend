import { desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { ledgerEvents, loans } from "@/db/schema";
import { getCurrentSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { jsonError } from "@/lib/http";

export async function GET(request: Request) {
  const session = await getCurrentSession();
  if (!session) return jsonError("Sign in to view ledger events.", 401);

  const loanIdParam = new URL(request.url).searchParams.get("loanId");
  if (loanIdParam && !z.string().uuid().safeParse(loanIdParam).success) {
    return jsonError("Invalid loanId parameter.", 400);
  }

  const db = getDb();

  if (session.user.role === "borrower") {
    const ownLoans = await db
      .select({ id: loans.id })
      .from(loans)
      .where(eq(loans.borrowerId, session.user.id));
    const ownIds = ownLoans.map((l) => l.id);
    if (loanIdParam) {
      if (!ownIds.includes(loanIdParam)) {
        return jsonError("You do not have access to this loan's ledger events.", 403);
      }
      const events = await db
        .select()
        .from(ledgerEvents)
        .where(eq(ledgerEvents.loanId, loanIdParam))
        .orderBy(desc(ledgerEvents.seq));
      return Response.json({ events });
    }
    if (ownIds.length === 0) return Response.json({ events: [] });
    const events = await db
      .select()
      .from(ledgerEvents)
      .where(inArray(ledgerEvents.loanId, ownIds))
      .orderBy(desc(ledgerEvents.seq));
    return Response.json({ events });
  }

  const events = loanIdParam
    ? await db
        .select()
        .from(ledgerEvents)
        .where(eq(ledgerEvents.loanId, loanIdParam))
        .orderBy(desc(ledgerEvents.seq))
    : await db.select().from(ledgerEvents).orderBy(desc(ledgerEvents.seq)).limit(200);

  return Response.json({ events });
}
