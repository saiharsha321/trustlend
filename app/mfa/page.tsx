import { redirect } from "next/navigation";
import { MfaForm } from "@/components/mfa-form";
import { getCurrentSession, portalPath } from "@/lib/auth";
import { getCurrentAuthChallenge } from "@/lib/auth/challenge";

export const instant = false;

export default async function MfaPage() {
  const session = await getCurrentSession();
  if (session) redirect(portalPath(session.user.role));

  const challenge = await getCurrentAuthChallenge();
  if (!challenge) redirect("/login");

  return (
    <MfaForm
      purpose={challenge.purpose}
      email={challenge.email}
      fullName={challenge.fullName}
      role={challenge.role}
    />
  );
}
