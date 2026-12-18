import { PortalDashboard } from "@/components/portal-dashboard";
import { requireRole } from "@/lib/require-role";

export const instant = false;

export default async function AdminPortal() {
  const user = await requireRole("admin");
  return <PortalDashboard role="admin" fullName={user.fullName} />;
}
