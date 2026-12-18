# TrustLend

**AI-Powered Blockchain-Based Smart Lending and Financial Trust Platform — FinChain Forge 2K26 Hackathon Prototype.**

TrustLend provides role-protected portals (`borrower`, `lender`, `admin`, `auditor`), a persistent loan lifecycle backed by PostgreSQL, a trained explainable credit-risk ML model, a deterministic smart-contract state machine (with a supporting Solidity contract), a SHA-256 hash-linked append-only ledger with tamper detection, and IPFS / content-addressed document storage.

> **Prototype & synthetic-data notice:** TrustLend is not a real lender, credit bureau, or financial product. All money, interest, disbursements, and repayments are **simulated** (demo INR). Never enter real Aadhaar, PAN, banking, or customer information.

## Project status

| Capability | Status |
| --- | --- |
| Borrower and invitation-only lender signup | Implemented |
| Server-side role-protected portals (`borrower`, `lender`, `admin`, `auditor`) | Implemented |
| Database-backed sessions and authentication rate limits | Implemented |
| Signed demo identity credentials (`jose` HS256 JWT) | Implemented |
| Persistent loan lifecycle, products, and amortization schedule | Implemented (`drizzle/` + `/api/loans`) |
| Trained ML credit-risk scoring + top-3 explanation | Implemented (`scripts/ml/train.py` -> `lib/ml/score.ts`) |
| Hash-linked append-only ledger + DB mutation trigger + tamper detection | Implemented (`lib/ledger/` + `/api/ledger/verify`) |
| Deterministic smart-contract engine (TypeScript on Vercel) + Solidity reference | Implemented (`lib/contract/` + `contracts/LoanLifecycle.sol`) |
| IPFS (Pinata when configured) or centralized CIDv1 local CAS, with SHA-256 verification & ACL | Implemented (`lib/storage/` + `/api/documents/[cid]`) |
| Demo seed script & end-to-end lifecycle test | Implemented (`npm run db:seed:demo`, `npm run test:e2e-flow`) |

## Technologies used

- **Frontend & API:** Next.js 16 App Router, React 19, TypeScript, Tailwind CSS, Lucide icons, Zod
- **Database:** Supabase PostgreSQL with Drizzle ORM (`postgres` driver, transaction-pooler compatible)
- **Auth & Identity:** `bcryptjs`, opaque SHA-256 DB sessions, `jose` HS256 signed demo identity credentials
- **AI / ML:** Python `scikit-learn` (`StandardScaler` + `LogisticRegression`) exported to `lib/ml/model.json` with pure TypeScript inference (`lib/ml/score.ts`)
- **Smart Contracts:** Deterministic TypeScript state machine (`lib/contract/loanContract.ts`) persisted in PostgreSQL on Vercel; Solidity reference contract (`contracts/LoanLifecycle.sol`) tested with Hardhat
- **Ledger & Storage:** SHA-256 hash-linked append-only ledger with PostgreSQL `BEFORE UPDATE OR DELETE` trigger; optional Pinata IPFS with CIDv1 local CAS fallback

## Getting started (cross-platform)

### Prerequisites

- Node.js 22 or newer and npm
- Python 3.10+ with `scikit-learn` and `numpy` (only needed to re-run ML training)
- A PostgreSQL database (e.g., Supabase PostgreSQL transaction-pooler URI)

### Install and configure

**macOS / Linux (bash/zsh):**
```bash
npm ci
cp .env.example .env.local
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

**Windows (PowerShell):**
```powershell
npm ci
Copy-Item .env.example .env.local
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Set `DATABASE_URL` and `IDENTITY_SECRET` (32+ random characters) in `.env.local`. The identity secret signs sessions, demo credentials, and short-lived KYC verification attestations; keep it stable between deployments. To enable signed PDF identity verification, configure `KYC_PDF_TRUSTED_ROOTS` with the PEM certificate(s) for your TrustLend demo signing authority. Optionally set `LENDER_SIGNUP_CODE` (for invited lender signup), `PINATA_JWT`, and `PINATA_GATEWAY`. Without Pinata, documents use the centralized CIDv1 `local-cas` test store in PostgreSQL; this is not decentralized storage.

Apply migrations and seed demo accounts, loan products, and 3 sample loans:

```bash
npm run db:migrate
npm run db:seed:demo
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes for DB features | PostgreSQL connection URI |
| `IDENTITY_SECRET` | Yes for auth/identity | Server-side HS256 signing key (min 32 chars) |
| `KYC_PDF_TRUSTED_ROOTS` | Optional | Server-only PEM or base64 DER public certificate(s) trusted to sign synthetic KYC PDFs |
| `LENDER_SIGNUP_CODE` | Optional | Enables invitation-only lender signup |
| `PINATA_JWT` | Optional | Server-side Pinata IPFS upload authorization |
| `PINATA_GATEWAY` | Optional | HTTPS gateway for Pinata retrieval |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Optional | Used by `npm run db:seed` for custom staff accounts |
| `AUDITOR_EMAIL`, `AUDITOR_PASSWORD` | Optional | Used by `npm run db:seed` for custom staff accounts |

For PDF identity verification, set `KYC_PDF_TRUSTED_ROOTS` to the public PEM certificate(s) for the TrustLend demo signing authority (the root and any required intermediate certificates). The uploaded synthetic PDF must include `TRUSTLEND SYNTHETIC IDENTITY PROOF` and exactly one extractable `Holder Name: <name>` line before it is digitally signed. This feature does not verify government identity and must not be used with real identity documents. Without this configuration the PDF verifier returns an explicit unavailable response.

## Demo credentials (`npm run db:seed:demo`)

| Role | Email | Password |
| --- | --- | --- |
| Borrower | `borrower@demo.trustlend.local` | `DemoBorrower#2026` |
| Lender | `lender@demo.trustlend.local` | `DemoLender#2026` |

Admin and auditor accounts are not exposed in the public login form or public signup. Existing shared-demo staff accounts are left unchanged by `npm run db:seed:demo`. For a new environment or credential rotation, configure `ADMIN_EMAIL`/`ADMIN_PASSWORD` and/or `AUDITOR_EMAIL`/`AUDITOR_PASSWORD` in the deployment secret store, then run `npm run db:seed`. For public lender signup via `/signup`, set `LENDER_SIGNUP_CODE` and enter it in the invitation field.

## 5-minute demo script

1. **Borrower (`/borrower`):** Sign in as `borrower@demo.trustlend.local`. View the TrustScore, active loan schedule, and alerts. Submit a new loan application with synthetic data (acknowledge synthetic notice) -> observe instant ML scoring (`RISK_SCORED`) and top 3 explanation factors. Upload a synthetic PDF/PNG/JPG income proof. During signup, a synthetic identity PDF is verified only when its cryptographic signature, complete-document coverage, configured TrustLend demo certificate chain, and embedded holder name all pass.
2. **Lender (`/lender`):** Sign in as `lender@demo.trustlend.local`. Review the queued application, inspect the ML score, top factors, and documents. Enter a mandatory decision reason and click **Approve** -> auto-generates a loan agreement stored with CIDv1 + SHA-256. Click **Disburse (simulated)** -> transitions to `DISBURSED`. Also click **Attempt invalid disburse** on a non-approved loan to demonstrate a real `CONTRACT_REJECTED_ACTION`.
3. **Borrower repayment (`/borrower`):** Pay an installment (simulated) -> updates remaining balance and records `CONTRACT_REPAYMENT`. Click **Attempt invalid overpayment** -> shows real `ERR_OVERPAYMENT` contract guard rejection.
4. **Auditor (`/auditor`):** Sign in with the auditor account provisioned from environment credentials. Inspect the per-loan timeline, click **Verify chain** (verifies all SHA-256 hashes and `prev_hash` links from genesis), then click **Simulate tampering (in-memory)** to see exact sequence detection (`expected` vs `computed` hash) without altering DB data.
5. **Admin (`/admin`):** Sign in with the administrator account provisioned from environment credentials. Manage demo users (activate/deactivate), create/toggle loan products, and inspect latest global ledger activity.

## Evidence & verification commands

- **Unit & integration tests (ML, ledger, contract, storage, e2e flow):**
  ```bash
  npm test
  npm run test:e2e-flow
  ```
- **Solidity smart-contract tests (Hardhat):**
  ```bash
  npm run test:contract
  ```
  *Note: The deployed Vercel demo runs the deterministic TypeScript equivalent (`lib/contract/loanContract.ts`) persisted in PostgreSQL, while `contracts/LoanLifecycle.sol` provides the matching Solidity reference.*
- **ML model training & evaluation (`docs/MODEL_CARD.md`):**
  ```bash
  python scripts/ml/generate_data.py
  python scripts/ml/train.py
  ```
- **Lint & production build:**
  ```bash
  npm run lint
  npm run build
  ```

## Known limitations

- All monetary flows are simulated demo INR; no real payment rails or on-chain token transfers occur.
- The ML model is trained on synthetic data (`scripts/ml/synthetic_loans.csv`); fairness across real populations is not validated (`docs/MODEL_CARD.md`).
- When `PINATA_JWT` is not set, documents are stored in `cas_blobs` in PostgreSQL using real CIDv1 (`sha2-256`) identifiers (`local-cas`) rather than external IPFS pinning.
- When Pinata is configured but an upload fails, the document request fails explicitly; it does not silently claim a successful decentralized upload or fall back.
- KYC PDF signature verification requires server-configured TrustLend demo trust certificates. It verifies CMS signatures, document coverage, the signer chain, and an exact normalized holder-name match. Revocation is reported as unchecked unless the PDF carries checked revocation evidence. Only synthetic demo PDFs are permitted; verification does not establish a real-world identity.
- The standalone Solidity reference contract enforces a precomputed installment principal schedule. The deployed demo continues to use the TypeScript equivalent persisted in PostgreSQL.
- Vercel serverless deployment does not run a persistent local Ethereum node; `contracts/LoanLifecycle.sol` is verified via Hardhat tests (`npm run test:contract`).
