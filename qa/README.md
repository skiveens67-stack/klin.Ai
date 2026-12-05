# Klin QA Lab

This is a **local-only, synthetic** smoke test harness, not a production load test or autonomous repair bot. There are exactly 50 assigned QA roles in accounts.json. Each run creates a fresh local auth identity with a random 256-bit password, signs in, navigates to its assigned page on a phone-size browser, records a video/screenshot and checks HTTP response, unexpected login redirects, browser exceptions and horizontal overflow. It deletes the temporary identity afterwards. A smoke pass does not prove that the assigned feature works. The full interaction assertions for each role are still to be implemented.

## Run requirements

- Run a separate local database with the project's reviewed migrations and local app on 127.0.0.1:3000. The app and runner must use the same **local-only** credentials. Do not put real user data, production secrets, payment API keys, mail keys or paid AI keys into this environment. Use provider mocks and sandbox fixtures for payment/voice/media.
- Install Playwright in the QA environment and its Chromium browser. Run npm ci for Klin's pinned dependencies.
- Set KLIN_QA_LOCAL_ONLY=YES, KLIN_QA_APP_URL=http://127.0.0.1:3000, NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321, and local publishable/anon and service-role keys in the local process environment. Never commit the keys.
- Execute node qa/run-cycle.mjs. Configure a local scheduler to invoke the guarded entrypoint periodically; it skips invocations before the next eligible time.
- Outputs: qa-artifacts/<run-id>/report.json, per-role synthetic screenshots and videos. Do not commit raw recordings, passwords, cookies or private data. Review sanitized reports before sharing.
- Share the sanitized JSON summary in a GitHub issue titled Klin QA report with the build SHA. An automated ChatGPT review can inspect the summary and CI failures; a human must approve release or sensitive changes. No automatic production changes, account privilege grants, live financial transactions, or unbounded fix/retry loops.

The 50 tester labels are stable; assignments rotate between them after every finalized batch. Each batch provisions disposable accounts rather than leaving 50 permanent identities active. No accounts are provisioned merely by committing this script. The QA environment, browser runner and artifact upload are not yet configured in CI.

## Mandatory recording evidence

Recording begins when each QA browser page opens, before account setup and feature navigation. All tabs opened within the test browser context are captured at 390 × 844. The runner closes the context and verifies a nonempty video file for each page, with relative filenames and byte counts in report.json. Missing/incomplete recording marks the test blocked, never passed. Final screenshots are attempted even after failure. These are browser recordings, not microphone/system-audio or OS-wide recordings; backend-only operations are not visible on screen. Only synthetic local sessions are recorded. No credentials or real customer sessions should be included. CI and secure artifact delivery remain to be configured.

## Rotation, rest, and review

The guarded cycle entrypoint requires at least five hours between batch starts and at least 30 minutes after the preceding batch finalizes its local reports and recordings. A longer-running batch delays the next batch rather than overlapping or cutting off recordings. State and the exclusive lock are in the ignored qa-artifacts directory. Failed runner launches also impose the cooldown; the rotation advances only after the runner exits successfully. A successfully finalized batch can contain blocked or failed tests. All 50 workflow assignments shift by one position, so each stable tester label receives a different assignment next cycle and covers all 50 assignments in 50 finalized batches. Reports include tester ID, assigned workflow ID, cycle number, the scripted test prompt, recording evidence and result. Test duration depends on the implemented scenario; currently only page smoke checks are implemented.

There is no independent AI agent in a tester account. Playwright and predefined instructions run the browser checks. The ChatGPT review automation is separate and checks the shared GitHub QA summaries every five hours. AI-driven exploratory testing, secure automated delivery of reports/videos, and a deployed scheduler are not yet implemented. The rest period is currently measured from local batch finalization, not acknowledgment of external delivery, because delivery is not configured.

## V6 Ultra Smart specialist routing

All 50 assignments use the desired Klin V6 Ultra Smart profile with high reasoning effort and a job-specific model class. This is a QA configuration label, not a claim that a standalone model by that name has been provisioned. Every report distinguishes planned tools from actual execution (currently local Playwright smoke tests). See tool-routing.mjs. The existing application has Gemini creative and voice adapters and configurable text brain routing, but successful provider calls are not verified by this manifest.

To enable real specialist testing later, configure separate QA-only provider access, bounded budgets and fixture projects. Canva requires authorized Connect API access for the test identity; Unity requires a separate test Unity project and approved build access. OpenAI reasoning/image models must be selected from models available to the QA account. Keep all provider calls disabled until isolated environment, explicit authorization and spending limits are verified. Never export personal account data to providers, reuse production credentials, publish builds publicly, or bypass provider limits. ChatGPT app plugins do not automatically grant credentials to Klin. Run provider contract tests against local fixtures before approving actual calls.
