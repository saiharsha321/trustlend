import { asc } from "drizzle-orm";
import { z } from "zod";
import { ledgerEvents } from "@/db/schema";
import { getCurrentSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { hasSameOrigin, jsonError } from "@/lib/http";
import { verifyLedgerChain } from "@/lib/ledger";

export async function GET(request: Request) {
  const session = await getCurrentSession();
  if (!session) return jsonError("Sign in to verify the ledger.", 401);

  const loanIdParam = new URL(request.url).searchParams.get("loanId");
  if (loanIdParam && !z.string().uuid().safeParse(loanIdParam).success) {
    return jsonError("Invalid loanId parameter.", 400);
  }

  const blocks = await getDb().select().from(ledgerEvents).orderBy(asc(ledgerEvents.seq));
  const result = verifyLedgerChain(blocks);
  const loanEventCount = loanIdParam ? blocks.filter((b) => b.loanId === loanIdParam).length : blocks.length;

  return Response.json({
    ...result,
    loanEventCount,
  });
}

const tamperSimSchema = z.object({
  tamperSeq: z.number().int().min(0),
});

export async function POST(request: Request) {
  if (!hasSameOrigin(request)) return jsonError("Request origin could not be verified.", 403);
  const session = await getCurrentSession();
  if (!session) return jsonError("Sign in to run tamper simulation.", 401);
  if (session.user.role !== "auditor" && session.user.role !== "admin") {
    return jsonError("Only auditors or admins can run tamper detection simulations.", 403);
  }

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return jsonError("Invalid tamper simulation payload.", 400);
  }
  const parsed = tamperSimSchema.safeParse(input);
  if (!parsed.success) return jsonError("Provide a valid tamperSeq integer.", 400);

  const blocks = await getDb().select().from(ledgerEvents).orderBy(asc(ledgerEvents.seq));
  const cloned = blocks.map((b) => ({
    ...b,
    payload: { ...b.payload },
  }));

  const target = cloned.find((b) => b.seq === parsed.data.tamperSeq);
  if (!target) return jsonError("Target sequence number not found in ledger.", 404);

  // Modify only the in-memory copy, never the persisted database
  target.payload = {
    ...target.payload,
    __tamperedInMemory: true,
    tamperedAt: new Date().toISOString(),
  };

  const result = verifyLedgerChain(cloned);
  return Response.json(result);
}
