"use client";

import { useEffect, useState } from "react";
import { BadgeCheck, Check, Link2, ShieldCheck, Unlink } from "lucide-react";

type LinkedAccount = {
  provider: string;
  providerEmail: string;
};

export function IdentityCard() {
  const [identity, setIdentity] = useState<{ did: string; credential: string } | null>(null);
  const [identityStatus, setIdentityStatus] = useState("");
  const [linkedAccounts, setLinkedAccounts] = useState<LinkedAccount[]>([]);
  const [linkStatus, setLinkStatus] = useState("");

  useEffect(() => {
    fetch("/api/identity/me")
      .then(async (response) => {
        if (!response.ok) throw new Error("Identity could not be loaded.");
        const result = await response.json();
        if (typeof result.did !== "string" || typeof result.credential !== "string") {
          throw new Error("Identity response was invalid.");
        }
        setIdentity({ did: result.did, credential: result.credential });
      })
      .catch(() => setIdentityStatus("Your digital identity could not be loaded."));

    fetch("/api/auth/linked-accounts")
      .then(async (res) => {
        if (!res.ok) return;
        const data = await res.json();
        setLinkedAccounts(data.accounts ?? []);
      })
      .catch(() => {});

    const params = new URLSearchParams(window.location.search);
    const linked = params.get("linked");
    const err = params.get("error");
    if (linked === "google" || err) {
      queueMicrotask(() => {
        if (linked === "google") setLinkStatus("Google account linked.");
        else if (err) setLinkStatus(err);
      });
    }
  }, []);

  async function verifyIdentity() {
    if (!identity) return;
    setIdentityStatus("Checking signature…");
    try {
      const response = await fetch("/api/identity/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ credential: identity.credential }),
      });
      const result = await response.json();
      setIdentityStatus(response.ok && result.valid ? "Signature verified" : "Signature could not be verified");
    } catch {
      setIdentityStatus("Identity verification is temporarily unavailable.");
    }
  }

  async function unlinkGoogle() {
    setLinkStatus("");
    const res = await fetch("/api/auth/linked-accounts?provider=google", { method: "DELETE" });
    if (res.ok) {
      setLinkedAccounts((prev) => prev.filter((a) => a.provider !== "google"));
      setLinkStatus("Google account unlinked.");
    }
  }

  const googleAccount = linkedAccounts.find((a) => a.provider === "google");

  return (
    <section className="card identity-card">
      <div className="card-heading">
        <div>
          <p className="eyebrow">DEMO DIGITAL IDENTITY</p>
          <h3>Your signed ID</h3>
        </div>
        <BadgeCheck className="verified-icon" />
      </div>
      <div className="did-row">
        <span>DID</span>
        <code>{identity?.did ?? "Loading your digital ID…"}</code>
      </div>
      <div
        className={`signature-valid${
          identityStatus.includes("could not") || identityStatus.includes("unavailable") ? " invalid" : ""
        }`}
      >
        <Check size={15} />{" "}
        {identityStatus ||
          (identity ? `Signed proof: ${identity.credential.split(".")[2]?.slice(0, 14)}…` : "Identity proof loading")}
      </div>
      <button
        type="button"
        className="secondary-button verify-identity"
        style={{ marginTop: 14, width: "100%" }}
        onClick={verifyIdentity}
        disabled={!identity}
      >
        Verify signature
      </button>

      <div className="mt-5 border-t border-slate-200 pt-4 text-xs space-y-2">
        <div className="flex items-center justify-between text-emerald-700 font-bold">
          <span className="flex items-center gap-1.5">
            <ShieldCheck size={14} /> TOTP MFA Active
          </span>
          <span>Verified</span>
        </div>

        {googleAccount ? (
          <div className="flex items-center justify-between gap-2 rounded bg-slate-50 p-2">
            <span className="truncate text-slate-700">Google: {googleAccount.providerEmail}</span>
            <button type="button" onClick={unlinkGoogle} className="text-rose-700 font-bold flex items-center gap-1">
              <Unlink size={12} /> Unlink
            </button>
          </div>
        ) : (
          <a
            href="/api/auth/google/start?intent=link"
            className="secondary-button w-full"
            style={{ minHeight: 36, fontSize: 12, textDecoration: "none" }}
          >
            <Link2 size={14} /> Link Google account
          </a>
        )}
        {linkStatus && <p className="text-[11px] text-slate-600">{linkStatus}</p>}
      </div>
    </section>
  );
}
