import { z } from "zod";
import { getCurrentSession } from "@/lib/auth";
import { executeContractDecision } from "@/lib/contract/execute";
import { ContractRevertError } from "@/lib/contract/loanContract";
import { hasSameOrigin, jsonError } from "@/lib/http";

const decisionSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"]),
  reason: z.string().trim().min(3, "A decision reason (at least 3 characters) is required.").max(500),
});

export async function POST(request: Request, context: RouteContext<"/api/loans/[id]/decision">) {
  if (!hasSameOrigin(request)) return jsonError("Request origin could not be verified.", 403);
  const session = await getCurrentSession();
  if (!session) return jsonError("Sign in to record a lending decision.", 401);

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

  try {
    const loan = await executeContractDecision(
      id,
      { id: session.user.id, role: session.user.role },
      parsed.data.decision,
      parsed.data.reason,
    );
    return Response.json({ loan });
  } catch (err) {
    if (err instanceof ContractRevertError) {
      const status = err.code === "ERR_LOAN_NOT_FOUND" ? 404 : err.code === "ERR_NOT_LENDER" ? 403 : 409;
      return Response.json({ error: err.message, code: err.code }, { status });
    }
    return jsonError("Decision could not be recorded.", 500);
  }
}
