import { PortalDashboard } from "@/components/portal-dashboard";
import { requireRole } from "@/lib/require-role";

export const instant = false;

export default async function LenderPortal() {
  const user = await requireRole("lender");
  return <PortalDashboard role="lender" fullName={user.fullName} />;
}
