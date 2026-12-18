import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth-form";
import { getCurrentSession, portalPath } from "@/lib/auth";

export const instant = false;

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string | string[] }>;
}) {
  const session = await getCurrentSession();
  if (session) redirect(portalPath(session.user.role));
  const { role } = await searchParams;
  const initialRole = role === "lender" ? "lender" : "borrower";
  return <AuthForm key={initialRole} mode="signup" initialRole={initialRole} />;
}
