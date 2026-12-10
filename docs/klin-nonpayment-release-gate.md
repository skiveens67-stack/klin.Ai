# Klin release sequencing — payment activation last

Owner decision, December 10, 2026: finish non-payment functionality first. Stripe and payment-related activation belong to the final release phase (25), not the current integration batch. Do not change Stripe credentials, live checkout, billing webhooks, payouts, escrow settlement, bank transfers, donation collections, paid membership activation, or financial ledgers in this batch. Existing functionality is unchanged.

## Current non-payment additions

- Creator Group: owners can share/unshare their own matching draft projects; active viewers read titles/descriptions; active editors can edit those fields using an expected timestamp; pending/denied members cannot read. No project source editing, publication or ownership transfers.
- Charity: historical results from verified stored slates, December 24 cutoff for Christmas (top five per category), December 31 cutoff for annual winners (one per category, ranked by votes with precommitted draw-order tiebreak). No funds move.
- Appeals: appellant can provide more text evidence when requested, with ownership, status and optimistic concurrency checks. Reviewer sees evidence history. No automatic approval/publication.
- Prior integration routes remain gated where dependent on pending hosted schema. Database tests run in disposable PostgreSQL only.

## Remaining non-payment release gates

- Verify a separate hosted development database, deploy reviewed schema there, seed authorized synthetic fixtures, and verify authenticated end-to-end flows.
- Identity verification and stable person-level deduplication: authorized verified provider or alternative approved human process. Never accept self-attested identity or fabricate an attestation.
- Human verification: real approved verifier and abuse protection; do not force previously disabled signup CAPTCHA without owner approval.
- Full Creator Group project editing/co-creation and notifications; Family Hub communication controls and end-to-end checks.
- Chat-specific plugins: authenticated provider actions and exact approval binding; live external access is not enabled by the credential management page alone.
- Full privacy export/recovery and retention checks beyond current text export.
- Charity slate administration/verification, real identity provider, and audited notification/dance delivery. Payment-triggered rewards remain deferred.
- Independent brain, voice engine and distributed capacity are shared work; do not claim validated independent model, trained voice or capacity based on policy tests.
- All remaining security, usability and release tests before production promotion.

Passing unit tests, disposable DB tests and Next.js builds do not establish hosted feature readiness. Do not promote or change production during this batch.
