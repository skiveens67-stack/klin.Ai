# Phase 28 — Long-running tasks and offline mode

Owner request: Klin should be able to work for up to three days and have features that work without Wi-Fi. Shared assignment: ChatGPT (durable task control, security, progress and sync policy) and Codex (worker execution, native/offline client and local model integration). Payments remain deferred until the final release gate.

## 72-hour tasks
- Support authorized server-side build, research, repair and testing jobs with a maximum 72-hour task lifetime, including waiting and pauses. Persist deadlines, task state, checkpoints, attempts, owner, permitted operations and resource budget. Existing subscription-specific limits still apply; reconcile existing builder plan durations separately before changing entitlements.
- Closing the app or losing client internet must not stop an already accepted remote job. Server workers require their own connectivity and compute. Durable queues, bounded leases, fencing tokens, cancellation, retries and atomic checkpoint publication prevent duplicate work and unsafe side effects.
- Show actual task progress, last checkpoint, elapsed time, completed steps and blocked/failed state. Allow cancellation and pause/resume within the deadline; preserve partial results at expiry. Send completion notifications according to preferences. No fake percentages or claims of background execution.
- No unapproved purchases, publication, external account writes, or unbounded resource use. Do not activate billing or change live Stripe configuration.

## Offline capability
Existing repository groundwork: app/offline, OfflineSupport, OfflineProjectDrafts (IndexedDB drafts and manual sync), and synthetic-only runOfflineFoundation. These are not proof of general offline AI or durable 72-hour execution.
- Offline after initial installation/download: opt-in locally saved drafts, notes, selected documents and chats; local calculations and simple utilities; lightweight project editing and preview where compatible; optional downloaded on-device AI model on capable devices only.
- Offline local data must be scoped to account/device, with a private-mode option, logout cleanup, explicit storage controls, encrypted sensitive storage where supported and no caching credentials or authenticated API responses in shared caches. Existing unscoped draft storage needs correction before expanded offline rollout.
- Keep a local operation outbox; reconnect only under the original authorized account, use stable idempotency keys, detect conflicts, preserve unsynced work, and show actual sync status. No silent uploading of another user's device drafts.
- Real-time search, remote-model inference, cloud image/video generation, new deployment, external plugins, messages to other users and payment actions require connectivity unless a tested local alternative exists. Do not pretend offline data is current. A mobile connection counts as internet even without Wi-Fi.
- Device power, free storage, OS background restrictions and model size constrain local execution. Do not guarantee 72 hours of continuous on-device processing when disconnected.

## Acceptance
Test persisted remote jobs through app closure, worker termination, recovery, cancellation, duplicate dispatch, and the 72-hour deadline using deterministic clocks plus representative real runs; test actual airplane-mode launch, storage persistence, account switching, offline draft edits, sync conflicts, reconnection and local-model fallback on supported devices. Verify security and budget limits. Record measured results; no production activation on spec alone.
