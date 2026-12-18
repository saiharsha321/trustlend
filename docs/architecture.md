# Architecture

TrustLend is a Next.js web application with server-rendered, role-protected portals and API route handlers. Its data model is PostgreSQL-first; optional evidence files can be pinned to IPFS. The current score, lender decisions, ledger, and smart-contract screens are demonstrations rather than live financial services.

For the full technology map, component inventory, and Mermaid diagrams, see the [architecture diagrams](../.github/modernize/assessment/engines/facts/architecture-diagram.md).

## Request flow

1. A visitor opens the public homepage, signs in, or registers as a borrower or invited lender.
2. Auth route handlers validate requests, apply rate limits, verify credentials, and create or revoke database-backed sessions.
3. Protected pages and APIs look up the session and enforce the user's role on the server. The proxy performs only a fast cookie-presence redirect.
4. The dashboard reads and writes some prototype state in the browser. Loan applications and lender decisions are not persisted by the current UI.
5. Authenticated document routes can pin supported files through Pinata when configured. PostgreSQL stores the CID and file metadata.

## Data boundaries

| Data | Location | Boundary |
| --- | --- | --- |
| Accounts, password hashes, sessions, rate limits | Supabase PostgreSQL | Hosted relational database; accessed server-side through Drizzle |
| Loan and document metadata | Supabase PostgreSQL | Schema exists; the dashboard loan workflow is not fully backed by APIs |
| Optional uploaded file content | IPFS through Pinata | Content-addressed, not private; uploads require explicit configuration |
| Session token | Browser cookie | HTTP-only, SameSite=Lax, Secure in production |
| Identity signing key and service credentials | Deployment environment | Server-only; never expose through `NEXT_PUBLIC_` variables |
| Risk score, ledger, contract state | Demo UI | Sample values only; not a model output or on-chain record |

## Trust and integrity boundaries

- A CID identifies content in IPFS; it is not an access-control mechanism.
- Document retrieval requires authentication and checks borrower ownership, but lender, admin, and auditor access is currently based on knowing the CID; lender-to-loan authorization is not implemented.
- The application does not currently hash uploaded evidence and compare it against an immutable record. The auditor view's pass/fail behavior is simulated.
- A future evidence-integrity workflow could hash a file at intake, anchor the digest in an append-only record, and re-hash it during review. A matching digest confirms byte-level consistency only; it does not prove that the original evidence is truthful.
- No production AI/ML model or deployed smart contract is connected to the app.

## Deployment notes

- Configure the Supabase transaction-pooler URI as `DATABASE_URL`; the PostgreSQL client disables prepared statements for transaction-pooler compatibility.
- Run reviewed Drizzle migrations as a controlled deployment step.
- Configure Pinata and staff-provisioning values only in a server-side secret store.
- Use a trusted reverse proxy that sets `x-real-ip` for IP-based rate limiting.

## Main implementation areas

- `app/` - public, login, signup, role portal, and API routes
- `components/` - authentication, story homepage, and dashboard UI
- `lib/` - authentication, role guards, database access, rate limiting, and HTTP helpers
- `db/` and `drizzle/` - PostgreSQL schema and versioned migrations
- `scripts/` - staff account provisioning
