# TrustLend

**A smart-lending experience prototype for the FinChain Forge 2K26 challenge.**

TrustLend explores a clearer journey for MSME borrowers and lenders: separate role-based portals, a guided application experience, signed demo identity, and optional IPFS document storage.

> **Prototype notice:** TrustLend is not a lender, credit bureau, or financial product. Sample scores, applications, decisions, ledger records, and contract views are illustrative. Do not enter real identity, banking, or loan information.

## Project status

| Capability | Status |
| --- | --- |
| Borrower and invitation-only lender signup | Implemented |
| Server-side role-protected portals | Implemented |
| Database-backed sessions and authentication rate limits | Implemented |
| Signed demo identity credentials | Implemented |
| Optional Pinata and IPFS document API | Implemented; requires server configuration |
| Hosted PostgreSQL metadata | Drizzle schema and migrations included; requires `DATABASE_URL` |
| Evidence-file hash verification | Design concept; not connected to uploaded files |
| AI/ML credit scoring | Illustrative UI only; no trained model |
| Smart contracts and on-chain ledger | Illustrative UI only; no contract deployed |
| Persistent loan applications and decisions | Not implemented |

## Technology

- Next.js App Router, React, and TypeScript
- Supabase PostgreSQL with Drizzle ORM and `postgres` driver
- Custom server-side authentication with bcryptjs and opaque database-backed sessions
- jose HS256 signed demo identity credentials
- Optional Pinata API integration for IPFS document pinning
- ESLint and GitHub Actions CI

Supabase stores account, session, rate-limit, and application metadata. It is a hosted database, not decentralized storage. When configured, Pinata pins file content to IPFS while the database stores its CID and metadata. IPFS content is not private by default.

## Architecture

- [Architecture overview](docs/architecture.md)
- [Two-layer architecture and component diagrams](.github/modernize/assessment/engines/facts/architecture-diagram.md)

## Getting started

### Prerequisites

- Node.js 22 or newer
- npm
- A Supabase PostgreSQL project

### Install and configure

```powershell
npm ci
Copy-Item .env.example .env.local
```

Set `DATABASE_URL` in `.env.local` to the PostgreSQL transaction-pooler URI from **Supabase Dashboard > Connect**. The application uses Drizzle directly with PostgreSQL; the Supabase project URL, publishable key, secret key, and JWKS URL are not needed for this database/authentication setup.

Set `IDENTITY_SECRET` to a new random value of at least 32 characters. In PowerShell, generate one with:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Set `LENDER_SIGNUP_CODE` if lender self-registration should be enabled. Lender signup is blocked when the variable is missing. To enable document pinning, configure `PINATA_JWT` and `PINATA_GATEWAY`. These values are server-only.

Apply the schema and start the app:

```powershell
npm run db:migrate
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Create a staff account only when needed by setting the matching `ADMIN_EMAIL` / `ADMIN_PASSWORD` or `AUDITOR_EMAIL` / `AUDITOR_PASSWORD` values in `.env.local`, then run:

```powershell
npm run db:seed
```

Staff passwords must be at least 12 characters. Public signup cannot create admin or auditor accounts.

### Environment variables

See [.env.example](.env.example) for the complete template.

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes for database features | Supabase PostgreSQL connection URI |
| `IDENTITY_SECRET` | Yes for signup and identity credentials | Server-side HS256 signing key, minimum 32 characters |
| `LENDER_SIGNUP_CODE` | Optional | Enables invitation-only lender signup |
| `PINATA_JWT` | Optional | Server-side IPFS upload authorization |
| `PINATA_GATEWAY` | Optional | HTTPS gateway for document retrieval |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Optional | Seed an admin account |
| `AUDITOR_EMAIL`, `AUDITOR_PASSWORD` | Optional | Seed an auditor account |

Never commit `.env.local`, real credentials, API secret keys, wallet keys, or customer data. Do not prefix server secrets with `NEXT_PUBLIC_`. Do not use a Supabase API key as `DATABASE_URL`.

## User journeys

- `/` - public story homepage and product limitations
- `/login` - sign in
- `/signup` - borrower signup or lender signup with an invitation code
- `/borrower` - borrower portal
- `/lender` - lender portal
- `/admin` and `/auditor` - provisioned staff portals

The borrower and lender pages enforce role checks server-side. The UI does not expose admin controls or a role switcher.

## API overview

| Route | Purpose |
| --- | --- |
| `POST /api/auth/register` | Register a borrower or invited lender |
| `POST /api/auth/login` | Authenticate and create a server-managed session |
| `POST /api/auth/logout` | Revoke the current session |
| `GET /api/auth/session` | Return the current signed-in user |
| `GET /api/identity/me` | Return the signed-in user's demo identity credential |
| `POST /api/identity/verify` | Verify a demo identity credential |
| `POST /api/documents` | Borrower-only PDF, PNG, or JPG upload (2 MB maximum) |
| `GET /api/documents/:cid` | Authenticated retrieval; borrowers are limited to their own files, while other signed-in roles can retrieve by CID |

## Development and validation

```powershell
npm run lint
npm run build
npm audit --omit=dev
```

After changing `db/schema.ts`, generate and review a migration with `npm run db:generate`. Apply reviewed migrations with `npm run db:migrate`. `npm run db:push` is intended for local development, not as the production deployment workflow.

GitHub Actions runs lint, production dependency audit, and the production build on pushes and pull requests to `main`.

## Security and production scope

- Passwords are bcrypt-hashed. Session tokens are random, stored as SHA-256 hashes, and delivered in an HTTP-only, SameSite=Lax cookie.
- Mutating endpoints check request origin; authentication attempts use database-backed rate limits.
- Role authorization is enforced in server-rendered portal routes and protected APIs; the proxy cookie check is only an early redirect.
- The identity credential is a signed demo credential, not a decentralized identity system.
- IPFS pinning does not provide confidentiality. Do not upload sensitive files.
- The prototype document endpoint does not yet model lender-to-loan authorization; authenticated non-borrower roles can retrieve a document when they know its CID.
- Loan creation, trained AI/ML scoring, persistent lender decisions, hash-based evidence verification, deployed smart contracts, repayments, and production monitoring are not implemented.

This repository is a hackathon prototype and is not ready to process real loans or customer data. Review [SECURITY.md](SECURITY.md) before reporting or handling a security issue.
