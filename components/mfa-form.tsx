"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ArrowRight, Check, KeyRound, RefreshCw, ShieldCheck } from "lucide-react";

type MfaFormProps = {
  purpose: "mfa_enroll" | "mfa_verify";
  email: string;
  fullName: string;
  role: string;
};

export function MfaForm({ purpose, email, fullName, role }: MfaFormProps) {
  const [secret, setSecret] = useState("");
  const [otpauthUri, setOtpauthUri] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [enrolling, setEnrolling] = useState(purpose === "mfa_enroll");
  const [error, setError] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [redirectTo, setRedirectTo] = useState(`/${role}`);

  async function startEnroll() {
    setEnrolling(true);
    setError("");
    try {
      const res = await fetch("/api/auth/mfa/enroll", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not initialize MFA enrollment.");
        return;
      }
      setSecret(data.secret);
      setOtpauthUri(data.otpauthUri);
    } catch {
      setError("Network error while initializing authenticator setup.");
    } finally {
      setEnrolling(false);
    }
  }

  useEffect(() => {
    if (purpose !== "mfa_enroll") return;
    let cancelled = false;
    fetch("/api/auth/mfa/enroll", { method: "POST" })
      .then(async (res) => {
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          setError(data.error ?? "Could not initialize MFA enrollment.");
          return;
        }
        setSecret(data.secret);
        setOtpauthUri(data.otpauthUri);
      })
      .catch(() => {
        if (!cancelled) setError("Network error while initializing authenticator setup.");
      })
      .finally(() => {
        if (!cancelled) setEnrolling(false);
      });
    return () => {
      cancelled = true;
    };
  }, [purpose]);

  async function submitCode(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/auth/mfa/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Verification failed.");
        setBusy(false);
        return;
      }
      if (Array.isArray(data.recoveryCodes) && data.recoveryCodes.length > 0) {
        setRecoveryCodes(data.recoveryCodes);
        setRedirectTo(data.redirectTo ?? `/${role}`);
        setBusy(false);
        return;
      }
      window.location.assign(data.redirectTo ?? `/${role}`);
    } catch {
      setError("Network error while verifying code.");
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-aside">
        <div className="auth-brand">
          <span>
            <ShieldCheck size={23} />
          </span>
          TrustLend
        </div>
        <div className="auth-pitch">
          <p className="eyebrow">TWO-STEP VERIFICATION</p>
          <h1>
            Protect your
            <br />
            <em>{role} portal.</em>
          </h1>
          <p>
            No portal session is issued until TOTP multi-factor authentication succeeds. Signed in as{" "}
            <strong>{fullName}</strong> ({email}).
          </p>
        </div>
        <p className="auth-footnote">TOTP secrets are encrypted at rest using AES-256-GCM.</p>
      </section>

      <section className="auth-main">
        <div className="auth-card">
          <p className="eyebrow">{purpose === "mfa_enroll" ? "MFA ENROLLMENT REQUIRED" : "MFA CHALLENGE"}</p>
          <h2>{recoveryCodes ? "Save your recovery codes" : purpose === "mfa_enroll" ? "Set up authenticator app" : "Enter 6-digit code"}</h2>

          {recoveryCodes ? (
            <div className="space-y-4 mt-4">
              <p className="text-sm text-slate-600">
                Your authenticator is now active. Store these one-time recovery codes safely—they will not be shown
                again.
              </p>
              <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs">
                {recoveryCodes.map((rc) => (
                  <div key={rc} className="rounded bg-white px-2 py-1 border border-slate-200 text-center">
                    {rc}
                  </div>
                ))}
              </div>
              <button
                type="button"
                className="auth-submit w-full"
                onClick={() => window.location.assign(redirectTo)}
              >
                Continue to {role} portal <ArrowRight size={17} />
              </button>
            </div>
          ) : (
            <div className="space-y-4 mt-4">
              {purpose === "mfa_enroll" && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <strong className="text-slate-800 flex items-center gap-1.5">
                      <KeyRound size={15} /> Authenticator setup key (SHA-1, 6 digits, 30s)
                    </strong>
                    <button
                      type="button"
                      className="text-blue-700 font-semibold flex items-center gap-1"
                      onClick={startEnroll}
                      disabled={enrolling}
                    >
                      <RefreshCw size={12} /> Regenerate
                    </button>
                  </div>
                  {enrolling ? (
                    <p className="text-slate-500">Generating encrypted TOTP secret…</p>
                  ) : (
                    <>
                      <p className="text-slate-600">
                        Add this secret key to Google Authenticator, Authy, or 1Password:
                      </p>
                      <code className="block rounded bg-white border border-slate-200 p-2 font-mono text-sm tracking-wider select-all break-all">
                        {secret}
                      </code>
                      {otpauthUri && (
                        <details className="text-[11px] text-slate-500">
                          <summary className="cursor-pointer font-semibold">Show otpauth:// URI</summary>
                          <code className="block mt-1 break-all">{otpauthUri}</code>
                        </details>
                      )}
                    </>
                  )}
                </div>
              )}

              <form onSubmit={submitCode} className="auth-form">
                <label>
                  {purpose === "mfa_enroll"
                    ? "Confirm 6-digit code from your authenticator app"
                    : "6-digit authenticator code (or recovery code)"}
                  <input
                    name="code"
                    type="text"
                    autoComplete="one-time-code"
                    placeholder={purpose === "mfa_enroll" ? "123456" : "123456 or XXXX-XXXX-XXXX-XXXX"}
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    required
                  />
                </label>

                {error && (
                  <p className="auth-error" role="alert">
                    {error}
                  </p>
                )}

                <button type="submit" className="auth-submit" disabled={busy || enrolling}>
                  <Check size={17} /> {busy ? "Verifying…" : "Verify and continue"}
                </button>
              </form>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
