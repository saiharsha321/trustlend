# Architecture

TrustLend is a Next.js App Router application backed by Supabase PostgreSQL (via Drizzle ORM), with a trained ML scoring module, deterministic smart-contract engine, hash-linked append-only ledger, and optional Pinata IPFS or centralized PostgreSQL CIDv1 local CAS document storage.

## System & loan data flow

```mermaid
flowchart LR
  U["User (Borrower / Lender / Admin / Auditor)"] -->|Session Cookie + Role Guard| API["Next.js App Router APIs"]
  API -->|HS256 JWT| ID["Demo Identity (jose)"]
  API -->|Synthetic Features| ML["ML Scoring Engine (lib/ml/score.ts)"]
  ML -->|model.json| API
  API -->|State Transitions & Guards| SC["Smart-Contract Engine (lib/contract/)"]
  SC -->|TX: loans + repayments| DB[("Supabase PostgreSQL")]
  SC -->|TX: append + lock| LEDGER[("ledger_events (SHA-256 chain + trigger)")]
  API -->|Upload / Agreement| DOC["Storage Service (lib/storage/)"]
  DOC -->|If configured| PINATA["Pinata IPFS"]
  DOC -->|Fallback CIDv1| CAS[("cas_blobs (local-cas)")]
  DOC -->|DOCUMENT_STORED| LEDGER
```

## Request & lifecycle flow

1. **Auth & Identity:** `POST /api/auth/register` creates a bcrypt-hashed user, issues an HS256 demo identity credential (`jose`), and records `IDENTITY_REGISTERED` in `ledger_events`. Protected pages use `requireRole()` server-side; `proxy.ts` performs an early cookie-presence redirect.
2. **Application & ML Scoring:** `POST /api/loans` validates inputs against active `loan_products`, calculates reducing-balance EMI and amortization schedule, runs `scoreLoan()` (pure TypeScript logistic regression from `lib/ml/model.json`), persists `RISK_SCORED`, and appends `LOAN_APPLIED` + `RISK_SCORED` to the ledger.
3. **Smart-Contract Decisions, Disbursement & Repayment:** `POST /api/loans/[id]/decision`, `/disburse`, and `/repay` execute inside PostgreSQL transactions with row locks (`FOR UPDATE`), calling `lib/contract/loanContract.ts`. Valid transitions update `loans`/`repayments` and append `DECISION`, `CONTRACT_DISBURSED`, `CONTRACT_REPAYMENT`, or `LOAN_CLOSED`. Guard violations record `CONTRACT_REJECTED_ACTION` with the error code.
4. **Documents & Integrity:** On approval, an agreement is generated and stored via Pinata IPFS or centralized CIDv1 `local-cas` (`cas_blobs`), recording `DOCUMENT_STORED` (document ID, CID + SHA-256). Local content, document metadata, and the ledger event are committed in one database transaction. `GET /api/documents/[cid]` enforces role/loan ACL, matches the ledger event to that exact document ID and CID, and fails closed if the record is missing or its SHA-256 differs.
5. **Audit & Tamper Detection:** `GET /api/ledger/verify` recomputes every `payload_hash`, `prev_hash`, and `hash` from genesis (`seq = 0`). A PostgreSQL `BEFORE UPDATE OR DELETE` trigger blocks mutations on `ledger_events`. `POST /api/ledger/verify` simulates tampering on an in-memory clone for auditor demonstrations without altering persisted rows.

## Data boundaries

| Data | Location | Boundary |
| --- | --- | --- |
| Accounts, sessions, rate limits, products, loans, repayments | Supabase PostgreSQL | Accessed server-side via Drizzle ORM |
| Hash-linked audit trail (`ledger_events`) | Supabase PostgreSQL | Append-only via advisory lock + `prevent_ledger_mutation()` trigger |
| Documents & agreements | Pinata IPFS or centralized PostgreSQL `cas_blobs` | Role/loan ACL and per-document ledger/SHA-256 verification on `GET /api/documents/[cid]` |
| Credit-risk model (`lib/ml/model.json`) | Bundled server artifact | Trained offline via `scripts/ml/train.py` on synthetic data without protected attributes |
| Solidity contract (`contracts/LoanLifecycle.sol`) | Repository / Hardhat | Reference contract tested via `npm run test:contract`; Vercel executes TS equivalent |
