# Hard Part 1 — isolated engineering handoff

Status: foundations implemented; release not approved. Medium remains mandatory before Hard integration or activation. This branch must not replace the Medium branch or alter normal Gemini chat.

## Implemented
- klin-hard-planner.mjs: dependency ordering, bounded estimated work, resource conflict checks and result review.
- klin-hard-reasoning.mjs: exact rational arithmetic and explicit-expression correction, approved synthetic in-memory project records, scoped search and revision controls, distinct-checkpoint answer agreement. Agreement does not prove truth. Arithmetic correction does not solve natural-language expression extraction.
- klin-hard-resources.mjs: bounded process-local queue and worker leases, checkpoint byte digest validation, declared training interval reconciliation. Expired workers retain capacity until a trusted supervisor confirms termination. No cluster-wide guarantees or actual training implied.
- klin-hard-execution.mjs: deterministic local allowlisted arithmetic and text integrity execution, dependency failure propagation and cancellation; no arbitrary code, file modification, networking, or live parallel workers.
- klin-hard-coordination.mjs: 21-mode rank planning, at most five concurrent approved loopback calls, duplicate checkpoint rejection, V7 prompt, fail-closed behavior and explicit agreement. Installed model identity must be verified separately. No external fallback.

## Test
Run on Node 22:
`node --experimental-strip-types --test tests/klin-hard-planner.test.mjs tests/klin-hard-foundations.test.mjs`
Dedicated branch CI is restricted to chatgpt/klin-hard-foundation. Earlier isolated runs 48430357014 and 48430473149 succeeded; later commits require their own CI result. Synthetic model responses test routing only.

## Before claiming Part 1 complete
1. Medium passes its independently verified gates; rebase/review against its final branch and rerun full repository CI.
2. Use an authorized persistent trainer with durable checkpoint storage, real token telemetry, exclusive writer leases and approved budgets. Verify actual resume/recovery on that trainer; local report checks do not establish training.
3. Install reviewed model weights, attest identities/digests and benchmark all configured modes with actual inference; evaluate advanced reasoning, self-correction, safety and uncertainty on independent held-out tests. Do not assign ranks from aliases or mock replies.
4. Connect memory to the authorized database only after verified user/project isolation, retention/deletion and injection-resistance tests.
5. Replace process-local admission with reviewed distributed coordination and validate capacity under authorized realistic load; no concurrency target is certified.
6. Integrate with Codex's Hard Part 2 durable creation workers, verify authentication, privacy, cancellation, resource limits and end-to-end behavior. Obtain owner approval before activation.

No production changes, model training, paid resources, new parameter claims or provider removal are authorized by this branch.
