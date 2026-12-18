import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Eye,
  FileCheck2,
  Fingerprint,
  Landmark,
  LockKeyhole,
  ShieldCheck,
  Sparkles,
  WalletCards,
  Waypoints,
} from "lucide-react";

const journey = [
  {
    number: "01",
    label: "Start with the right door",
    title: "Borrower or lender—your space is yours.",
    description:
      "Create a borrower account, or enter as an invited lender. Each role lands in its own protected portal.",
    icon: Fingerprint,
    status: "Account access",
  },
  {
    number: "02",
    label: "Tell the business story",
    title: "Shape a request around working capital needs.",
    description:
      "The borrower application validates amount, tenure, product, and synthetic financial inputs, then persists the loan in PostgreSQL.",
    icon: FileCheck2,
    status: "Persisted in PostgreSQL",
  },
  {
    number: "03",
    label: "Make the reasoning visible",
    title: "See the ML signals—not just a number.",
    description:
      "A trained logistic-regression model (scikit-learn -> TypeScript inference) computes a 300–900 TrustScore and top 3 risk factors.",
    icon: Sparkles,
    status: "Trained ML model (synthetic)",
  },
  {
    number: "04",
    label: "Bring both sides together",
    title: "A lender reviews the request with context.",
    description:
      "Lenders inspect the ML score, top factors, and documents, then record an approval or rejection with a mandatory reason.",
    icon: Landmark,
    status: "Persisted lender workflow",
  },
  {
    number: "05",
    label: "Keep a verifiable thread",
    title: "Follow the journey from one step to the next.",
    description:
      "Signed demo identity, Pinata IPFS / local CAS documents, smart-contract state transitions, and a SHA-256 hash-linked ledger.",
    icon: Waypoints,
    status: "Verified in PostgreSQL",
  },
];

const advantages = [
  {
    icon: Eye,
    title: "Clarity at every handoff",
    description: "Every portal surfaces real loan status, TrustScore explanation, repayment progress, and contract/ledger alerts.",
  },
  {
    icon: ShieldCheck,
    title: "Separate spaces by role",
    description: "Borrower and lender journeys have distinct sign-in and protected portals. Staff access is not in public signup.",
  },
  {
    icon: BadgeCheck,
    title: "Identity you can inspect",
    description: "The demo issues a signed identity credential and lets its owner check the signature.",
  },
  {
    icon: LockKeyhole,
    title: "Careful with real documents",
    description: "Uploads pin to IPFS via Pinata or fall back to a CIDv1 local content-addressed store—use synthetic demo files only.",
  },
];

const trustLayers = [
  {
    icon: Waypoints,
    label: "01 / DECENTRALIZED EVIDENCE",
    title: "Content-addressed storage on IPFS or local CAS.",
    status: "Pinata IPFS + CIDv1 local CAS",
    statusType: "available",
    description:
      "When configured, Pinata pins uploaded files and auto-generated agreements to IPFS; otherwise a real CIDv1 (sha2-256) local content-addressed store in PostgreSQL is used with role-based access control.",
  },
  {
    icon: FileCheck2,
    label: "02 / HASH-BASED TAMPER DETECTION",
    title: "Every event and file has a verifiable fingerprint.",
    status: "Implemented + Auditor UI",
    statusType: "available",
    description:
      "Uploads compute a SHA-256 digest anchored in the append-only ledger (DOCUMENT_STORED) and re-verified on retrieval. Auditors can verify the full chain or simulate in-memory tampering.",
  },
  {
    icon: Landmark,
    label: "03 / SMART CONTRACT RAILS",
    title: "Deterministic lifecycle rules and guards.",
    status: "TypeScript engine + Solidity reference",
    statusType: "available",
    description:
      "A deterministic TypeScript state machine enforces approval, disbursement, and reducing-balance repayments in PostgreSQL transactions, mirrored by contracts/LoanLifecycle.sol (Hardhat tested).",
  },
  {
    icon: Sparkles,
    label: "04 / AI + ML SCORING",
    title: "Explainable risk scoring on synthetic data.",
    status: "Trained logistic regression",
    statusType: "available",
    description:
      "Trained on 2,000 synthetic rows without protected attributes (ROC-AUC 0.822). Pure TypeScript inference outputs a 300–900 TrustScore, risk band, and top 3 contributing factors.",
  },
];

export function LandingPage() {
  return (
    <div className="story-site">
      <a className="story-skip-link" href="#story-main">Skip to content</a>
      <header className="story-header">
        <div className="story-container story-nav">
          <Link className="story-brand" href="/" aria-label="TrustLend home">
            <span className="story-brand-mark"><ShieldCheck size={19} /></span>
            <span>Trust<span className="brand-accent">Lend</span></span>
          </Link>
          <nav className="story-nav-links" aria-label="Main navigation">
            <a href="#journey">The journey</a>
            <a href="#trust-stack">Trust stack</a>
            <a href="#advantages">Why TrustLend</a>
            <a href="#portals">For both sides</a>
          </nav>
          <div className="story-nav-actions">
            <Link className="story-signin" href="/login">Sign in</Link>
            <Link className="story-button story-button-small" href="/signup">
              Enter the demo <ArrowUpRight size={16} />
            </Link>
          </div>
        </div>
      </header>

      <main id="story-main">
        <section className="story-hero">
          <div className="story-container story-hero-grid">
            <div className="story-hero-copy">
              <p className="story-kicker"><span /> FINCHAIN FORGE 2K26 <span className="kicker-divider">/</span> SMART LENDING, REIMAGINED</p>
              <h1>Good work deserves a <em>clearer path</em> to capital.</h1>
              <p className="story-hero-description">
                From the first account to a lender&apos;s review, TrustLend makes the lending journey easier to follow—one visible step at a time.
              </p>
              <div className="story-hero-actions">
                <Link className="story-button" href="/signup">Start the journey <ArrowRight size={18} /></Link>
                <a className="story-text-link" href="#journey">See how it works <ArrowDown size={16} /></a>
              </div>
              <div className="story-hero-note">
                <span className="note-mark"><Sparkles size={15} /></span>
                <span><strong>A hackathon prototype, not a real lender.</strong><small>All money and loans are simulated demo INR using synthetic data.</small></span>
              </div>
            </div>

            <div className="story-scene-wrap">
              <div className="scene-caption"><span className="scene-caption-dot" /> THE TRUSTLEND JOURNEY <span>01 — 05</span></div>
              <div className="story-scene" role="img" aria-label="Layered 3D illustration of an application moving through identity, review, and decision steps">
                <div className="scene-halo" aria-hidden="true" />
                <div className="scene-orbit scene-orbit-one" aria-hidden="true" />
                <div className="scene-orbit scene-orbit-two" aria-hidden="true" />
                <div className="scene-node scene-node-top" aria-hidden="true"><Fingerprint size={17} /></div>
                <div className="scene-node scene-node-side" aria-hidden="true"><Landmark size={17} /></div>
                <div className="scene-node scene-node-bottom" aria-hidden="true"><BadgeCheck size={17} /></div>
                <div className="scene-main-card" aria-hidden="true">
                  <div className="scene-card-top">
                    <span className="scene-mini-mark"><ShieldCheck size={13} /></span>
                    <span>TRUSTLEND / DEMO</span>
                    <span className="scene-live-pill"><i /> IN PROGRESS</span>
                  </div>
                  <div className="scene-card-label">A clearer lending journey</div>
                  <div className="scene-amount">₹2,40,000</div>
                  <div className="scene-amount-note">Illustrative working-capital request</div>
                  <div className="scene-progress"><span /></div>
                  <div className="scene-progress-labels"><span>Identity</span><span>Review</span><span>Decision</span></div>
                  <div className="scene-card-foot">
                    <span className="scene-avatar">MS</span>
                    <span><strong>MSME application</strong><small>Context before conclusions</small></span>
                    <ArrowUpRight size={17} />
                  </div>
                </div>
                <div className="scene-float-card scene-float-identity" aria-hidden="true">
                  <span className="float-icon float-icon-blue"><Fingerprint size={16} /></span>
                  <span><strong>Identity</strong><small>Signed demo proof</small></span>
                  <BadgeCheck className="float-check" size={16} />
                </div>
                <div className="scene-float-card scene-float-review" aria-hidden="true">
                  <span className="float-icon float-icon-gold"><Waypoints size={16} /></span>
                  <span><strong>Review with context</strong><small>Not just a score</small></span>
                </div>
              </div>
              <div className="scene-footnote"><span>✳</span> A story about the process—not a prediction of approval.</div>
            </div>
          </div>
          <div className="story-container story-proof-row">
            <span><i className="proof-dot proof-dot-blue" /> Borrower &amp; lender portals</span>
            <span><i className="proof-dot proof-dot-gold" /> Signed demo identity</span>
            <span><i className="proof-dot proof-dot-green" /> Explainable-by-design concept</span>
            <span className="proof-caption">BUILT FOR MSME FINANCE</span>
          </div>
        </section>

        <section className="journey-section" id="journey" aria-labelledby="journey-title">
          <div className="story-container">
            <div className="section-heading journey-heading">
              <div>
                <p className="story-kicker"><span /> THE STORY, STEP BY STEP</p>
                <h2 id="journey-title">From a business need<br />to a <em>clearer conversation.</em></h2>
              </div>
              <p>Here&apos;s what happens in the TrustLend demo—and what is still a prototype.</p>
            </div>
            <div className="journey-list">
              {journey.map(({ number, label, title, description, icon: Icon, status }) => (
                <article className="journey-card" key={number}>
                  <div className="journey-card-index"><span>{number}</span><i /></div>
                  <div className="journey-card-icon"><Icon size={20} /></div>
                  <div className="journey-card-copy">
                    <p className="journey-label">{label}</p>
                    <h3>{title}</h3>
                    <p className="journey-description">{description}</p>
                  </div>
                  <span className="journey-status">{status}</span>
                </article>
              ))}
            </div>
            <div className="journey-callout">
              <div className="callout-icon"><Sparkles size={19} /></div>
              <p><strong>What makes this different?</strong> The experience is designed to show what&apos;s happening and why—without presenting a demo score as a real credit decision.</p>
              <Link href="/signup" className="callout-link">Try the demo <ArrowRight size={16} /></Link>
            </div>
          </div>
        </section>

        <section className="trust-stack-section" id="trust-stack" aria-labelledby="trust-stack-title">
          <div className="story-container">
            <div className="section-heading stack-heading">
              <div>
                <p className="story-kicker"><span /> THE TECHNOLOGY BEHIND THE STORY</p>
                <h2 id="trust-stack-title">Four layers.<br /><em>One trust journey.</em></h2>
              </div>
              <p>Here&apos;s what each technology contributes—and what is already connected versus still a prototype.</p>
            </div>
            <div className="trust-layer-grid">
              {trustLayers.map(({ icon: Icon, label, title, status, statusType, description }) => (
                <article className="trust-layer-card" key={label}>
                  <div className="trust-layer-top">
                    <span className="trust-layer-icon"><Icon size={19} /></span>
                    <span className="trust-layer-label">{label}</span>
                  </div>
                  <h3>{title}</h3>
                  <p>{description}</p>
                  <span className={`trust-layer-status ${statusType}`}>{status}</span>
                </article>
              ))}
            </div>
            <p className="architecture-note"><ShieldCheck size={16} /><span><strong>Hybrid by design:</strong> hosted PostgreSQL holds accounts, sessions, and file references; optional IPFS pinning holds file content. The whole database is not decentralized.</span></p>
          </div>
        </section>

        <section className="advantages-section" id="advantages" aria-labelledby="advantages-title">
          <div className="story-container">
            <div className="section-heading advantages-heading">
              <div>
                <p className="story-kicker"><span /> THE TRUSTLEND DIFFERENCE</p>
                <h2 id="advantages-title">Built for trust.<br /><em>Designed for clarity.</em></h2>
              </div>
              <p>Not louder promises. A more understandable flow for the people on both sides of a loan.</p>
            </div>
            <div className="advantage-grid">
              {advantages.map(({ icon: Icon, title, description }, index) => (
                <article className="advantage-card" key={title}>
                  <span className={`advantage-icon advantage-icon-${index + 1}`}><Icon size={20} /></span>
                  <span className="advantage-number">0{index + 1}</span>
                  <h3>{title}</h3>
                  <p>{description}</p>
                </article>
              ))}
            </div>
            <p className="ipfs-note"><LockKeyhole size={15} /> Never upload real identity, banking, or loan documents to this demo. IPFS content is not private by default.</p>
          </div>
        </section>

        <section className="portals-section" id="portals" aria-labelledby="portals-title">
          <div className="story-container">
            <div className="section-heading portals-heading">
              <div>
                <p className="story-kicker"><span /> TWO SIDES. ONE CLEARER JOURNEY.</p>
                <h2 id="portals-title">Where do you<br /><em>fit into the story?</em></h2>
              </div>
              <p>Choose your path. Borrowers and lenders have separate sign-in experiences and role-protected portals.</p>
            </div>
            <div className="portal-choice-grid">
              <article className="portal-choice borrower-choice">
                <div className="portal-choice-top"><span className="portal-choice-icon"><WalletCards size={21} /></span><span className="choice-label">FOR BUSINESS OWNERS</span></div>
                <h3>Build your next<br />chapter with clarity.</h3>
                <p>Walk through a demo application, see an illustrative risk explanation, and understand what a lender review could look like.</p>
                <Link className="portal-choice-link" href="/signup">Enter as a borrower <ArrowRight size={17} /></Link>
                <span className="portal-decoration borrower-decoration" aria-hidden="true">01</span>
              </article>
              <article className="portal-choice lender-choice">
                <div className="portal-choice-top"><span className="portal-choice-icon"><Landmark size={21} /></span><span className="choice-label">FOR LENDERS</span></div>
                <h3>Review with context.<br />Decide with care.</h3>
                <p>Explore a structured review queue with real ML risk explanations, mandatory decision reasons, and simulated disbursement.</p>
                <Link className="portal-choice-link" href="/signup?role=lender">Enter as a lender <ArrowRight size={17} /></Link>
                <span className="portal-decoration lender-decoration" aria-hidden="true">02</span>
              </article>
            </div>
            <p className="staff-note"><ShieldCheck size={15} /> Staff access is provisioned separately and is not part of borrower or lender signup.</p>
          </div>
        </section>

        <section className="story-cta-section">
          <div className="story-container story-cta">
            <div className="cta-orb" aria-hidden="true"><span /><i /><b /></div>
            <div>
              <p className="story-kicker"><span /> YOUR NEXT STEP STARTS HERE</p>
              <h2>Make the journey<br /><em>easier to see.</em></h2>
              <p>Explore TrustLend as a demo borrower or invited lender. No real financial decisions happen here.</p>
            </div>
            <div className="cta-actions">
              <Link className="story-button story-button-light" href="/signup">Start the demo <ArrowRight size={18} /></Link>
              <Link className="cta-signin" href="/login">Already have an account? Sign in</Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="story-footer">
        <div className="story-container story-footer-inner">
          <Link className="story-brand story-brand-footer" href="/">
            <span className="story-brand-mark"><ShieldCheck size={18} /></span>
            <span>Trust<span className="brand-accent">Lend</span></span>
          </Link>
          <p>TrustLend is a FinChain Forge 2K26 hackathon prototype. All loans, money, and identities use synthetic data and simulated demo INR—not financial advice, an offer, or a real credit assessment.</p>
          <a href="#story-main" className="back-to-top">Back to top ↑</a>
        </div>
      </footer>
    </div>
  );
}
