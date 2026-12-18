import { z } from "zod";
import { getCurrentSession } from "@/lib/auth";
import { executeContractRepay } from "@/lib/contract/execute";
import { ContractRevertError } from "@/lib/contract/loanContract";
import { hasSameOrigin, jsonError } from "@/lib/http";

const repaySchema = z.object({
  amount: z.number(),
});

export async function POST(request: Request, context: RouteContext<"/api/loans/[id]/repay">) {
  if (!hasSameOrigin(request)) return jsonError("Request origin could not be verified.", 403);
  const session = await getCurrentSession();
  if (!session) return jsonError("Sign in to make a repayment.", 401);

  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) return jsonError("Invalid loan ID.", 400);

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return jsonError("Invalid repayment payload.", 400);
  }
  const parsed = repaySchema.safeParse(input);
  if (!parsed.success) return jsonError("Provide a numeric repayment amount.", 400);

  try {
    const loan = await executeContractRepay(
      id,
      { id: session.user.id, role: session.user.role },
      parsed.data.amount,
    );
    return Response.json({ loan });
  } catch (err) {
    if (err instanceof ContractRevertError) {
      const status = err.code === "ERR_LOAN_NOT_FOUND" ? 404 : err.code === "ERR_NOT_BORROWER" ? 403 : 409;
      return Response.json({ error: err.message, code: err.code }, { status });
    }
    return jsonError("Repayment could not be processed.", 500);
  }
}
