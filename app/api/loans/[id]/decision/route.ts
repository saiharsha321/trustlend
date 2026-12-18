import { eq } from "drizzle-orm";
import { z } from "zod";
import { loans } from "@/db/schema";
import { getCurrentSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { hasSameOrigin, jsonError } from "@/lib/http";
import { appendLedgerEvent } from "@/lib/ledger";

const decisionSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"]),
  reason: z.string().trim().min(3, "A decision reason (at least 3 characters) is required.").max(500),
});

export async function POST(request: Request, context: RouteContext<"/api/loans/[id]/decision">) {
  if (!hasSameOrigin(request)) return jsonError("Request origin could not be verified.", 403);
  const session = await getCurrentSession();
  if (!session) return jsonError("Sign in to record a lending decision.", 401);
  if (session.user.role !== "lender") {
    return jsonError("Only lenders can approve or reject loan applications.", 403);
  }

  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) return jsonError("Invalid loan ID.", 400);

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return jsonError("Invalid decision payload.", 400);
  }
  const parsed = decisionSchema.safeParse(input);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message ?? "Provide decision and required reason.", 400);
  }

  const db = getDb();
  const [loan] = await db.select().from(loans).where(eq(loans.id, id)).limit(1);
  if (!loan) return jsonError("Loan not found.", 404);
  if (loan.status !== "APPLIED" && loan.status !== "RISK_SCORED") {
    return jsonError(`Cannot decide on a loan in ${loan.status} state.`, 409);
  }

  const now = new Date();
  const updated = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(loans)
      .set({
        status: parsed.data.decision,
        decisionBy: session.user.id,
        decisionReason: parsed.data.reason,
        approvedAt: parsed.data.decision === "APPROVED" ? now : null,
        updatedAt: now,
      })
      .where(eq(loans.id, id))
      .returning();

    await appendLedgerEvent(
      {
        loanId: id,
        eventType: "DECISION",
        actorId: session.user.id,
        actorRole: session.user.role,
        payload: {
          loanId: id,
          decision: parsed.data.decision,
          reason: parsed.data.reason,
        },
      },
      tx,
    );
    return row;
  });

  return Response.json({ loan: updated });
}
