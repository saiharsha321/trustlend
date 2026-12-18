import { eq } from "drizzle-orm";
import { z } from "zod";
import { loanProducts, loans } from "@/db/schema";
import { getCurrentSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { hasSameOrigin, jsonError } from "@/lib/http";

const updateSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  minAmount: z.number().int().min(1000).max(10_000_000).optional(),
  maxAmount: z.number().int().min(1000).max(10_000_000).optional(),
  minTenureMonths: z.number().int().min(1).max(120).optional(),
  maxTenureMonths: z.number().int().min(1).max(120).optional(),
  annualRateBps: z.number().int().min(0).max(5000).optional(),
  active: z.boolean().optional(),
});

export async function PATCH(request: Request, context: RouteContext<"/api/loan-products/[id]">) {
  if (!hasSameOrigin(request)) return jsonError("Request origin could not be verified.", 403);
  const session = await getCurrentSession();
  if (!session) return jsonError("Sign in to manage loan products.", 401);
  if (session.user.role !== "admin") return jsonError("Only administrators can update loan products.", 403);

  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) return jsonError("Invalid product ID.", 400);

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return jsonError("Invalid update payload.", 400);
  }
  const parsed = updateSchema.safeParse(input);
  if (!parsed.success) return jsonError("Invalid loan product update.", 400);

  const [existing] = await getDb().select().from(loanProducts).where(eq(loanProducts.id, id)).limit(1);
  if (!existing) return jsonError("Loan product not found.", 404);

  const nextMinAmount = parsed.data.minAmount ?? existing.minAmount;
  const nextMaxAmount = parsed.data.maxAmount ?? existing.maxAmount;
  const nextMinTenure = parsed.data.minTenureMonths ?? existing.minTenureMonths;
  const nextMaxTenure = parsed.data.maxTenureMonths ?? existing.maxTenureMonths;

  if (nextMaxAmount < nextMinAmount) return jsonError("Maximum amount must be at least minimum amount.", 400);
  if (nextMaxTenure < nextMinTenure) return jsonError("Maximum tenure must be at least minimum tenure.", 400);

  const [updated] = await getDb()
    .update(loanProducts)
    .set({
      name: parsed.data.name ?? existing.name,
      minAmount: nextMinAmount,
      maxAmount: nextMaxAmount,
      minTenureMonths: nextMinTenure,
      maxTenureMonths: nextMaxTenure,
      annualRateBps: parsed.data.annualRateBps ?? existing.annualRateBps,
      active: parsed.data.active ?? existing.active,
    })
    .where(eq(loanProducts.id, id))
    .returning();

  return Response.json({ product: updated });
}

export async function DELETE(request: Request, context: RouteContext<"/api/loan-products/[id]">) {
  if (!hasSameOrigin(request)) return jsonError("Request origin could not be verified.", 403);
  const session = await getCurrentSession();
  if (!session) return jsonError("Sign in to manage loan products.", 401);
  if (session.user.role !== "admin") return jsonError("Only administrators can delete loan products.", 403);

  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) return jsonError("Invalid product ID.", 400);

  const [inUse] = await getDb().select({ id: loans.id }).from(loans).where(eq(loans.productId, id)).limit(1);
  if (inUse) {
    return jsonError("Cannot delete a loan product that has existing loans. Deactivate it instead.", 409);
  }

  const deleted = await getDb().delete(loanProducts).where(eq(loanProducts.id, id)).returning({ id: loanProducts.id });
  if (!deleted.length) return jsonError("Loan product not found.", 404);
  return Response.json({ deletedId: id });
}
