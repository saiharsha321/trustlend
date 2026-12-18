import { eq } from "drizzle-orm";
import { z } from "zod";
import { users } from "@/db/schema";
import { getCurrentSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { hasSameOrigin, jsonError } from "@/lib/http";

const patchSchema = z.object({
  isActive: z.boolean(),
});

export async function PATCH(request: Request, context: RouteContext<"/api/admin/users/[id]">) {
  if (!hasSameOrigin(request)) return jsonError("Request origin could not be verified.", 403);
  const session = await getCurrentSession();
  if (!session) return jsonError("Sign in to manage users.", 401);
  if (session.user.role !== "admin") return jsonError("Only administrators can update user status.", 403);

  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) return jsonError("Invalid user ID.", 400);
  if (id === session.user.id) return jsonError("You cannot deactivate your own administrator account.", 400);

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return jsonError("Invalid request body.", 400);
  }
  const parsed = patchSchema.safeParse(input);
  if (!parsed.success) return jsonError("Provide isActive boolean.", 400);

  const [updated] = await getDb()
    .update(users)
    .set({ isActive: parsed.data.isActive })
    .where(eq(users.id, id))
    .returning({
      id: users.id,
      fullName: users.fullName,
      email: users.email,
      role: users.role,
      isActive: users.isActive,
    });

  if (!updated) return jsonError("User not found.", 404);
  return Response.json({ user: updated });
}
