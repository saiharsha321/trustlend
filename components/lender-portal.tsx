"use client";

import { useState } from "react";
import { AlertTriangle, Check, Clock3, FileText, ShieldAlert, X } from "lucide-react";
import { formatDemoInr, statusBadgeClass, type LoanDto } from "@/components/portal-types";

type LenderPortalProps = {
  loans: LoanDto[];
  onRefresh: () => Promise<void>;
};

export function LenderPortal({ loans, onRefresh }: LenderPortalProps) {
  const [filter, setFilter] = useState<"ALL" | "PENDING" | "APPROVED" | "ACTIVE" | "REJECTED">("ALL");
  const [selectedId, setSelectedId] = useState<string>(loans[0]?.id ?? "");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const filteredLoans = loans.filter((loan) => {
    if (filter === "ALL") return true;
    if (filter === "PENDING") return loan.status === "APPLIED" || loan.status === "RISK_SCORED";
    if (filter === "APPROVED") return loan.status === "APPROVED";
    if (filter === "ACTIVE") return loan.status === "DISBURSED" || loan.status === "REPAYING" || loan.status === "CLOSED";
    return loan.status === "REJECTED";
  });

  const selected = filteredLoans.find((l) => l.id === selectedId) ?? filteredLoans[0] ?? null;

  async function submitDecision(decision: "APPROVED" | "REJECTED") {
    if (!selected) return;
    setError("");
    setMessage("");
    setBusy(true);
    try {
      const res = await fetch(`/api/loans/${selected.id}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, reason }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Decision failed.");
        return;
      }
      setReason("");
      setMessage(`Loan ${decision.toLowerCase()} with recorded reason.`);
      await onRefresh();
    } catch {
      setError("Network error while recording decision.");
    } finally {
      setBusy(false);
    }
  }

  async function disburseLoan() {
    if (!selected) return;
    setError("");
    setMessage("");
    setBusy(true);
    try {
      const res = await fetch(`/api/loans/${selected.id}/disburse`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Disbursement failed.");
        await onRefresh();
        return;
      }
      setMessage("Simulated disbursement executed via smart-contract engine.");
      await onRefresh();
    } catch {
      setError("Network error while disbursing loan.");
    } finally {
      setBusy(false);
    }
  }

  async function testFailedDisbursement() {
    if (!selected) return;
    setError("");
    setMessage("");
    setBusy(true);
    try {
      const res = await fetch(`/api/loans/${selected.id}/disburse`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(`Contract guard rejected action: ${data.code ?? ""} — ${data.error}`);
        await onRefresh();
        return;
      }
      setMessage("Disbursement succeeded (loan was in APPROVED state).");
      await onRefresh();
    } catch {
      setError("Network error while testing contract guard.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">LENDER PORTAL · SIMULATED DEMO INR</p>
          <h2>Application queue ({filteredLoans.length})</h2>
        </div>
        <div className="filter-pills">
          {(["ALL", "PENDING", "APPROVED", "ACTIVE", "REJECTED"] as const).map((tab) => (
            <button
              type="button"
              key={tab}
              className={filter === tab ? "active" : ""}
              onClick={() => setFilter(tab)}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <p className="auth-error mb-4" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>
      )}

      <div className="lender-grid">
        <section className="card application-table">
          <div className="table-head">
            <span>Applicant</span>
            <span>Amount</span>
            <span>TrustScore</span>
            <span>Status</span>
          </div>
          {filteredLoans.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No applications match this filter.</div>
          ) : (
            filteredLoans.map((loan) => (
              <button
                type="button"
                key={loan.id}
                className={selected?.id === loan.id ? "table-row selected" : "table-row"}
                onClick={() => setSelectedId(loan.id)}
              >
                <span className="applicant">
                  <span className="mini-avatar">
                    {loan.borrowerName
                      .split(" ")
                      .map((n) => n[0])
                      .join("")
                      .slice(0, 2)}
                  </span>
                  <strong>{loan.borrowerName}</strong>
                </span>
                <span>{formatDemoInr(loan.amount)}</span>
                <span>
                  <b className="score-inline">{loan.riskScore ?? "—"}</b>
                </span>
                <span className={`status-pill ${statusBadgeClass(loan.status)}`}>
                  {loan.status === "APPROVED" || loan.status === "DISBURSED" || loan.status === "CLOSED" ? (
                    <Check size={13} />
                  ) : loan.status === "REJECTED" ? (
                    <X size={13} />
                  ) : (
                    <Clock3 size={13} />
                  )}
                  {loan.status}
                </span>
              </button>
            ))
          )}
        </section>

        <section className="card decision-card space-y-4">
          {selected ? (
            <>
              <div className="card-heading">
                <div>
                  <p className="eyebrow">{selected.productName}</p>
                  <h3>{selected.borrowerName}</h3>
                </div>
                <span className={`status-pill ${statusBadgeClass(selected.status)}`}>{selected.status}</span>
              </div>

              <dl className="detail-list">
                <div>
                  <dt>Requested</dt>
                  <dd>{formatDemoInr(selected.amount)}</dd>
                </div>
                <div>
                  <dt>Monthly income</dt>
                  <dd>{formatDemoInr(selected.monthlyIncome)}</dd>
                </div>
                <div>
                  <dt>TrustScore / Band</dt>
                  <dd>
                    {selected.riskScore ?? "—"} ({selected.riskBand ?? "Unscored"})
                  </dd>
                </div>
                <div>
                  <dt>Repayments</dt>
                  <dd>
                    {selected.repayments.filter((r) => r.status === "PAID").length}/{selected.repayments.length} paid
                  </dd>
                </div>
              </dl>

              {selected.riskExplanation && (
                <div className="rounded-lg border border-slate-200 p-3 text-xs space-y-1.5">
                  <strong className="block text-slate-700">Top ML Risk Factors</strong>
                  {selected.riskExplanation.topFactors.map((f) => (
                    <div key={f.feature} className="flex justify-between gap-2">
                      <span>{f.explanation}</span>
                      <span className={f.direction === "reduces_risk" ? "text-emerald-700" : "text-rose-700"}>
                        {f.direction === "reduces_risk" ? "−risk" : "+risk"}
                      </span>
                    </div>
                  ))}
                  {selected.riskExplanation.flags.length > 0 && (
                    <div className="pt-1 text-amber-800 flex items-center gap-1">
                      <AlertTriangle size={13} />
                      <span>{selected.riskExplanation.flags.join("; ")}</span>
                    </div>
                  )}
                </div>
              )}

              {selected.documents.length > 0 && (
                <div className="text-xs space-y-1">
                  <strong className="block text-slate-700">Documents</strong>
                  {selected.documents.map((doc) => (
                    <div key={doc.id} className="flex items-center justify-between rounded bg-slate-50 px-2.5 py-1.5">
                      <span className="flex items-center gap-1.5">
                        <FileText size={13} /> {doc.fileName}
                      </span>
                      <a
                        href={`/api/documents/${encodeURIComponent(doc.cid)}`}
                        className="text-blue-700 font-bold hover:underline"
                      >
                        Verify & fetch
                      </a>
                    </div>
                  ))}
                </div>
              )}

              {(selected.status === "APPLIED" || selected.status === "RISK_SCORED") && (
                <>
                  <label className="reason-label">
                    Decision reason (required)
                    <textarea
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Enter clear underwriting rationale (min 3 characters)"
                    />
                  </label>
                  <div className="decision-actions">
                    <button
                      type="button"
                      className="reject-button"
                      disabled={busy || reason.trim().length < 3}
                      onClick={() => submitDecision("REJECTED")}
                    >
                      <X size={17} /> Reject
                    </button>
                    <button
                      type="button"
                      className="approve-button"
                      disabled={busy || reason.trim().length < 3}
                      onClick={() => submitDecision("APPROVED")}
                    >
                      <Check size={17} /> Approve
                    </button>
                  </div>
                </>
              )}

              {selected.status === "APPROVED" && (
                <button
                  type="button"
                  className="primary-button w-full"
                  disabled={busy}
                  onClick={disburseLoan}
                >
                  Disburse (simulated)
                </button>
              )}

              {selected.status !== "APPROVED" && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs space-y-2">
                  <div className="flex items-center gap-1.5 font-bold text-rose-900">
                    <ShieldAlert size={15} />
                    <span>Demonstrate failed contract condition</span>
                  </div>
                  <p className="text-rose-800">
                    Call the real smart-contract engine to attempt disbursing this {selected.status} loan.
                  </p>
                  <button
                    type="button"
                    className="reject-button w-full"
                    disabled={busy}
                    onClick={testFailedDisbursement}
                  >
                    Attempt invalid disburse
                  </button>
                </div>
              )}
            </>
          ) : (
            <p className="text-sm text-slate-500">Select an application from the queue to review details.</p>
          )}
        </section>
      </div>
    </>
  );
}
