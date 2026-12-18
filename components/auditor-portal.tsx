"use client";

import { useState } from "react";
import { Check, ShieldCheck, X } from "lucide-react";
import { formatDemoInr, statusBadgeClass, type LedgerEventDto, type LoanDto } from "@/components/portal-types";

type AuditorPortalProps = {
  loans: LoanDto[];
  events: LedgerEventDto[];
};

type VerifyResult = {
  valid: boolean;
  checkedCount: number;
  firstBrokenSeq: number | null;
  reason: string | null;
  expectedHash?: string;
  computedHash?: string;
};

export function AuditorPortal({ loans, events }: AuditorPortalProps) {
  const [selectedLoanId, setSelectedLoanId] = useState<string>("ALL");
  const [verifyResult, setVerifyResult] = useState<VerifyResult | null>(null);
  const [tamperSeq, setTamperSeq] = useState<number | null>(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");

  const visibleEvents =
    selectedLoanId === "ALL" ? events : events.filter((e) => e.loanId === selectedLoanId);

  async function verifyChain() {
    setChecking(true);
    setTamperSeq(null);
    setError("");
    setVerifyResult(null);
    try {
      const qs = selectedLoanId !== "ALL" ? `?loanId=${encodeURIComponent(selectedLoanId)}` : "";
      const res = await fetch(`/api/ledger/verify${qs}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not verify the ledger.");
      } else {
        setVerifyResult(data);
      }
    } catch {
      setError("Ledger verification failed because the request could not be completed.");
    } finally {
      setChecking(false);
    }
  }

  async function simulateTampering() {
    const target = visibleEvents[Math.min(1, visibleEvents.length - 1)];
    if (!target) return;
    setChecking(true);
    setError("");
    setVerifyResult(null);
    try {
      const res = await fetch("/api/ledger/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tamperSeq: target.seq,
          loanId: selectedLoanId !== "ALL" ? selectedLoanId : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not simulate ledger tampering.");
      } else {
        setTamperSeq(target.seq);
        setVerifyResult(data);
      }
    } catch {
      setError("Tamper simulation failed because the request could not be completed.");
    } finally {
      setChecking(false);
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">AUDITOR CONSOLE · READ-ONLY</p>
          <h2>Ledger verification &amp; loan history</h2>
        </div>
        <span className="status-pill success">
          <ShieldCheck size={14} /> Read-only
        </span>
      </div>

      {error && (
        <p className="auth-error mb-4" role="alert" aria-live="assertive">
          {error}
        </p>
      )}

      <section
        className={
          verifyResult
            ? verifyResult.valid
              ? "verify-banner passed"
              : "verify-banner failed"
            : "verify-banner"
        }
      >
        <span className="verify-icon">
          {verifyResult ? verifyResult.valid ? <Check size={26} /> : <X size={26} /> : <ShieldCheck size={26} />}
        </span>
        <div>
          <p className="eyebrow">HASH-LINKED LEDGER</p>
          <h3>
            {verifyResult
              ? verifyResult.valid
                ? `Verified ${verifyResult.checkedCount} ledger blocks`
                : `Tampering detected at seq #${verifyResult.firstBrokenSeq}`
              : "Ready to verify chain integrity"}
          </h3>
          <span>
            {verifyResult
              ? verifyResult.valid
                ? "Every SHA-256 payload hash and prev_hash link matches."
                : `${verifyResult.reason ?? "Hash mismatch"}${
                    verifyResult.expectedHash
                      ? ` · stored=${verifyResult.expectedHash.slice(0, 14)}… vs computed=${verifyResult.computedHash?.slice(0, 14)}…`
                      : ""
                  }`
              : "Recompute every SHA-256 block hash and previous-hash link from genesis."}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="primary-button" disabled={checking} onClick={verifyChain}>
            {checking ? "Verifying…" : "Verify chain"}
          </button>
          <button
            type="button"
            className="reject-button"
            style={{ padding: "0 14px" }}
            disabled={checking || visibleEvents.length === 0}
            onClick={simulateTampering}
          >
            Simulate tampering (in-memory)
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <p className="eyebrow">LOAN HISTORY</p>
              <h3>All loans ({loans.length})</h3>
            </div>
            <button
              type="button"
              className="text-button text-xs"
              onClick={() => setSelectedLoanId("ALL")}
            >
              Show all events
            </button>
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            {loans.map((loan) => (
              <button
                type="button"
                key={loan.id}
                onClick={() => setSelectedLoanId(loan.id)}
                className={`w-full text-left py-3 px-2 flex items-center justify-between rounded ${
                  selectedLoanId === loan.id ? "bg-blue-50" : ""
                }`}
              >
                <div>
                  <strong className="text-sm block">{loan.borrowerName}</strong>
                  <span className="text-slate-500">
                    {formatDemoInr(loan.amount)} · Score {loan.riskScore ?? "—"}
                  </span>
                </div>
                <span className={`status-pill ${statusBadgeClass(loan.status)}`}>{loan.status}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="card timeline-card">
          <div className="card-heading">
            <div>
              <p className="eyebrow">APPEND-ONLY TIMELINE</p>
              <h3>{selectedLoanId === "ALL" ? "Global ledger" : "Selected loan events"}</h3>
            </div>
            <span className="text-xs text-slate-500">{visibleEvents.length} events</span>
          </div>
          <div className="timeline">
            {visibleEvents.length === 0 ? (
              <p className="text-sm text-slate-500 py-4">No ledger events recorded yet.</p>
            ) : (
              visibleEvents.map((evt) => {
                const isBroken =
                  (tamperSeq !== null && evt.seq === tamperSeq) ||
                  (verifyResult && !verifyResult.valid && verifyResult.firstBrokenSeq === evt.seq);
                return (
                  <div key={evt.id} className={isBroken ? "timeline-row broken" : "timeline-row"}>
                    <span className="timeline-dot">{isBroken ? <X size={13} /> : <Check size={13} />}</span>
                    <div>
                      <strong>
                        #{evt.seq} {evt.eventType}
                      </strong>
                      <span>
                        {evt.actorRole ?? "system"} · {new Date(evt.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <code>{isBroken ? "hash mismatch" : `${evt.hash.slice(0, 12)}…`}</code>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>
    </>
  );
}
