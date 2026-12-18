"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowRight, BadgeCheck, Landmark, ShieldCheck, WalletCards } from "lucide-react";

type AuthMode = "login" | "signup";
type PublicRole = "borrower" | "lender";

const DEMO_ACCOUNTS = [
  { role: "Borrower", email: "borrower@demo.trustlend.local", password: "DemoBorrower#2026" },
  { role: "Lender", email: "lender@demo.trustlend.local", password: "DemoLender#2026" },
] as const;

export function AuthForm({ mode, initialRole = "borrower" }: { mode: AuthMode; initialRole?: PublicRole }) {
  const [role, setRole] = useState<PublicRole>(initialRole);
  const [fullName, setFullName] = useState("");
  const [dob, setDob] = useState("");
  const [lenderInviteCode, setLenderInviteCode] = useState("");
  const [email, setEmail] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpBusy, setOtpBusy] = useState(false);
  const [emailVerificationToken, setEmailVerificationToken] = useState("");
  const [emailVerifyNote, setEmailVerifyNote] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const err = params.get("error");
    if (err) {
      queueMicrotask(() => setError(err));
    }
  }, []);

  const [kycStatus, setKycStatus] = useState<{
    valid: boolean;
    reason: string;
    fileSha256?: string;
    signatureCount?: number;
    revocationStatus?: "checked" | "not_checked";
    attestation?: string;
  } | null>(null);
  const [kycBusy, setKycBusy] = useState(false);

  async function handleKycFileUpload(file: File | null) {
    setKycStatus(null);
    if (!file) {
      return;
    }
    if (!fullName.trim()) {
      setKycStatus({ valid: false, reason: "Enter the account name before verifying the PDF." });
      return;
    }
    setKycBusy(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("fullName", fullName.trim());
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
        });
      }
    } catch {
      setKycStatus({
        valid: false,
        reason: "Could not reach verification endpoint.",
      });
    } finally {
      setKycBusy(false);
    }
  }

  async function sendSignupOtp() {
    setError("");
    setEmailVerifyNote("");
    if (!email.trim()) {
      setError("Enter your email address first.");
      return;
    }
    setOtpBusy(true);
    try {
      const res = await fetch("/api/auth/email-otp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), purpose: "signup" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not send verification email.");
        return;
      }
      setOtpSent(true);
      setEmailVerifyNote("6-digit verification code sent to your email.");
    } catch {
      setError("Could not reach email verification service.");
    } finally {
      setOtpBusy(false);
    }
  }

  async function verifySignupOtp() {
    setError("");
    setEmailVerifyNote("");
    setOtpBusy(true);
    try {
      const res = await fetch("/api/auth/email-otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), code: otpCode.trim(), purpose: "signup" }),
      });
      const data = await res.json();
      if (!res.ok || !data.verificationToken) {
        setError(data.error ?? "Email verification failed.");
        return;
      }
      setEmailVerificationToken(data.verificationToken);
      setEmailVerifyNote("Email verified ✓");
    } catch {
      setError("Could not verify email code.");
    } finally {
      setOtpBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (mode === "signup" && !emailVerificationToken) {
      setError("Please verify your email address via OTP before creating your account.");
      return;
    }
    setPending(true);
    const formData = new FormData(event.currentTarget);
    const payload: Record<string, unknown> = Object.fromEntries(formData.entries());
    if (mode === "signup") {
      payload.role = role;
      payload.dob = dob;
      payload.emailVerificationToken = emailVerificationToken;
      if (role === "borrower" && kycStatus?.valid && kycStatus.attestation) {
        payload.kycPdfAttestation = kycStatus.attestation;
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
            {mode === "signup" && <label>Full name<input name="fullName" autoComplete="name" required maxLength={120} placeholder="Your demo name" value={fullName} disabled={kycBusy} onChange={(e) => { setFullName(e.target.value); setKycStatus(null); }} /></label>}
            {mode === "signup" && (
              <label>
                Date of birth
                <input
                  name="dob"
                  type="date"
                  required
                  value={dob}
                  onChange={(e) => setDob(e.target.value)}
                />
              </label>
            )}
            {mode === "signup" && role === "lender" && <label>Invitation code<input name="lenderInviteCode" autoComplete="off" required maxLength={200} placeholder="Enter lender invite code (e.g. TRUSTLEND-LENDER-2026)" value={lenderInviteCode} onChange={(e) => setLenderInviteCode(e.target.value)} /></label>}
            <label>
              Email address
              <input
                name="email"
                type="email"
                autoComplete="email"
                required
                maxLength={320}
                placeholder="name@example.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (mode === "signup") {
                    setEmailVerificationToken("");
                    setOtpSent(false);
                    setEmailVerifyNote("");
                  }
                }}
              />
            </label>
            {mode === "signup" && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-slate-800">Email OTP verification (SMTP)</strong>
                  <button
                    type="button"
                    disabled={otpBusy || Boolean(emailVerificationToken)}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1.5 font-semibold text-blue-700 hover:border-blue-400 disabled:opacity-50"
                    onClick={sendSignupOtp}
                  >
                    {emailVerificationToken ? "Verified ✓" : otpSent ? "Resend OTP" : "Send OTP"}
                  </button>
                </div>
                {otpSent && !emailVerificationToken && (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="Enter 6-digit OTP"
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value)}
                      className="flex-1 h-9 rounded border border-slate-300 bg-white px-2 text-xs"
                    />
                    <button
                      type="button"
                      disabled={otpBusy || otpCode.trim().length !== 6}
                      className="rounded bg-blue-700 px-3 py-1.5 font-semibold text-white disabled:opacity-50"
                      onClick={verifySignupOtp}
                    >
                      Verify
                    </button>
                  </div>
                )}
                {emailVerifyNote && (
                  <p className={emailVerificationToken ? "text-emerald-700 font-semibold" : "text-slate-600"}>
                    {emailVerifyNote}
                  </p>
                )}
              </div>
            )}
            <label>Password<input name="password" type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} required minLength={mode === "signup" ? 6 : 1} maxLength={128} placeholder={mode === "signup" ? "At least 6 characters" : "Enter your password"} value={password} onChange={(e) => setPassword(e.target.value)} /></label>

            {mode === "signup" && role === "borrower" && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-2">
                <strong className="block text-slate-800">Signed PDF identity proof (optional)</strong>
                <p className="text-slate-600">
                  Upload a synthetic TrustLend proof PDF signed by a certificate trusted by this deployment. The PDF
                  must contain “TRUSTLEND SYNTHETIC IDENTITY PROOF” and one “Holder Name:” line matching your name.
                  No real identity documents are accepted.
                </p>
                <label className="block text-[11px] text-slate-700">
                  Upload signed PDF:
                  <input
                    type="file"
                    accept=".pdf,application/pdf"
                    disabled={kycBusy}
                    className="mt-1 block w-full text-[11px]"
                    onChange={(e) => handleKycFileUpload(e.target.files?.[0] ?? null)}
                  />
                </label>
                {kycBusy && <p className="text-slate-500">Checking signature, document integrity, trust chain, and name…</p>}
                {kycStatus && (
                  <div
                    className={`rounded p-2 ${
                      kycStatus.valid ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800"
                    }`}
                  >
                    <strong>{kycStatus.valid ? "PDF signature verified ✓" : "Verification failed ✗"}</strong>
                    <p>{kycStatus.reason}</p>
                    {kycStatus.signatureCount !== undefined && (
                      <p className="mt-1">Signatures checked: {kycStatus.signatureCount}</p>
                    )}
                    {kycStatus.fileSha256 && (
                      <code className="block mt-1 break-all text-[10px]">PDF SHA-256: {kycStatus.fileSha256}</code>
                    )}
                  </div>
                )}
              </div>
            )}

            {error && <p className="auth-error" role="alert">{error}</p>}
            <button type="submit" className="auth-submit" disabled={pending}>{pending ? "Please wait…" : mode === "signup" ? "Create account" : "Sign in"} {!pending && <ArrowRight size={17} />}</button>
          </form>

          <div className="mt-4">
            <a
              href={
                mode === "signup"
                  ? `/api/auth/google/start?intent=signup&role=${encodeURIComponent(role)}${
                      role === "lender" ? `&lenderInviteCode=${encodeURIComponent(lenderInviteCode)}` : ""
                    }`
                  : "/api/auth/google/start?intent=login"
              }
              className="secondary-button w-full"
              style={{ textDecoration: "none", fontSize: 13 }}
            >
              {mode === "signup" ? "Sign up with Google (then TOTP MFA)" : "Continue with Google (then TOTP MFA)"}
            </a>
          </div>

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
