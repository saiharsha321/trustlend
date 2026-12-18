import { desc } from "drizzle-orm";
import { users } from "@/db/schema";
import { getCurrentSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { jsonError } from "@/lib/http";

export async function GET() {
  const session = await getCurrentSession();
  if (!session) return jsonError("Sign in to view users.", 401);
  if (session.user.role !== "admin") return jsonError("Only administrators can list demo users.", 403);

  const rows = await getDb()
    .select({
      id: users.id,
      fullName: users.fullName,
      email: users.email,
      role: users.role,
      did: users.did,
      isActive: users.isActive,
      createdAt: users.createdAt,
    })
    .from(users)
    .orderBy(desc(users.createdAt));

  return Response.json({ users: rows });
}
