import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { loanProducts } from "@/db/schema";
import { getCurrentSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { hasSameOrigin, jsonError } from "@/lib/http";

const productSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    minAmount: z.number().int().min(1000).max(10_000_000),
    maxAmount: z.number().int().min(1000).max(10_000_000),
    minTenureMonths: z.number().int().min(1).max(120),
    maxTenureMonths: z.number().int().min(1).max(120),
    annualRateBps: z.number().int().min(0).max(5000),
    active: z.boolean().optional(),
  })
  .refine((data) => data.maxAmount >= data.minAmount, {
    message: "Maximum amount must be at least minimum amount.",
  })
  .refine((data) => data.maxTenureMonths >= data.minTenureMonths, {
    message: "Maximum tenure must be at least minimum tenure.",
  });

export async function GET(request: Request) {
  const session = await getCurrentSession();
  if (!session) return jsonError("Sign in to view loan products.", 401);

  const includeInactive =
    new URL(request.url).searchParams.get("all") === "1" && session.user.role === "admin";

  const rows = includeInactive
    ? await getDb().select().from(loanProducts).orderBy(asc(loanProducts.minAmount))
    : await getDb()
        .select()
        .from(loanProducts)
        .where(eq(loanProducts.active, true))
        .orderBy(asc(loanProducts.minAmount));

  return Response.json({ products: rows });
}

export async function POST(request: Request) {
  if (!hasSameOrigin(request)) return jsonError("Request origin could not be verified.", 403);
  const session = await getCurrentSession();
  if (!session) return jsonError("Sign in to manage loan products.", 401);
  if (session.user.role !== "admin") return jsonError("Only administrators can create loan products.", 403);

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return jsonError("Invalid product payload.", 400);
  }
  const parsed = productSchema.safeParse(input);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message ?? "Invalid loan product details.", 400);
  }

  const [created] = await getDb()
    .insert(loanProducts)
    .values({
      name: parsed.data.name,
      minAmount: parsed.data.minAmount,
      maxAmount: parsed.data.maxAmount,
      minTenureMonths: parsed.data.minTenureMonths,
      maxTenureMonths: parsed.data.maxTenureMonths,
      annualRateBps: parsed.data.annualRateBps,
      active: parsed.data.active ?? true,
    })
    .returning();

  return Response.json({ product: created }, { status: 201 });
}
