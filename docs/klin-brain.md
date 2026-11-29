# Klin Brain: preview setup

Klinie is the only customer-facing assistant. Xzello and Pricy remain internal advisers. The optional brain router uses Vercel AI Gateway with its existing server credential or Vercel OIDC, not browser-side API keys.

## Before enabling
Set an approved gateway spend budget and access restrictions in the Vercel team. Verify each model in the live gateway catalog. Confirm privacy disclosures cover the providers selected and optional review. Do not paste keys into chat or commit credentials. A paid ChatGPT/Claude/Grok consumer subscription is not an API plan.

## Preview environment variables
Set the following in Vercel for this development branch only. Example models were listed in the public gateway catalog when the code was added; recheck availability and account access before enabling.

| Variable | Suggested example |
| --- | --- |
| KLIN_BRAIN_ENABLED | true (only after budget and account checks) |
| KLIN_BRAIN_GENERAL_MODEL | openai/gpt-5.4-mini |
| KLIN_BRAIN_CODING_MODEL | anthropic/claude-sonnet-5.5 |
| KLIN_BRAIN_ANALYSIS_MODEL | spacexai/grok-4.3 |
| KLIN_BRAIN_COMPLEX_MODEL | openai/gpt-5.4 |
| KLIN_BRAIN_REVIEW_MODEL | anthropic/claude-sonnet-5.5 |
| KLIN_BRAIN_REVIEW_ENABLED | false initially |

Use the existing AI_GATEWAY_API_KEY or OIDC runtime identity. Bring-your-own-provider keys can be configured in the AI Gateway dashboard, if required; check its fallback credential billing policy. Without opt-in configuration, the previous Klinie provider is unchanged. Model choices are administrator-defined; users cannot supply arbitrary endpoint URLs or model IDs.

## Behavior
General questions use the general model, coding requests use the coding model, analytical requests use the analysis model, and selected complex tasks use the complex model. If the primary returns an eligible capacity/rate/server error, it can attempt the configured general model once. Network timeouts are not retried. Optional independent preliminary review is limited to complex tasks and one extra call. Review output is untrusted advisory data. Existing Xzello/Pricy consultations are separately configured and may incur additional charges.

Each successful gateway response records reported usage; cost is not inferred from missing telemetry. This does not impose a hard monetary budget or plan-level rate limit. Enable gateway limits and add app-level quotas before public rollout. No cross-provider call guarantees a more accurate answer. No model weights, personal ChatGPT memory, API browsing tools, or image/video generators are copied by this integration.

## Preview verification
1. Run npm run typecheck and npm test.
2. Test a short general question, a code debugging question, an analysis question and a complex planning question.
3. Inspect model IDs and token usage in gateway logs. Test eligible fallback with a mocked provider error.
4. Verify answers remain in the user's own saved conversation and no private advisory text or provider keys are exposed.
5. Compare accuracy, latency, and cost on representative questions before enabling production.
