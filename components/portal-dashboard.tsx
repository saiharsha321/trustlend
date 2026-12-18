"use client";

import { useEffect, useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Bell,
  Check,
  ChevronRight,
  CircleHelp,
  Clock3,
  FileText,
  Landmark,
  LayoutDashboard,
  LogOut,
  ShieldCheck,
  Upload,
  Users,
  WalletCards,
  X,
} from "lucide-react";

export type Role = "borrower" | "lender" | "admin" | "auditor";
type View = "dashboard" | "apply" | "risk" | "lender" | "admin" | "auditor";

export function PortalDashboard({ role, fullName }: { role: Role; fullName: string }) {
  const router = useRouter();
  const [view, setView] = useState<View>(role === "borrower" ? "dashboard" : role);
  const [step, setStep] = useState(1);
  const [amount, setAmount] = useState("50000");
  const [income, setIncome] = useState("45000");
  const [employment, setEmployment] = useState("Gig worker");
  const [latePayments, setLatePayments] = useState("1");
  const [deliveryRate, setDeliveryRate] = useState("96");
  const [submitted, setSubmitted] = useState(false);
  const [decision, setDecision] = useState<"pending" | "approved" | "rejected">("pending");
  const [tampered, setTampered] = useState(false);
  const [logoutError, setLogoutError] = useState("");

  async function signOut() {
    const response = await fetch("/api/auth/logout", { method: "POST" });
    if (!response.ok) {
      setLogoutError("Sign out could not reach the session store. Please retry.");
      return;
    }
    router.replace("/");
    router.refresh();
  }

  const submitApplication = () => {
    setSubmitted(true);
    setView("risk");
  };

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand" aria-label="TrustLend home">
          <span className="brand-mark"><ShieldCheck size={23} /></span>
          <span>TrustLend</span>
        </div>

        <nav className="side-nav" aria-label="Main navigation">
          {role === "borrower" && (
            <>
              <NavButton icon={<LayoutDashboard />} label="Overview" active={view === "dashboard"} onClick={() => setView("dashboard")} />
              <NavButton icon={<WalletCards />} label="My loan" active={view === "apply" || view === "risk"} onClick={() => setView(submitted ? "risk" : "apply")} />
              <NavButton icon={<FileText />} label="Documents" onClick={() => setView("dashboard")} />
            </>
          )}
          {role === "lender" && (
            <>
              <NavButton icon={<LayoutDashboard />} label="Applications" active={view === "lender"} onClick={() => setView("lender")} />
              <NavButton icon={<WalletCards />} label="Portfolio" onClick={() => setView("lender")} />
            </>
          )}
          {role === "admin" && (
            <>
              <NavButton icon={<Users />} label="Users" active={view === "admin"} onClick={() => setView("admin")} />
              <NavButton icon={<Landmark />} label="Loan products" onClick={() => setView("admin")} />
            </>
          )}
          {role === "auditor" && (
            <>
              <NavButton icon={<ShieldCheck />} label="Verification" active={view === "auditor"} onClick={() => setView("auditor")} />
              <NavButton icon={<FileText />} label="Activity" onClick={() => setView("auditor")} />
            </>
          )}
        </nav>

      </aside>

      <section className="workspace">
        <header className="topbar">
          <div>
            <p className="eyebrow">FINCHAIN FORGE 2K26</p>
            <h1>{view === "dashboard" ? `Good morning, ${fullName.split(" ")[0]}` : fullName}</h1>
          </div>
          <div className="top-actions">
            <button className="icon-button" aria-label="Help"><CircleHelp size={20} /></button>
            <button className="icon-button" aria-label="Notifications"><Bell size={20} /></button>
            <div className="avatar">{fullName.split(" ").map((n) => n[0]).join("").slice(0, 2)}</div>
            <button className="icon-button" aria-label="Sign out" onClick={signOut}><LogOut size={18} /></button>
          </div>
        </header>

        <div className="content">
          {logoutError && <p className="auth-error" role="alert">{logoutError}</p>}
          {role === "borrower" && view === "dashboard" && (
            <BorrowerDashboard submitted={submitted} decision={decision} onApply={() => setView("apply")} onRisk={() => setView("risk")} />
          )}
          {role === "borrower" && view === "apply" && (
            <ApplicationWizard
              step={step}
              amount={amount}
              income={income}
              employment={employment}
              latePayments={latePayments}
              deliveryRate={deliveryRate}
              setStep={setStep}
              setAmount={setAmount}
              setIncome={setIncome}
              setEmployment={setEmployment}
              setLatePayments={setLatePayments}
              setDeliveryRate={setDeliveryRate}
              onSubmit={submitApplication}
              onBack={() => setView("dashboard")}
            />
          )}
          {role === "borrower" && view === "risk" && (
            <RiskResult amount={amount} onBack={() => setView("dashboard")} />
          )}
          {role === "lender" && view === "lender" && (
            <LenderView decision={decision} setDecision={setDecision} />
          )}
          {role === "admin" && view === "admin" && (
            <AdminView tampered={tampered} setTampered={setTampered} />
          )}
          {role === "auditor" && view === "auditor" && (
            <AuditorView tampered={tampered} setTampered={setTampered} />
          )}
        </div>
      </section>
    </main>
  );
}

function NavButton({ icon, label, active, onClick }: { icon: React.ReactNode; label: string; active?: boolean; onClick?: () => void }) {
  return (
    <button className={active ? "nav-button active" : "nav-button"} onClick={onClick}>
      {icon}<span>{label}</span>
    </button>
  );
}

function BorrowerDashboard({ submitted, decision, onApply, onRisk }: { submitted: boolean; decision: string; onApply: () => void; onRisk: () => void }) {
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
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">BORROWER DASHBOARD</p>
          <h2>Your financial overview</h2>
        </div>
        <button className="primary-button" onClick={onApply}><span>Apply for a loan</span><ArrowRight size={18} /></button>
      </div>

      <div className="stats-grid">
        <StatCard icon={<WalletCards />} label="Active loan" value="₹50,000" note={submitted ? (decision === "approved" ? "Approved" : "Under review") : "No active loan"} tone="blue" />
        <StatCard icon={<Check />} label="TrustScore" value="742" note="Low risk" tone="green" />
        <StatCard icon={<Clock3 />} label="Next repayment" value="—" note="Available after approval" tone="amber" />
      </div>

      <div className="dashboard-grid">
        <section className="card loan-card">
          <div className="card-heading">
            <div><p className="eyebrow">CURRENT APPLICATION</p><h3>{submitted ? "Smart working capital loan" : "Start your first application"}</h3></div>
            {submitted && <span className="status-pill warning"><Clock3 size={14} /> Pending review</span>}
          </div>
          {submitted ? (
            <>
              <div className="progress-track">
                {["Applied", "Checked", "Decision", "Money sent", "Repaying"].map((label, index) => (
                  <div className={index <= (decision === "approved" ? 2 : 1) ? "progress-step complete" : "progress-step"} key={label}>
                    <span>{index <= (decision === "approved" ? 2 : 1) ? <Check size={13} /> : index + 1}</span>
                    <small>{label}</small>
                  </div>
                ))}
              </div>
              <button className="secondary-button" onClick={onRisk}>View application & risk <ChevronRight size={17} /></button>
            </>
          ) : (
            <div className="empty-state">
              <div className="empty-icon"><WalletCards size={28} /></div>
              <p>No loan applications yet</p>
              <span>See your personalized risk estimate in under 2 minutes.</span>
            </div>
          )}
        </section>

        <section className="card identity-card">
          <div className="card-heading"><div><p className="eyebrow">DIGITAL IDENTITY</p><h3>Your verified ID</h3></div><BadgeCheck className="verified-icon" /></div>
          <div className="did-row">
            <span>DID</span>
            <code>{identity?.did ?? "Loading your digital ID…"}</code>
          </div>
          <div className={`signature-valid${identityStatus.includes("could not") || identityStatus.includes("unavailable") ? " invalid" : ""}`}><Check size={15} /> {identityStatus || (identity ? `Signed proof: ${identity.credential.split(".")[2]?.slice(0, 14)}…` : "Identity proof loading")}</div>
          <button className="text-button verify-identity" disabled={!identity || identityStatus === "Checking signature…"} onClick={verifyIdentity}>Verify signature</button>
        </section>
      </div>
    </>
  );
}

function StatCard({ icon, label, value, note, tone }: { icon: React.ReactNode; label: string; value: string; note: string; tone: string }) {
  return (
    <article className="stat-card">
      <span className={`stat-icon ${tone}`}>{icon}</span>
      <div><p>{label}</p><strong>{value}</strong><small>{note}</small></div>
    </article>
  );
}

function ApplicationWizard({ step, amount, income, employment, latePayments, deliveryRate, setStep, setAmount, setIncome, setEmployment, setLatePayments, setDeliveryRate, onSubmit, onBack }: {
  step: number; amount: string; income: string; employment: string; latePayments: string; deliveryRate: string;
  setStep: (n: number) => void; setAmount: (v: string) => void; setIncome: (v: string) => void; setEmployment: (v: string) => void;
  setLatePayments: (v: string) => void; setDeliveryRate: (v: string) => void; onSubmit: () => void; onBack: () => void;
}) {
  const steps = ["Amount", "Income", "History", "Review"];
  const [documentCid, setDocumentCid] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [uploading, setUploading] = useState(false);

  async function uploadDocument(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploadError("");
    setDocumentCid("");
    setUploading(true);
    const data = new FormData();
    data.append("file", file);
    try {
      const response = await fetch("/api/documents", { method: "POST", body: data });
      const result = await response.json() as { cid?: string; error?: string; gatewayUrl?: string };
      if (!response.ok || !result.cid) {
        setUploadError(result.error ?? "The document could not be uploaded.");
        return;
      }
      setDocumentCid(result.cid);
    } catch {
      setUploadError("We couldn't connect to document storage. Try again.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="wizard-layout">
      <div className="wizard-main card">
        <div className="wizard-progress">
          {steps.map((label, index) => (
            <div key={label} className={index + 1 <= step ? "wizard-step active" : "wizard-step"}>
              <span>{index + 1 < step ? <Check size={14} /> : index + 1}</span><small>{label}</small>
            </div>
          ))}
        </div>

        {step === 1 && (
          <div className="wizard-panel">
            <p className="eyebrow">STEP 1 OF 4</p>
            <h2>How much do you need?</h2>
            <label className="amount-field"><span>₹</span><input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="numeric" /></label>
            <input className="range" type="range" min="10000" max="200000" step="5000" value={amount} onChange={(e) => setAmount(e.target.value)} />
            <div className="quick-amounts">{["10000", "25000", "50000", "100000"].map((v) => <button key={v} onClick={() => setAmount(v)}>₹{Number(v).toLocaleString("en-IN")}</button>)}</div>
          </div>
        )}
        {step === 2 && (
          <div className="wizard-panel">
            <p className="eyebrow">STEP 2 OF 4</p><h2>Tell us about your income</h2>
            <div className="form-grid">
              <label>Monthly income (₹)<input value={income} onChange={(e) => setIncome(e.target.value)} inputMode="numeric" /></label>
              <label>Employment type<select value={employment} onChange={(e) => setEmployment(e.target.value)}><option>Student</option><option>Gig worker</option><option>Self-employed</option><option>Micro-enterprise</option><option>Salaried</option></select></label>
            </div>
          </div>
        )}
        {step === 3 && (
          <div className="wizard-panel">
            <p className="eyebrow">STEP 3 OF 4</p><h2>Repayment history</h2>
            <div className="form-grid">
              <label>Late payments in 12 months<input value={latePayments} onChange={(e) => setLatePayments(e.target.value)} inputMode="numeric" /></label>
              <label>On-time delivery rate (%)<input value={deliveryRate} onChange={(e) => setDeliveryRate(e.target.value)} inputMode="numeric" /></label>
            </div>
          </div>
        )}
        {step === 4 && (
          <div className="wizard-panel">
            <p className="eyebrow">STEP 4 OF 4</p><h2>Review your application</h2>
            <div className="review-grid">
              <ReviewItem label="Loan amount" value={`₹${Number(amount).toLocaleString("en-IN")}`} />
              <ReviewItem label="Monthly income" value={`₹${Number(income).toLocaleString("en-IN")}`} />
              <ReviewItem label="Employment" value={employment} />
              <ReviewItem label="Delivery rate" value={`${deliveryRate}%`} />
            </div>
            <label className="upload-box">
              <Upload size={20} />
              <span><strong>{uploading ? "Uploading document…" : documentCid ? "Document stored on IPFS" : "Add supporting document"}</strong><small>{documentCid || "PDF, PNG or JPG, up to 2 MB"}</small></span>
              <input type="file" accept="application/pdf,image/png,image/jpeg" onChange={uploadDocument} disabled={uploading} />
            </label>
            {uploadError && <p className="auth-error" role="alert">{uploadError}</p>}
          </div>
        )}
        <div className="wizard-actions">
          <button className="text-button" onClick={() => step === 1 ? onBack() : setStep(step - 1)}><ArrowLeft size={17} /> Back</button>
          {step < 4 ? <button className="primary-button" onClick={() => setStep(step + 1)}>Continue <ArrowRight size={17} /></button> : <button className="primary-button" onClick={onSubmit}>Submit application <ArrowRight size={17} /></button>}
        </div>
      </div>
    </div>
  );
}

function ReviewItem({ label, value }: { label: string; value: string }) {
  return <div className="review-item"><span>{label}</span><strong>{value}</strong></div>;
}

function RiskResult({ amount, onBack }: { amount: string; onBack: () => void }) {
  const factors = [
    { label: "Strong on-time delivery", value: 96, positive: true },
    { label: "Stable monthly income", value: 78, positive: true },
    { label: "One recent late payment", value: 42, positive: false },
  ];
  return (
    <>
      <div className="page-heading">
        <div><p className="eyebrow">AI RISK ASSESSMENT</p><h2>Application review</h2></div>
        <button className="text-button" onClick={onBack}><ArrowLeft size={17} /> Back to overview</button>
      </div>
      <div className="risk-grid">
        <section className="card risk-summary">
          <span className="status-pill success"><Check size={14} /> Low risk</span>
          <div className="score-ring"><div><strong>742</strong><span>TrustScore</span></div></div>
          <h3>Your chances look good</h3>
          <p>This estimate suggests a strong ability to repay on time.</p>
          <div className="risk-meta"><span>Default probability<strong>14.2%</strong></span><span>Requested amount<strong>₹{Number(amount).toLocaleString("en-IN")}</strong></span></div>
        </section>
        <section className="card factors-card">
          <div className="card-heading"><div><p className="eyebrow">WHY THIS RESULT</p><h3>Main contributing factors</h3></div></div>
          <div className="factor-list">
            {factors.map((factor) => (
              <div className="factor" key={factor.label}>
                <div><span>{factor.positive ? <Check size={14} /> : <X size={14} />}{factor.label}</span><strong>{factor.positive ? "Positive" : "Watch"}</strong></div>
                <div className="factor-bar"><span className={factor.positive ? "positive" : "negative"} style={{ width: `${factor.value}%` }} /></div>
              </div>
            ))}
          </div>
          <div className="limitation"><CircleHelp size={18} /><p><strong>Demo estimate only</strong><br />This is not a real credit decision. A human lender makes the final call.</p></div>
        </section>
      </div>
    </>
  );
}

function LenderView({ decision, setDecision }: { decision: "pending" | "approved" | "rejected"; setDecision: (v: "pending" | "approved" | "rejected") => void }) {
  const [reason, setReason] = useState("");
  const [selected, setSelected] = useState(true);
  return (
    <>
      <div className="page-heading">
        <div><p className="eyebrow">LENDER WORKSPACE</p><h2>Application queue</h2></div>
        <div className="filter-pills"><button className="active">Pending 12</button><button>Approved</button><button>Rejected</button></div>
      </div>
      <div className="lender-grid">
        <section className="card application-table">
          <div className="table-head"><span>Applicant</span><span>Amount</span><span>TrustScore</span><span>Status</span></div>
          {[
            ["Aarav Mehta", "₹50,000", "742", "pending"],
            ["Priya Sharma", "₹25,000", "698", "pending"],
            ["Rohan Das", "₹80,000", "812", "approved"],
          ].map((row, index) => (
            <button key={row[0]} className={selected && index === 0 ? "table-row selected" : "table-row"} onClick={() => setSelected(index === 0)}>
              <span className="applicant"><span className="mini-avatar">{row[0].split(" ").map((n) => n[0]).join("")}</span><strong>{row[0]}</strong></span>
              <span>{row[1]}</span><span><b className="score-inline">{row[2]}</b></span>
              <span className={row[3] === "approved" ? "status-pill success" : "status-pill warning"}>{row[3] === "approved" ? <Check size={13} /> : <Clock3 size={13} />}{row[3]}</span>
            </button>
          ))}
        </section>
        <section className="card decision-card">
          <div className="card-heading"><div><p className="eyebrow">APPLICATION TL-2048</p><h3>Aarav Mehta</h3></div><span className={decision === "pending" ? "status-pill warning" : "status-pill success"}>{decision === "pending" ? <Clock3 size={13} /> : <Check size={13} />}{decision}</span></div>
          <dl className="detail-list"><div><dt>Requested</dt><dd>₹50,000</dd></div><div><dt>Monthly income</dt><dd>₹45,000</dd></div><div><dt>Employment</dt><dd>Gig worker</dd></div><div><dt>Delivery rate</dt><dd>96%</dd></div></dl>
          <label className="reason-label">Decision reason<textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Add a clear reason for this decision" /></label>
          <div className="decision-actions">
            <button className="reject-button" disabled={!reason} onClick={() => setDecision("rejected")}><X size={17} /> Reject</button>
            <button className="approve-button" disabled={!reason} onClick={() => setDecision("approved")}><Check size={17} /> Approve</button>
          </div>
        </section>
      </div>
    </>
  );
}

function AdminView({ tampered, setTampered }: { tampered: boolean; setTampered: (v: boolean) => void }) {
  return (
    <>
      <div className="page-heading"><div><p className="eyebrow">ADMIN CONSOLE</p><h2>Platform management</h2></div><button className="primary-button">Add user <Users size={17} /></button></div>
      <div className="stats-grid">
        <StatCard icon={<Users />} label="Registered users" value="148" note="12 active today" tone="blue" />
        <StatCard icon={<WalletCards />} label="Loan applications" value="64" note="18 awaiting review" tone="amber" />
        <StatCard icon={<Landmark />} label="Active products" value="4" note="All available" tone="green" />
      </div>
      <div className="dashboard-grid">
        <section className="card"><div className="card-heading"><div><p className="eyebrow">USER MANAGEMENT</p><h3>Recent users</h3></div></div>
          <div className="admin-list">{["Aarav Mehta — Borrower", "Lena Iyer — Lender", "Maya Rao — Auditor"].map((user) => <div key={user}><span className="mini-avatar">{user[0]}</span><strong>{user}</strong><ChevronRight size={16} /></div>)}</div>
        </section>
        <section className="card demo-tools">
          <div className="card-heading"><div><p className="eyebrow">DEMO CONTROLS</p><h3>Tamper simulation</h3></div></div>
          <p>Change a stored ledger payload to test the auditor verification flow.</p>
          <button className={tampered ? "tamper-button active" : "tamper-button"} onClick={() => setTampered(!tampered)}>{tampered ? "Ledger record altered" : "Alter a ledger record"} {tampered ? <Check size={17} /> : <X size={17} />}</button>
        </section>
      </div>
    </>
  );
}

function AuditorView({ tampered, setTampered }: { tampered: boolean; setTampered: (v: boolean) => void }) {
  const [verified, setVerified] = useState(false);
  return (
    <>
      <div className="page-heading"><div><p className="eyebrow">AUDITOR CONSOLE</p><h2>Ledger verification</h2></div><span className="status-pill success"><ShieldCheck size={14} /> Read-only</span></div>
      <section className={verified ? (tampered ? "verify-banner failed" : "verify-banner passed") : "verify-banner"}>
        <span className="verify-icon">{verified ? (tampered ? <X size={26} /> : <Check size={26} />) : <ShieldCheck size={26} />}</span>
        <div><p className="eyebrow">APPLICATION TL-2048</p><h3>{verified ? (tampered ? "Tampering detected at record #7" : "All 12 records intact") : "Ready to verify"}</h3><span>{verified ? (tampered ? "The payload hash no longer matches the ledger chain." : "Every hash and previous-hash link is valid.") : "Recompute all hashes and previous-block links."}</span></div>
        <button className="primary-button" onClick={() => setVerified(true)}>{verified ? "Verify again" : "Verify ledger"} <ShieldCheck size={17} /></button>
      </section>
      <section className="card timeline-card">
        <div className="card-heading"><div><p className="eyebrow">EVENT TIMELINE</p><h3>Loan TL-2048</h3></div><code className="cid">ipfs://bafy...e4a1</code></div>
        <div className="timeline">
          {[
            ["APPLICATION_SUBMITTED", "Aarav Mehta", "18 Dec, 10:32"],
            ["RISK_ASSESSED", "AI Engine", "18 Dec, 10:33"],
            ["DECISION_RECORDED", "Lena Iyer", "18 Dec, 10:41"],
            ["DOCUMENT_STORED", "IPFS Network", "18 Dec, 10:42"],
          ].map((event, index) => (
            <div className={tampered && index === 2 ? "timeline-row broken" : "timeline-row"} key={event[0]}>
              <span className="timeline-dot">{tampered && index === 2 ? <X size={13} /> : <Check size={13} />}</span>
              <div><strong>{event[0]}</strong><span>{event[1]} · {event[2]}</span></div>
              <code>{tampered && index === 2 ? "hash mismatch" : `a3f9…${21 + index}c21`}</code>
            </div>
          ))}
        </div>
      </section>
      {tampered && <button className="text-button reset-button" onClick={() => { setVerified(false); setTampered(false); }}>Reset demo record</button>}
    </>
  );
}
