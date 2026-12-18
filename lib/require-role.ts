import "server-only";
import { redirect } from "next/navigation";
import { getCurrentSession, portalPath, type UserRole } from "@/lib/auth";

export async function requireRole(role: UserRole) {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  if (session.user.role !== role) redirect(portalPath(session.user.role));
  return session.user;
}
