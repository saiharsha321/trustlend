import { z } from "zod";
import { getCurrentSession } from "@/lib/auth";
import { executeContractDisburse } from "@/lib/contract/execute";
import { ContractRevertError } from "@/lib/contract/loanContract";
import { hasSameOrigin, jsonError } from "@/lib/http";

export async function POST(request: Request, context: RouteContext<"/api/loans/[id]/disburse">) {
  if (!hasSameOrigin(request)) return jsonError("Request origin could not be verified.", 403);
  const session = await getCurrentSession();
  if (!session) return jsonError("Sign in to disburse a loan.", 401);

  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) return jsonError("Invalid loan ID.", 400);

  try {
    const loan = await executeContractDisburse(id, { id: session.user.id, role: session.user.role });
    return Response.json({ loan });
  } catch (err) {
    if (err instanceof ContractRevertError) {
      const status = err.code === "ERR_LOAN_NOT_FOUND" ? 404 : err.code === "ERR_NOT_LENDER" ? 403 : 409;
      return Response.json({ error: err.message, code: err.code }, { status });
    }
    return jsonError("Disbursement could not be completed.", 500);
  }
}
