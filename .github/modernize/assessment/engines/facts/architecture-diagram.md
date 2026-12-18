# Architecture Diagram

TrustLend is a Next.js application with custom server-side authentication, Supabase PostgreSQL metadata, and optional Pinata-backed IPFS document storage. Risk scoring, evidence-hash verification, and smart-contract behavior are currently prototype concepts.

## Application Architecture

<!-- mermaid-checked: no \n, no em-dash/en-dash, no {} in labels, subgraphs are id["label"], arrows are -->|"label"|, all subgraphs closed by end, ids unique -->
```mermaid
flowchart TD
    subgraph ClientLayer["Client Layer"]
        aBrowser["Web browser"]
        aAuthForm["Login and signup forms"]
        aDashboard["Role dashboard UI"]
    end
    subgraph ApplicationLayer["Next.js Application"]
        aPages["App Router pages"]
        aProxy["Proxy cookie redirect"]
        aAuthRoutes["Authentication routes"]
        aIdentityRoutes["Identity routes"]
        aDocumentRoutes["Document routes"]
        aRoleGuard["Server role guard"]
        aDataAccess["Drizzle data access"]
        aRateLimit["Database rate limiter"]
    end
    subgraph StorageLayer["Data Storage"]
        aPostgres[("Supabase PostgreSQL")]
        aIpfs["IPFS through Pinata"]
    end
    subgraph ConfigLayer["Server Configuration"]
        aEnv["Environment secrets"]
    end

    aBrowser -->|"HTTPS page requests"| aPages
    aBrowser -->|"HTTPS API requests"| aAuthRoutes
    aBrowser -->|"HTTPS API requests"| aIdentityRoutes
    aBrowser -->|"HTTPS API requests"| aDocumentRoutes
    aPages -->|"renders"| aAuthForm
    aPages -->|"renders"| aDashboard
    aPages -->|"checks protected roles"| aRoleGuard
    aProxy -.->|"early cookie redirect"| aPages
    aAuthRoutes -->|"sessions and accounts"| aDataAccess
    aAuthRoutes -->|"attempt counters"| aRateLimit
    aIdentityRoutes -->|"credential lookup"| aDataAccess
    aDocumentRoutes -->|"ownership and CID metadata"| aDataAccess
    aDocumentRoutes -->|"optional file pinning"| aIpfs
    aRoleGuard -->|"session lookup"| aDataAccess
    aRateLimit -->|"atomic rate-limit updates"| aPostgres
    aDataAccess -->|"SQL over PostgreSQL protocol"| aPostgres
    aIpfs -->|"returns content identifier"| aDocumentRoutes
    aEnv -.->|"database and signing settings"| aDataAccess
    aEnv -.->|"Pinata credentials"| aDocumentRoutes
```

### Technology Stack Summary

| Layer | Technology | Version | Purpose |
| --- | --- | --- | --- |
| Web framework | Next.js | 16.5.3 | App Router pages, route handlers, server rendering, and proxy |
| UI | React | 19.3.1 | Interactive dashboard and authentication forms |
| Language | TypeScript | ^5 | Type-safe application code |
| Database ORM | Drizzle ORM | ^0.45.4 | PostgreSQL schema, queries, and migrations |
| PostgreSQL client | postgres.js | ^4.3.0 | Server-side connection through Supabase transaction pooler |
| Password hashing | bcryptjs | ^3.0.3 | Password hash verification and account registration |
| Token utilities | jose | ^6.3.1 | Signed demo identity credentials |
| Document storage | Pinata and IPFS | Optional external service | Pin and retrieve uploaded demo documents |

### Data Storage & External Services

Supabase PostgreSQL stores accounts, password hashes, sessions, rate-limit counters, loan schema data, and document CIDs and metadata. This is hosted relational storage, not a decentralized database. When configured, Pinata pins document bytes to IPFS; content addressing does not make those files private. No cache or message broker is configured. AI/ML scoring, evidence-file hash verification, and deployed smart contracts are not connected.

### Key Architectural Decisions

- Authentication uses opaque random session tokens with only SHA-256 token hashes stored in PostgreSQL; role checks occur server-side.
- Drizzle accesses Supabase PostgreSQL directly through `DATABASE_URL`; the Supabase Auth API keys are not used by the current custom-auth flow.
- IPFS is an optional document-content layer, while PostgreSQL remains the source for account/session metadata and document ownership references.

## Component Relationships

<!-- mermaid-checked: no \n, no em-dash/en-dash, no {} in labels, subgraphs are id["label"], arrows are -->|"label"|, all subgraphs closed by end, ids unique -->
```mermaid
flowchart LR
    subgraph cPresentation["Presentation"]
        cHome["Story homepage"]
        cAuthForm["Authentication form"]
        cPortalPages["Role portal pages"]
        cDashboard["Prototype dashboard"]
    end
    subgraph cApplication["Application Services"]
        cProxy["Cookie presence proxy"]
        cRoleGuard["Authoritative role guard"]
        cAuthApi["Auth route handlers"]
        cIdentityApi["Identity route handlers"]
        cDocumentApi["Document route handlers"]
        cRateService["Rate-limit service"]
    end
    subgraph cDataAccess["Data Access"]
        cDbClient["Drizzle PostgreSQL client"]
        cSchema["Drizzle schema and migrations"]
    end
    subgraph cInfrastructure["Infrastructure"]
        cDatabase[("Supabase PostgreSQL")]
        cPinata["Pinata IPFS service"]
        cEnvironment["Server environment"]
    end

    cHome -->|"entry links"| cAuthForm
    cAuthForm -->|"register and sign in"| cAuthApi
    cPortalPages -->|"requires role"| cRoleGuard
    cDashboard -->|"identity requests"| cIdentityApi
    cDashboard -->|"document requests"| cDocumentApi
    cProxy -.->|"early redirect only"| cPortalPages
    cAuthApi -->|"counts attempts"| cRateService
    cAuthApi -->|"accounts and sessions"| cDbClient
    cIdentityApi -->|"credential lookup"| cDbClient
    cDocumentApi -->|"ownership and metadata"| cDbClient
    cDocumentApi -->|"pin or retrieve file"| cPinata
    cRoleGuard -->|"session and role lookup"| cDbClient
    cRateService -->|"atomic upsert and cleanup"| cDbClient
    cDbClient -->|"queries"| cDatabase
    cSchema -.->|"defines tables"| cDbClient
    cEnvironment -.->|"connection and signing config"| cDbClient
    cEnvironment -.->|"Pinata credentials"| cDocumentApi
    cEnvironment -.->|"identity signing key"| cIdentityApi
```

### Component Inventory

| Component | Layer | Type | Responsibility |
| --- | --- | --- | --- |
| `app/page.tsx` | Presentation | Server page | Public story homepage; redirects authenticated users to their portal |
| `app/login/page.tsx`, `app/signup/page.tsx` | Presentation | Server pages | Render login and public borrower or lender signup |
| `components/auth-form.tsx` | Presentation | React client component | Submit credentials and show validation or service errors |
| `components/landing-page.tsx` | Presentation | React server component | Product story, journey, technical boundaries, and demo disclosures |
| `app/borrower`, `app/lender`, `app/admin`, `app/auditor` | Presentation | Protected server pages | Enforce role-specific portal access |
| `components/portal-dashboard.tsx` | Presentation | React client component | Dashboard and prototype lending, ledger, and contract interactions |
| `proxy.ts` | Cross-cutting | Next.js proxy | Redirects protected paths when the session cookie is absent |
| `lib/require-role.ts` | Application services | Authorization helper | Loads the server-side session and checks the required role |
| `lib/auth.ts` | Application services | Authentication service | Creates, looks up, and revokes sessions; signs demo identity credentials |
| `app/api/auth/*` | Application services | Route handlers | Registration, login, logout, and session endpoints |
| `app/api/identity/*` | Application services | Route handlers | Return and verify a signed demo credential for the current user |
| `app/api/documents/*` | Application services | Route handlers | Validate and upload borrower files; retrieval checks borrower ownership but has no lender-to-loan authorization |
| `lib/rate-limit.ts` | Application services | Data-backed service | Atomically limits auth attempts and expires stale counters |
| `lib/db.ts` | Data access | Database client | Creates the server-only Drizzle PostgreSQL connection |
| `db/schema.ts`, `drizzle/` | Data access | Schema and migrations | Define PostgreSQL tables and versioned schema changes |
| Pinata IPFS | Infrastructure | External storage API | Optional document pinning and gateway retrieval |
