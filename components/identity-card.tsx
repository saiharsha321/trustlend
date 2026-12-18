"use client";

import { useEffect, useState } from "react";
import { BadgeCheck, Check } from "lucide-react";

export function IdentityCard() {
  const [identity, setIdentity] = useState<{ did: string; credential: string } | null>(null);
  const [identityStatus, setIdentityStatus] = useState("");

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
    </section>
  );
}
