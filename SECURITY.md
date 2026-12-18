# Security Policy

TrustLend is a hackathon prototype and must not be used with real customer, identity, banking, payment, or loan data.

## Reporting a vulnerability

Do not disclose a suspected vulnerability in a public issue. If GitHub private vulnerability reporting is enabled for this repository, use it to contact the maintainers. Otherwise, contact the repository owner privately before sharing technical details publicly.

Include the affected component, impact, and steps to reproduce using demo data only. Do not access, modify, or retain other users' data.

## Credential handling

- Never commit `.env.local`, database URLs, Supabase secret keys, Pinata JWTs, signing secrets, or wallet keys.
- If a credential is exposed, revoke or rotate it immediately in its provider dashboard. Do not paste the replacement into an issue or pull request.
- Use server-side environment variables or the deployment platform's secret manager. Never expose a secret with a `NEXT_PUBLIC_` prefix.
- Set a stable, random `IDENTITY_SECRET` of at least 32 characters. Rotating it invalidates existing sessions and unexpired KYC signup attestations.
- Configure `KYC_PDF_TRUSTED_ROOTS` only with public TrustLend demo CA/root certificates. Never put a private signing key in application configuration or upload real identity documents.
- New admin and auditor accounts must be provisioned or rotated with `ADMIN_EMAIL`/`ADMIN_PASSWORD` and `AUDITOR_EMAIL`/`AUDITOR_PASSWORD`. Existing shared-demo staff accounts are preserved by the demo seeder and are not offered as public quick-fill credentials.

## Data handling

IPFS content is not private by default. The current document flow does not encrypt files before pinning. Use synthetic demo documents only. If Pinata is not configured, PostgreSQL local CAS is used and is centralized rather than decentralized.

Document downloads enforce borrower ownership and lender loan-access checks. Admin and auditor roles can retrieve documents. This is prototype authorization and has not been independently security-audited for production use.

KYC PDF verification checks the CMS signature, signed byte coverage, configured TrustLend demo certificate chain, and the synthetic proof marker/name extracted from the PDF. Successful verification issues a five-minute server-signed signup attestation bound to the PDF SHA-256 and holder name; registration validates this attestation server-side. The source PDF is processed in memory and is not retained by this flow. Certificate revocation is not guaranteed to be checked. Never upload real identity documents.

## Scope limitations

The current AI/ML score, evidence-integrity state, smart-contract state, and ledger UI are simulations. The application is not a production credit-decisioning or lending system.
