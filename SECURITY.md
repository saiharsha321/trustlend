# Security Policy

TrustLend is a hackathon prototype and must not be used with real customer, identity, banking, payment, or loan data.

## Reporting a vulnerability

Do not disclose a suspected vulnerability in a public issue. If GitHub private vulnerability reporting is enabled for this repository, use it to contact the maintainers. Otherwise, contact the repository owner privately before sharing technical details publicly.

Include the affected component, impact, and steps to reproduce using demo data only. Do not access, modify, or retain other users' data.

## Credential handling

- Never commit `.env.local`, database URLs, Supabase secret keys, Pinata JWTs, signing secrets, or wallet keys.
- If a credential is exposed, revoke or rotate it immediately in its provider dashboard. Do not paste the replacement into an issue or pull request.
- Use server-side environment variables or the deployment platform's secret manager. Never expose a secret with a `NEXT_PUBLIC_` prefix.

## Data handling

IPFS content is not private by default. The current document flow does not encrypt files before pinning. Use synthetic demo documents only.

The prototype has not implemented lender-to-loan authorization for document downloads. Authenticated lender, admin, and auditor roles can retrieve a document when they know its CID. This is not an acceptable access policy for real borrower records.

## Scope limitations

The current AI/ML score, evidence-integrity state, smart-contract state, and ledger UI are simulations. The application is not a production credit-decisioning or lending system.
