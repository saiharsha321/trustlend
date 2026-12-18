import { PortalDashboard } from "@/components/portal-dashboard";
import { requireRole } from "@/lib/require-role";

export const instant = false;

export default async function BorrowerPortal() {
  const user = await requireRole("borrower");
  return <PortalDashboard role="borrower" fullName={user.fullName} />;
}
