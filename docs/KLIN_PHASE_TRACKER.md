# Klin implementation and verification tracker

Updated 2026-12-11. The handoff at 26c81ab and the owner brain work are integrated on `chatgpt/klin-owner-brain-preview`. This branch builds as a protected Vercel preview. Hosted account and integration testing is tracked separately from builds and disposable tests. [Handoff](https://github.com/skiveens67-stack/klin.Ai/issues/4) · [Integration checks](https://github.com/skiveens67-stack/klin.Ai/actions/runs/48770412494) · [59-account run](https://github.com/skiveens67-stack/klin.Ai/actions/runs/48770411629)

| Phase | Verified implementation or evidence | Open gate |
|---:|---|---|
| 1. Independent brain | 4,022,468,096 parameters verified from GGUF. Private CPU chat, saved-memory opt-in, and checkpoint-verified Vercel relay. | Under the same current V7 policy, the deployed checkpoint passed 139/204 and the Instruct-2507 candidate passed 146/204. Medium requires 194/204. Hard locked. An isolated hosted two-account memory roundtrip previously passed. The first visible chunk now publishes without waiting on the relay heartbeat. Persistent compute, the intelligence gate and owner acceptance are open. |
| 2. Klino | Provider routing, saved-art isolation, image byte decoding and procedural video QA | Hosted image/edit/video verification and independent creation quality |
| 3. Project builder | Private project routes and version/restore foundation | End-to-end creation, workers, delivery and project QA |
| 4. Developer API | Scoped key and accounting routes with access-control tests | Authenticated issuance, quota, revocation and refund verification |
| 5. Training | Synthetic recovery tests and recorded 4B normalization training and digest | Authorized GPUs, broader supervised training and distributed recovery |
| 6. Capacity | Bounded admission and synthetic capacity tools | Isolated distributed load test. No verified target-scale capacity |
| 7. Chat plugins | Per-chat encrypted GitHub connection and read-only metadata routes. Disposable DB grants and cleanup tested | Isolated hosted credentials and live repository access. Other integrations pending |
| 8. Models | 21 synthetic route plans and one verified runtime identity | Live specialist weights, capability rankings and private selections |
| 9. Domains | Search and quote foundations | Authorized GoDaddy lookup and renewal quote verification |
| 10. Publishing | Vercel private preview workflow in use for Klin | Authorized user project publishing and rollback |
| 11. Banking | Nonpayment foundation | Licensed providers, consent, verification and approval |
| 12. Human verification | Signup remains available without mandatory CAPTCHA | Approved risk-based provider and durable proofs |
| 13. Identity verification | 21+ policy and restricted access gates | Approved identity provider and person-level replay-resistant verification |
| 14. Business Exchange | Listing, auction, moderation and quote foundations | Authenticated nonpayment checks. Settlement held for final phase |
| 15. Groups and family | Group drafts, role/member revocation tested in disposable Postgres. Family foundations | Hosted authenticated group edit and family communication/privacy |
| 16. Shorts | Feed and engagement foundations | Hosted publishing, moderation and ad verification |
| 17. Native apps | Browser installability foundation | Tested iOS and Android artifacts and offline device QA |
| 18. QA testers | 59/59 synthetic accounts authenticated. All 59 browser replies persisted after the harness was repaired to wait for the successful save and rendered reply. Each browser check saved a recording and screenshot. | Hosted creator checks and owner reporting evidence |
| 19. Privacy and recovery | Reauthenticated text/profile export and isolated draft ownership tests | Full archive, retention and recovery session revocation |
| 20. Memberships and Gems | Entitlement and ledger foundations with fixture tests | Reconcile live Gems, avatar/reward usage and approvals |
| 21. Reliability | OTP fixture, media refund reconciliation, hosted preview health and Face Call media cleanup | Owner-session and provider recovery acceptance |
| 22. Research | Existing research foundations | Verified sourced long-task execution and QA |
| 23. Support and appeals | Application routes and permanent media policy tests | Independent moderation reviews, evidence and hosted acceptance |
| 24. Distribution | Procedural file export and web installation foundations | Versioned project downloads and native distribution |
| 25. Release and payments | Private preview branch only | Final release review and owner approval. Real payments held |
| 26. Gives Back | Voting, category rankings and DB isolation tests | Verified charity roster, unique person checks and hosted acceptance. Donations held |
| 27. Voice | Account voice settings, approved-ID routing, budgeted speech streaming, original Voice Design profiles and the shared Face Call character | Seven provider voice IDs and approved capacity, physical iPhone/Safari playback, and hosted QA. Independent voice training remains pending. [Voice setup](klin-voice-face-call.md) |
| 28. Timed tasks and offline | Deadline policy and account-isolated IndexedDB drafts | Persistent jobs, worker leases, verified progress bar and offline encryption/device testing |
| 29. Audience testing | Requirements recorded | Functional creation and revision loop plus identified audience evidence |
| 30. Personal Klin | Requirements recorded | Assistant UI and isolation, timed jobs, approved Gem tariff and safe embeds. White-label payments held |

Hosted nonpayment integrations that require the pending schema still need an authorized isolated Supabase environment. The current read-only inventory found 31 migrations still unmatched after exact and outer-whitespace SHA-256 comparison. Each production launch gate in [Medium completion status](MEDIUM_STAGE_COMPLETION_STATUS.md) remains a separate owner-reviewed record. [Migration inventory](SUPABASE_MIGRATION_RECONCILIATION_2026-11-20.md) · [Model measurements and deployment runbook](klin-owner-brain-lab.md)
