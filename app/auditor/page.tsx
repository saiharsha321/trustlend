import { PortalDashboard } from "@/components/portal-dashboard";
import { requireRole } from "@/lib/require-role";

export const instant = false;

export default async function AuditorPortal() {
  const user = await requireRole("auditor");
  return <PortalDashboard role="auditor" fullName={user.fullName} />;
}
