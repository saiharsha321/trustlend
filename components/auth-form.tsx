"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ArrowRight, BadgeCheck, Landmark, ShieldCheck, WalletCards } from "lucide-react";

type AuthMode = "login" | "signup";
type PublicRole = "borrower" | "lender";

export function AuthForm({ mode, initialRole = "borrower" }: { mode: AuthMode; initialRole?: PublicRole }) {
  const router = useRouter();
  const [role, setRole] = useState<PublicRole>(initialRole);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setPending(true);
    const formData = new FormData(event.currentTarget);
    const payload = Object.fromEntries(formData.entries());
    if (mode === "signup") payload.role = role;

    try {
      const response = await fetch(`/api/auth/${mode === "signup" ? "register" : "login"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json() as { error?: string; redirectTo?: string };
      if (!response.ok) {
        setError(result.error ?? "We couldn't complete that request. Please try again.");
        return;
      }
      router.replace(result.redirectTo ?? "/");
      router.refresh();
    } catch {
      setError("We couldn't connect. Check your internet connection and try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-aside">
        <Link className="auth-brand" href="/"><span><ShieldCheck size={23} /></span> TrustLend</Link>
        <div className="auth-pitch">
          <p className="eyebrow">FINCHAIN FORGE 2K26</p>
          <h1>Credit built on<br /><em>trust, not guesswork.</em></h1>
          <p>Clear, explainable lending for people and small businesses building their future.</p>
          <div className="pitch-points">
            <div><BadgeCheck /><span><strong>Digital identity</strong><small>Signed demo credentials</small></span></div>
            <div><WalletCards /><span><strong>Explainable risk</strong><small>Understand what shapes your result</small></span></div>
            <div><Landmark /><span><strong>Auditable records</strong><small>Every loan step leaves a trace</small></span></div>
          </div>
        </div>
        <p className="auth-footnote">Demo only. Never enter real identity, banking or payment information.</p>
      </section>

      <section className="auth-main">
        <div className="auth-card">
          <div className="auth-mobile-brand"><span><ShieldCheck size={21} /></span> TrustLend</div>
          <p className="eyebrow">{mode === "signup" ? "GET STARTED" : "WELCOME BACK"}</p>
          <h2>{mode === "signup" ? "Create your account" : "Sign in to TrustLend"}</h2>
          <p className="auth-subtitle">{mode === "signup" ? "Set up your demo identity to continue." : "Use your registered email and password."}</p>

          {mode === "signup" && (
            <div className="role-picker" aria-label="Choose account type">
              <button type="button" className={role === "borrower" ? "role-option selected" : "role-option"} onClick={() => setRole("borrower")}>
                <WalletCards size={20} /><span><strong>Borrower</strong><small>Request a loan</small></span>
              </button>
              <button type="button" className={role === "lender" ? "role-option selected" : "role-option"} onClick={() => setRole("lender")}>
                <Landmark size={20} /><span><strong>Lender</strong><small>Review applications</small></span>
              </button>
            </div>
          )}

          <form onSubmit={submit} className="auth-form">
            {mode === "signup" && <label>Full name<input name="fullName" autoComplete="name" required maxLength={120} placeholder="Your demo name" /></label>}
            {mode === "signup" && role === "lender" && <label>Invitation code<input name="lenderInviteCode" autoComplete="off" required maxLength={200} placeholder="Enter your lender invitation code" /></label>}
            <label>Email address<input name="email" type="email" autoComplete="email" required maxLength={320} placeholder="name@example.com" /></label>
            <label>Password<input name="password" type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} required minLength={mode === "signup" ? 12 : 1} maxLength={128} placeholder={mode === "signup" ? "At least 12 characters" : "Enter your password"} /></label>
            {error && <p className="auth-error" role="alert">{error}</p>}
            <button type="submit" className="auth-submit" disabled={pending}>{pending ? "Please wait…" : mode === "signup" ? "Create account" : "Sign in"} {!pending && <ArrowRight size={17} />}</button>
          </form>

          <p className="auth-switch">
            {mode === "signup" ? "Already have an account?" : "New to TrustLend?"}{" "}
            <Link href={mode === "signup" ? "/login" : "/signup"}>{mode === "signup" ? "Sign in" : "Create account"}</Link>
          </p>
          <p className="auth-privacy">Your account is protected with encrypted password storage and a private, server-managed session.</p>
        </div>
      </section>
    </main>
  );
}
