"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ArrowRight, BadgeCheck, Landmark, ShieldCheck, WalletCards } from "lucide-react";

type AuthMode = "login" | "signup";
type PublicRole = "borrower" | "lender";

const DEMO_ACCOUNTS = [
  { role: "Borrower", email: "borrower@demo.trustlend.local", password: "DemoBorrower#2026" },
  { role: "Lender", email: "lender@demo.trustlend.local", password: "DemoLender#2026" },
  { role: "Admin", email: "admin@demo.trustlend.local", password: "DemoAdmin#2026" },
  { role: "Auditor", email: "auditor@demo.trustlend.local", password: "DemoAuditor#2026" },
] as const;

export function AuthForm({ mode, initialRole = "borrower" }: { mode: AuthMode; initialRole?: PublicRole }) {
  const [role, setRole] = useState<PublicRole>(initialRole);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  // Synthetic KYC digital signature verification state (for borrower signup)
  const [kycStatus, setKycStatus] = useState<{
    valid: boolean;
    reason: string;
    computedHash: string;
    docType?: string;
  } | null>(null);
  const [kycBusy, setKycBusy] = useState(false);

  async function handleKycFileUpload(file: File | null) {
    if (!file) {
      setKycStatus(null);
      return;
    }
    setKycBusy(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/kyc/verify", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (res.ok && data.verification) {
        setKycStatus(data.verification);
      } else {
        setKycStatus({
          valid: false,
          reason: data.error ?? "Verification failed.",
          computedHash: "",
        });
      }
    } catch {
      setKycStatus({
        valid: false,
        reason: "Could not reach verification endpoint.",
        computedHash: "",
      });
    } finally {
      setKycBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setPending(true);
    const formData = new FormData(event.currentTarget);
    const payload: Record<string, unknown> = Object.fromEntries(formData.entries());
    if (mode === "signup") {
      payload.role = role;
      if (role === "borrower" && kycStatus?.valid && kycStatus.computedHash) {
        payload.kycVerification = {
          docType: kycStatus.docType === "SYNTHETIC_E_PAN" ? "SYNTHETIC_E_PAN" : "SYNTHETIC_E_AADHAAR",
          payloadHash: kycStatus.computedHash,
          signatureValid: true,
        };
      }
    }

    try {
      const response = await fetch(`/api/auth/${mode === "signup" ? "register" : "login"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json() as { error?: string; redirectTo?: string };
      if (!response.ok) {
        setError(result.error ?? "We couldn't complete that request. Please try again.");
        setPending(false);
        return;
      }
      window.location.assign(result.redirectTo ?? "/");
    } catch {
      setError("We couldn't connect. Check your internet connection and try again.");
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
            {mode === "signup" && <label>Full name<input name="fullName" autoComplete="name" required maxLength={120} placeholder="Your demo name" value={fullName} onChange={(e) => setFullName(e.target.value)} /></label>}
            {mode === "signup" && role === "lender" && <label>Invitation code<input name="lenderInviteCode" autoComplete="off" required maxLength={200} placeholder="Enter lender invite code (e.g. TRUSTLEND-LENDER-2026)" /></label>}
            <label>Email address<input name="email" type="email" autoComplete="email" required maxLength={320} placeholder="name@example.com" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
            <label>Password<input name="password" type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} required minLength={mode === "signup" ? 6 : 1} maxLength={128} placeholder={mode === "signup" ? "At least 6 characters" : "Enter your password"} value={password} onChange={(e) => setPassword(e.target.value)} /></label>

            {mode === "signup" && role === "borrower" && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-2">
                <strong className="block text-slate-800">Document Digital Signature Verification (optional)</strong>
                <p className="text-slate-600">
                  Upload a signed PDF (checks <code>/ByteRange</code> + <code>/Contents</code> + SHA-256) or a signed
                  synthetic KYC JSON. Do not upload real Aadhaar/PAN documents.
                </p>
                <label className="block text-[11px] text-slate-700">
                  Upload document to verify:
                  <input
                    type="file"
                    accept=".pdf,.json,application/pdf,application/json"
                    disabled={kycBusy}
                    className="mt-1 block w-full text-[11px]"
                    onChange={(e) => handleKycFileUpload(e.target.files?.[0] ?? null)}
                  />
                </label>
                <div className="flex flex-wrap gap-3 text-[11px]">
                  <a
                    href={`/api/kyc/verify?docType=SYNTHETIC_E_AADHAAR&holderName=${encodeURIComponent(fullName || "Demo Borrower")}`}
                    className="text-blue-700 font-semibold hover:underline"
                  >
                    Download sample signed e-Aadhaar JSON
                  </a>
                  <a
                    href={`/api/kyc/verify?docType=SYNTHETIC_E_PAN&holderName=${encodeURIComponent(fullName || "Demo Borrower")}`}
                    className="text-blue-700 font-semibold hover:underline"
                  >
                    Download sample signed e-PAN JSON
                  </a>
                </div>
                {kycBusy && <p className="text-slate-500">Verifying digital signature and SHA-256 hash…</p>}
                {kycStatus && (
                  <div
                    className={`rounded p-2 ${
                      kycStatus.valid ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800"
                    }`}
                  >
                    <strong>{kycStatus.valid ? "Signature Verified ✓" : "Verification Failed ✗"}</strong>
                    <p>{kycStatus.reason}</p>
                    {kycStatus.computedHash && (
                      <code className="block mt-1 break-all text-[10px]">SHA-256: {kycStatus.computedHash}</code>
                    )}
                  </div>
                )}
              </div>
            )}

            {error && <p className="auth-error" role="alert">{error}</p>}
            <button type="submit" className="auth-submit" disabled={pending}>{pending ? "Please wait…" : mode === "signup" ? "Create account" : "Sign in"} {!pending && <ArrowRight size={17} />}</button>
          </form>

          {mode === "login" && (
            <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
              <p className="font-bold text-slate-700 mb-2">
                Demo credentials <span className="font-normal text-slate-500">(requires <code>npm run db:seed:demo</code>)</span>
              </p>
              <div className="grid grid-cols-2 gap-2">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.role}
                    type="button"
                    className="rounded border border-slate-200 bg-white px-2.5 py-2 text-left hover:border-blue-400"
                    onClick={() => {
                      setEmail(acc.email);
                      setPassword(acc.password);
                      setError("");
                    }}
                  >
                    <strong className="block text-slate-800">{acc.role}</strong>
                    <span className="text-[11px] text-slate-500 truncate block">{acc.email}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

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
