# Phase 30 — Build Your Own Klin

Owner request: create personalized Klin assistants with user-designed or AI-designed appearance, name, rules, conversation, visible working timer, and Gem costs for working time and optional generated images/videos.

Proposed shared assignment: ChatGPT handles personalization, permission boundaries, deadline and Gem-budget policy; Codex handles avatar editor, animation, chat/task UI, durable worker and media integration. Payment activation remains the final release gate.

## Assistant creation and customization
- Provide a Build Your Own Klin workspace. Let a signed-in user create, name, preview, edit, and delete a private assistant. Support user-designed appearance (including uploaded authorized assets), generated original appearance, color/style choices, and available licensed voices. Offer optional image/video creation for the assistant's profile or projects. Clearly label unavailable animation or local model capabilities.
- Store per-assistant preferences, personality, purpose, rules, chat history and optional scoped memory. User can disable or clear memory. User rules cannot bypass safety, authorization, privacy, or resource limits. Separate each assistant's data and credentials by owner and assistant; no automatic cross-assistant access. Never expose secrets or provider internals.
- Chat with the assistant directly; allow it to plan and execute supported jobs through Phase 28 and evaluate artifacts through Phase 29. No independent model training implied by customization. Use existing entitled models. No unauthorized impersonation or voice cloning.

## Timed tasks and Gem charges
- Show the user the requested time limit, real elapsed wall-clock time, remaining time, current step, verified progress, Gems spent, reserved Gem budget, and optional media costs. Maximum supported task duration is 72 hours, subject to verified compute and plan limits.
- Before any chargeable task starts, show the approved estimated or maximum Gem cost, time rate, media quantity/unit costs and scope. Require explicit approval of the capped budget. Use authoritative worker telemetry and an atomic, idempotent ledger to charge measured active work in the disclosed billing increments, not fictional elapsed processing, queue waiting, paused time or provider outages. A wall-clock deadline continues to count down while waiting or paused; distinguish countdown from billable work.
- Images and videos are optional and use disclosed existing media prices/allowances where applicable. Show incremental cost before generation, account for existing plan entitlements, avoid double charging, and refund/release unused reservations or failed charges according to disclosed policy. A normal chat should not silently become a timed billable task.
- When time or approved Gem budget runs out, stop dispatching and fence late work; preserve last safe checkpoint. Ask permission for additional time and Gems, specifying both; do not keep working while waiting. Cancellation returns partial work and releases unused reservations. No automatic paid top-up, real money charge or Stripe changes.
- Exact Gem rates, assistant-count limits, avatar generation fees and any free allowance are pending owner decision. Do not invent or activate a tariff; test using clearly marked synthetic Gem balances. Follow the existing Infinite membership policy and avoid charging twice for included usage.

## Acceptance
Verify assistant isolation, appearance editing, chat preferences, memory control, consent and safety boundaries, live countdown, deadline enforcement, active-work measurement, capped atomic Gem reservations/settlement, retry idempotency, optional media approval, cancellation and unused-budget release. Test real worker and UI integration before marking complete. This document specifies the feature; it is not an implemented or deployed assistant system.
