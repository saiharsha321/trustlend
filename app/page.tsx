import { redirect } from "next/navigation";
import { LandingPage } from "@/components/landing-page";
import { getCurrentSession, portalPath } from "@/lib/auth";

export const instant = false;

export default async function HomePage() {
  const session = await getCurrentSession();
  if (session) redirect(portalPath(session.user.role));
  return <LandingPage />;
}
