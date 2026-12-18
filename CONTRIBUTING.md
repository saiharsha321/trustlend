# Contributing

Thanks for helping improve TrustLend. The project is a lending-workflow prototype; contributions must preserve the distinction between implemented behavior and demo-only features.

## Local setup

1. Use Node.js 22 or newer.
2. Run `npm ci`.
3. Copy `.env.example` to `.env.local` and configure a Supabase PostgreSQL connection plus `IDENTITY_SECRET`.
4. Apply migrations with `npm run db:migrate`.
5. Start the app with `npm run dev`.

Do not use real identity, banking, payment, or loan data during development.

## Before opening a pull request

Run:

```powershell
npm run lint
npm run build
npm audit --omit=dev
```

For schema changes, generate and review the SQL migration with `npm run db:generate`. Never use `db:push` as the deployed migration process.

## Change guidelines

- Keep borrower, lender, and staff authorization checks on the server; hiding a UI element is not an access-control boundary.
- Keep secrets server-side and out of commits, logs, screenshots, and client bundles.
- Treat IPFS as public-by-default storage; do not upload sensitive files or imply that a CID provides privacy.
- Clearly mark demo scores, decisions, chain state, and contract behavior as illustrative until those integrations exist.
- Update the relevant documentation when changing routes, data boundaries, environment variables, or production-readiness claims.
- Prefer focused changes and include a reproducible verification summary in the pull request.
