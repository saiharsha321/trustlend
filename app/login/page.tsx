import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth-form";
import { getCurrentSession, portalPath } from "@/lib/auth";

export const instant = false;

export default async function LoginPage() {
  const session = await getCurrentSession();
  if (session) redirect(portalPath(session.user.role));
  return <AuthForm mode="login" />;
}
