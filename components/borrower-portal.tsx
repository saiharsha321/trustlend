"use client";

import { useState, type FormEvent } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Clock3,
  FileText,
  Info,
  ShieldCheck,
  Upload,
  WalletCards,
} from "lucide-react";
import { IdentityCard } from "@/components/identity-card";
import {
  formatDemoInr,
  statusBadgeClass,
  type LedgerEventDto,
  type LoanDto,
  type LoanProductDto,
} from "@/components/portal-types";

type BorrowerPortalProps = {
  loans: LoanDto[];
  products: LoanProductDto[];
  eventsByLoan: Record<string, LedgerEventDto[]>;
  onRefresh: () => Promise<void>;
  activeTab: "overview" | "apply" | "documents";
  setActiveTab: (tab: "overview" | "apply" | "documents") => void;
};

export function BorrowerPortal({
  loans,
  products,
  eventsByLoan,
  onRefresh,
  activeTab,
  setActiveTab,
}: BorrowerPortalProps) {
  const [selectedLoanId, setSelectedLoanId] = useState<string>(loans[0]?.id ?? "");
  const selectedLoan = loans.find((l) => l.id === selectedLoanId) ?? loans[0] ?? null;

  // Application form state
  const activeProducts = products.filter((p) => p.active);
  const [productId, setProductId] = useState(activeProducts[0]?.id ?? "");
  const selectedProduct = activeProducts.find((p) => p.id === productId) ?? activeProducts[0];

  const [amount, setAmount] = useState("50000");
  const [tenureMonths, setTenureMonths] = useState("12");
  const [purpose, setPurpose] = useState("Working capital for neighborhood retail inventory (synthetic demo)");
  const [monthlyIncome, setMonthlyIncome] = useState("45000");
  const [existingEmiDebt, setExistingEmiDebt] = useState("4000");
  const [onTimeRepaymentRatio, setOnTimeRepaymentRatio] = useState("0.96");
  const [employmentYears, setEmploymentYears] = useState("3.5");
  const [priorDefaults, setPriorDefaults] = useState("0");
  const [syntheticAcknowledged, setSyntheticAcknowledged] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [formSuccess, setFormSuccess] = useState("");

  // Document upload state
  const [uploading, setUploading] = useState(false);
  const [uploadNotice, setUploadNotice] = useState("");
  const [verifiedDocs, setVerifiedDocs] = useState<Record<string, boolean>>({});

  // Action feedback
  const [actionMessage, setActionMessage] = useState("");
  const [actionError, setActionError] = useState("");

  const latestScored = loans.find((l) => l.riskScore !== null) ?? null;
  const overdueInstallments = loans.flatMap((l) =>
    l.repayments.filter((r) => r.status === "OVERDUE").map((r) => ({ loan: l, repayment: r })),
  );
  const riskFlags = loans.flatMap((l) =>
    (l.riskExplanation?.flags ?? []).map((flag) => ({ loan: l, flag })),
  );
  const contractRejections = Object.values(eventsByLoan)
    .flat()
    .filter((e) => e.eventType === "CONTRACT_REJECTED_ACTION");

  const nextPendingRepayment = selectedLoan?.repayments.find((r) => r.status !== "PAID") ?? null;

  async function handleApply(e: FormEvent) {
    e.preventDefault();
    setFormError("");
    setFormSuccess("");
    setSubmitting(true);
    try {
      const targetProductId = productId || activeProducts[0]?.id;
      const res = await fetch("/api/loans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: targetProductId,
          amount: Number(amount),
          tenureMonths: Number(tenureMonths),
          purpose,
          monthlyIncome: Number(monthlyIncome),
          existingEmiDebt: Number(existingEmiDebt),
          onTimeRepaymentRatio: Number(onTimeRepaymentRatio),
          employmentYears: Number(employmentYears),
          priorDefaults: Number(priorDefaults),
          syntheticAcknowledged,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error ?? "Application could not be submitted.");
        return;
      }
      setFormSuccess("Application submitted and scored.");
      setSelectedLoanId(data.loan.id);
      await onRefresh();
      setActiveTab("overview");
    } catch {
      setFormError("Network error while submitting application.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDocumentUpload(file: File | null) {
    if (!file || !selectedLoan) return;
    setUploading(true);
    setUploadNotice("");
    try {
      const body = new FormData();
      body.append("file", file);
      body.append("loanId", selectedLoan.id);
      body.append("kind", "INCOME_PROOF");
      const res = await fetch("/api/documents", { method: "POST", body });
      const data = await res.json();
      if (!res.ok) {
        setUploadNotice(data.error ?? "Upload failed.");
        return;
      }
      setUploadNotice(`Stored ${data.fileName} (${data.storage}) · CID: ${data.cid}`);
      await onRefresh();
    } catch {
      setUploadNotice("Upload failed due to a network error.");
    } finally {
      setUploading(false);
    }
  }

  async function handlePayInstallment(loanId: string, installmentAmount: number) {
    setActionMessage("");
    setActionError("");
    try {
      const res = await fetch(`/api/loans/${loanId}/repay`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: installmentAmount }),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(`Contract guard rejected action: ${data.code ?? ""} — ${data.error ?? "Repayment failed."}`);
        await onRefresh();
        return;
      }
      setActionMessage(`Simulated installment of ${formatDemoInr(installmentAmount)} recorded.`);
      await onRefresh();
    } catch {
      setActionError("Network error while recording repayment.");
    }
  }

  const loanEvents = selectedLoan ? eventsByLoan[selectedLoan.id] ?? [] : [];

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">BORROWER PORTAL · SIMULATED DEMO INR</p>
          <h2>{activeTab === "apply" ? "New loan application" : "Your lending overview"}</h2>
        </div>
        {activeTab !== "apply" && (
          <button type="button" className="primary-button" onClick={() => setActiveTab("apply")}>
            <span>Apply for a loan</span>
            <ArrowRight size={18} />
          </button>
        )}
      </div>

      {(overdueInstallments.length > 0 || riskFlags.length > 0 || contractRejections.length > 0) && (
        <div className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950" role="alert">
          <div className="flex items-center gap-2 font-bold">
            <AlertTriangle size={18} />
            <span>Platform alerts</span>
          </div>
          <ul className="mt-2 list-disc pl-5 space-y-1">
            {overdueInstallments.map((item) => (
              <li key={item.repayment.id}>
                Overdue installment #{item.repayment.installmentNo} ({formatDemoInr(item.repayment.amount)}) on{" "}
                {item.loan.productName}.
              </li>
            ))}
            {riskFlags.map((item, idx) => (
              <li key={`${item.loan.id}-flag-${idx}`}>
                Risk notice on {item.loan.productName}: {item.flag}
              </li>
            ))}
            {contractRejections.slice(0, 2).map((evt) => (
              <li key={evt.id}>
                Contract guard rejected action #{evt.seq}: {String(evt.payload.errorCode ?? "ERR_CONTRACT")} —{" "}
                {String(evt.payload.reason ?? "")}
              </li>
            ))}
          </ul>
        </div>
      )}

      {activeTab === "apply" ? (
        <section className="card p-6">
          <div className="mb-4 rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-950 flex gap-2 items-start">
            <Info size={18} className="shrink-0 mt-0.5" />
            <div>
              <strong>Synthetic data only:</strong> Do not enter real Aadhaar, PAN, bank account numbers, or real
              financial records. All amounts are simulated demo INR.
            </div>
          </div>

          {activeProducts.length === 0 ? (
            <p className="text-sm text-slate-600">No active loan products are available right now.</p>
          ) : (
            <form onSubmit={handleApply} className="space-y-4">
              <div className="form-grid">
                <label>
                  Loan product
                  <select
                    value={selectedProduct?.id ?? ""}
                    onChange={(e) => setProductId(e.target.value)}
                    required
                  >
                    {activeProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({(p.annualRateBps / 100).toFixed(2)}% APR · {formatDemoInr(p.minAmount)}–
                        {formatDemoInr(p.maxAmount)})
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Requested amount (demo INR)
                  <input
                    type="number"
                    min={selectedProduct?.minAmount ?? 1000}
                    max={selectedProduct?.maxAmount ?? 10000000}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    required
                  />
                </label>

                <label>
                  Tenure (months)
                  <input
                    type="number"
                    min={selectedProduct?.minTenureMonths ?? 1}
                    max={selectedProduct?.maxTenureMonths ?? 120}
                    value={tenureMonths}
                    onChange={(e) => setTenureMonths(e.target.value)}
                    required
                  />
                </label>

                <label>
                  Monthly income (demo INR)
                  <input
                    type="number"
                    min={1000}
                    value={monthlyIncome}
                    onChange={(e) => setMonthlyIncome(e.target.value)}
                    required
                  />
                </label>

                <label>
                  Existing monthly EMI debt (demo INR)
                  <input
                    type="number"
                    min={0}
                    value={existingEmiDebt}
                    onChange={(e) => setExistingEmiDebt(e.target.value)}
                    required
                  />
                </label>

                <label>
                  On-time repayment ratio (0.0 – 1.0)
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    max={1}
                    value={onTimeRepaymentRatio}
                    onChange={(e) => setOnTimeRepaymentRatio(e.target.value)}
                    required
                  />
                </label>

                <label>
                  Employment / business years
                  <input
                    type="number"
                    step="0.5"
                    min={0}
                    max={60}
                    value={employmentYears}
                    onChange={(e) => setEmploymentYears(e.target.value)}
                    required
                  />
                </label>

                <label>
                  Prior defaults count
                  <input
                    type="number"
                    min={0}
                    max={20}
                    value={priorDefaults}
                    onChange={(e) => setPriorDefaults(e.target.value)}
                    required
                  />
                </label>
              </div>

              <label className="block text-sm text-slate-600">
                Loan purpose
                <input
                  type="text"
                  className="mt-2 w-full h-12 rounded-lg border border-slate-200 px-3 text-slate-900"
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  minLength={5}
                  maxLength={500}
                  required
                />
              </label>

              <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={syntheticAcknowledged}
                  onChange={(e) => setSyntheticAcknowledged(e.target.checked)}
                  required
                />
                <span>I confirm this application uses synthetic demo values only (no real PII or bank data).</span>
              </label>

              {formError && (
                <p className="auth-error" role="alert">
                  {formError}
                </p>
              )}
              {formSuccess && (
                <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{formSuccess}</p>
              )}

              <div className="flex flex-wrap gap-3 pt-2">
                <button type="submit" className="primary-button" disabled={submitting}>
                  {submitting ? "Submitting & scoring…" : "Submit application"}
                </button>
                <button type="button" className="secondary-button" onClick={() => setActiveTab("overview")}>
                  Cancel
                </button>
              </div>
            </form>
          )}
        </section>
      ) : (
        <>
          <div className="stats-grid">
            <div className="stat-card">
              <div className="stat-icon blue">
                <WalletCards />
              </div>
              <div>
                <p>Selected loan</p>
                <strong>{selectedLoan ? formatDemoInr(selectedLoan.amount) : "No loan yet"}</strong>
                <small>{selectedLoan ? `${selectedLoan.status} · ${selectedLoan.productName}` : "Apply to start"}</small>
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-icon green">
                <ShieldCheck />
              </div>
              <div>
                <p>TrustScore</p>
                <strong>{latestScored?.riskScore ?? "Pending"}</strong>
                <small>{latestScored?.riskBand ? `${latestScored.riskBand} risk` : "Scored on application"}</small>
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-icon amber">
                <Clock3 />
              </div>
              <div>
                <p>Next installment</p>
                <strong>{nextPendingRepayment ? formatDemoInr(nextPendingRepayment.amount) : "—"}</strong>
                <small>
                  {selectedLoan
                    ? `Outstanding principal: ${formatDemoInr(selectedLoan.outstandingPrincipal)}`
                    : "No active schedule"}
                </small>
              </div>
            </div>
          </div>

          {actionError && (
            <p className="auth-error mb-4" role="alert">
              {actionError}
            </p>
          )}
          {actionMessage && (
            <p className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{actionMessage}</p>
          )}

          <div className="dashboard-grid">
            <section className="card p-5 space-y-5">
              <div className="card-heading">
                <div>
                  <p className="eyebrow">MY APPLICATIONS</p>
                  <h3>{selectedLoan ? selectedLoan.productName : "No applications yet"}</h3>
                </div>
                {selectedLoan && (
                  <span className={`status-pill ${statusBadgeClass(selectedLoan.status)}`}>{selectedLoan.status}</span>
                )}
              </div>

              {loans.length > 1 && (
                <div className="flex flex-wrap gap-2">
                  {loans.map((loan) => (
                    <button
                      type="button"
                      key={loan.id}
                      onClick={() => setSelectedLoanId(loan.id)}
                      className={`px-3 py-1.5 rounded-full text-xs font-bold border ${
                        selectedLoan?.id === loan.id
                          ? "border-blue-600 bg-blue-50 text-blue-800"
                          : "border-slate-200 bg-white text-slate-600"
                      }`}
                    >
                      {formatDemoInr(loan.amount)} · {loan.status}
                    </button>
                  ))}
                </div>
              )}

              {selectedLoan ? (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                    <div className="rounded-lg border border-slate-200 p-3">
                      <span className="text-xs text-slate-500 block">EMI</span>
                      <strong>{formatDemoInr(selectedLoan.emiAmount)}</strong>
                    </div>
                    <div className="rounded-lg border border-slate-200 p-3">
                      <span className="text-xs text-slate-500 block">Tenure</span>
                      <strong>{selectedLoan.tenureMonths} months</strong>
                    </div>
                    <div className="rounded-lg border border-slate-200 p-3">
                      <span className="text-xs text-slate-500 block">APR</span>
                      <strong>{(selectedLoan.annualRateBps / 100).toFixed(2)}%</strong>
                    </div>
                    <div className="rounded-lg border border-slate-200 p-3">
                      <span className="text-xs text-slate-500 block">Balance</span>
                      <strong>{formatDemoInr(selectedLoan.outstandingPrincipal)}</strong>
                    </div>
                  </div>

                  {selectedLoan.decisionReason && (
                    <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
                      <strong>Lender decision note:</strong> {selectedLoan.decisionReason}
                    </div>
                  )}

                  {selectedLoan.riskExplanation && (
                    <div className="space-y-2">
                      <h4 className="text-sm font-bold text-slate-800">
                        ML Risk Explanation (TrustScore {selectedLoan.riskScore} · {selectedLoan.riskBand} Risk)
                      </h4>
                      <div className="space-y-2">
                        {selectedLoan.riskExplanation.topFactors.map((factor) => (
                          <div
                            key={factor.feature}
                            className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-sm"
                          >
                            <span>{factor.explanation}</span>
                            <span
                              className={`text-xs font-bold ${
                                factor.direction === "reduces_risk" ? "text-emerald-700" : "text-rose-700"
                              }`}
                            >
                              {factor.direction === "reduces_risk" ? "Lowers risk" : "Raises risk"}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {(selectedLoan.status === "DISBURSED" || selectedLoan.status === "REPAYING") &&
                    nextPendingRepayment && (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-blue-200 bg-blue-50 p-4">
                        <div className="text-sm">
                          <strong>Installment #{nextPendingRepayment.installmentNo} due</strong>
                          <p className="text-slate-600">
                            Amount: {formatDemoInr(nextPendingRepayment.amount)} (simulated)
                          </p>
                        </div>
                        <button
                          type="button"
                          className="primary-button"
                          onClick={() => handlePayInstallment(selectedLoan.id, nextPendingRepayment.amount)}
                        >
                          Pay installment (simulated)
                        </button>
                      </div>
                    )}

                  <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs space-y-2">
                    <strong className="block text-rose-900">Demonstrate failed contract condition</strong>
                    <p className="text-rose-800">
                      Test the smart-contract guard by attempting an invalid overpayment (or paying before disbursement).
                      Rejections are recorded as <code>CONTRACT_REJECTED_ACTION</code> in the ledger.
                    </p>
                    <button
                      type="button"
                      className="reject-button"
                      style={{ minHeight: 38, padding: "0 14px" }}
                      onClick={() =>
                        handlePayInstallment(
                          selectedLoan.id,
                          (nextPendingRepayment?.amount ?? selectedLoan.emiAmount) + 5000,
                        )
                      }
                    >
                      Attempt invalid overpayment
                    </button>
                  </div>

                  <div>
                    <h4 className="text-sm font-bold text-slate-800 mb-2">
                      Repayment schedule ({selectedLoan.repayments.filter((r) => r.status === "PAID").length}/
                      {selectedLoan.repayments.length} paid)
                    </h4>
                    <div className="max-h-48 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100 text-xs">
                      {selectedLoan.repayments.map((rep) => (
                        <div key={rep.id} className="flex items-center justify-between px-3 py-2">
                          <span>
                            #{rep.installmentNo} · {formatDemoInr(rep.amount)}
                          </span>
                          <span
                            className={`font-bold ${
                              rep.status === "PAID"
                                ? "text-emerald-700"
                                : rep.status === "OVERDUE"
                                  ? "text-rose-700"
                                  : "text-slate-500"
                            }`}
                          >
                            {rep.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h4 className="text-sm font-bold text-slate-800 mb-2">
                      Documents ({selectedLoan.documents.length})
                    </h4>
                    <label className="upload-box">
                      <Upload size={18} />
                      <span>
                        <strong>{uploading ? "Uploading…" : "Upload synthetic income proof (PDF/PNG/JPG, max 2 MB)"}</strong>
                        <small>Do not upload real Aadhaar, PAN, or bank statements.</small>
                      </span>
                      <input
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg"
                        disabled={uploading}
                        onChange={(e) => handleDocumentUpload(e.target.files?.[0] ?? null)}
                      />
                    </label>
                    {uploadNotice && <p className="mt-2 text-xs text-slate-700">{uploadNotice}</p>}
                    <div className="mt-2 space-y-2">
                      {selectedLoan.documents.map((doc) => (
                        <div
                          key={doc.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <FileText size={15} />
                            <strong>{doc.fileName}</strong>
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">
                              {doc.storageBackend === "ipfs-pinata" ? "IPFS via Pinata" : "Centralized CIDv1 test store"}
                            </span>
                            <code className="text-slate-500">{doc.cid.slice(0, 18)}…</code>
                          </div>
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              className="text-emerald-700 font-bold hover:underline"
                              onClick={async () => {
                                const res = await fetch(`/api/documents/${encodeURIComponent(doc.cid)}?verify=1`);
                                if (res.ok) {
                                  const d = await res.json();
                                  setVerifiedDocs((prev) => ({ ...prev, [doc.cid]: Boolean(d.integrityVerified) }));
                                }
                              }}
                            >
                              {verifiedDocs[doc.cid] ? "Integrity verified ✓" : "Verify integrity"}
                            </button>
                            <a
                              href={`/api/documents/${encodeURIComponent(doc.cid)}`}
                              className="text-blue-700 font-bold hover:underline"
                            >
                              Download
                            </a>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {loanEvents.length > 0 && (
                    <div>
                      <h4 className="text-sm font-bold text-slate-800 mb-2">Ledger event timeline</h4>
                      <div className="space-y-1 text-xs">
                        {loanEvents.map((evt) => (
                          <div key={evt.id} className="flex items-center justify-between rounded bg-slate-50 px-3 py-2">
                            <span className="font-semibold">
                              #{evt.seq} {evt.eventType}
                            </span>
                            <code className="text-slate-500">{evt.hash.slice(0, 14)}…</code>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="empty-state">
                  <div className="empty-icon">
                    <WalletCards size={28} />
                  </div>
                  <p>No loan applications yet</p>
                  <span>Apply with synthetic data to see ML scoring, smart-contract transitions, and ledger proofs.</span>
                </div>
              )}
            </section>

            <IdentityCard />
          </div>
        </>
      )}
    </>
  );
}
