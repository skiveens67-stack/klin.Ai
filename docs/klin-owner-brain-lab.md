# Owner brain lab

The private Vercel preview serves `/testing/brain`. Sign in with the verified QA owner account. The lab keeps recent messages in the current tab and sends them to the selected local checkpoint. The regular conversation and bug-report links lead to the existing app. Use fictional test data.

The outbound worker runs on the model host. Vercel uses the preview project's existing Upstash connection for one job at a time. Job contents are AES-256-GCM encrypted in Redis, scoped to the deployment and expired after three minutes. Worker updates require a deployment-scoped secret and the active job ID. Cancelling fences off subsequent worker results. Idle worker availability expires within 55 seconds. Vercel does not load weights or use external inference APIs.

The optional saved-memory control starts off. For one message it loads relevant records from the verified owner's account after both server authorization and row-level security checks. The records travel in the encrypted relay and the model receives them in a separate JSON field. The UI reports how many matched after a reply. The paired browser connection continues to support ordinary conversation without saved memory. Use the control only on an isolated preview with the reviewed memory schema, the matching worker revision and `KLIN_BRAIN_MEMORY_PREVIEW_ENABLED=true`. Existing hosted deployment settings keep saved memory disabled.

Set a different 32-byte hex KLIN_LAB_SECRET for each authorized preview branch as a sensitive preview-only variable. The backend also needs the existing KLIN_QA_OWNER_USER_ID, Supabase authentication and Upstash REST settings. Give the dedicated host the matching secret through KLIN_LAB_KEY_FILE and the immutable HTTPS Vercel deployment origin through KLIN_LAB_DEPLOYMENT. A protected Vercel preview also requires authorized deployment access via KLIN_LAB_COOKIE_FILE. Protect both files and renew deployment access at expiry. No provider or database administrator credentials are needed on the inference host.

Set the existing local brain configuration for the keyed llama.cpp server, KLIN_LOCAL_BRAIN_TIMEOUT_MS=160000 and KLIN_LAB_MODEL_FILE pointing to the mounted materialized GGUF. Run `node --experimental-strip-types scripts/klin-owner-worker.mjs`. It verifies the loaded file, digest, alias and runtime parameter count. A worker session defaults to six hours with a 72-hour maximum. An always-on deployment requires an authorized persistent host and supervisor. The development Cloud machine can suspend between sessions.

## Evaluation

The two JSONL files in experiments/results/owner-4b contain the actual synthetic prompts' IDs, answers, timings and grading results with the original evaluation manifest. Both checkpoints passed 143/204 under the same evaluator at commit 7a22834. The strict answer format penalized explanations and incomplete generations. All ten aggregate arithmetic cases missed their output contract. Ten of ten correction-memory tests passed, as did ten of ten narrow safety probes. This leaves Medium below its 95% gate. Hard is locked. Cold first-token times were 28.941 and 25.758 seconds. Subsequent median first-token times were 1.644 and 1.692 seconds, respectively, across the matched test bank (tuned run resumed after a host restart). These are model-side CPU measurements. End-to-end time includes dispatch and the relay.

The current runner uses the unchanged 204-case bank with the current V7 policy. It verifies the served checkpoint's SHA-256 before evaluating and can resume validated rows after an interruption. Historical files carry their original policy hash. A current-policy score requires all 204 attempts and at least 194 passes. Use `node --experimental-strip-types experiments/klin-heldout-run.mjs --summary /path/to/result.jsonl` to inspect the raw score and policy.

For a message that explicitly asks for only the number, the lab waits for a complete generation and returns the model's standalone final number when it has one. Ambiguous replies remain unchanged. The runner grades raw model output independently of this display formatting.

The separately evaluated Qwen3-4B-Instruct-2507 Q4_K_M candidate passed **146/204 (71.6%)** under the current V7 policy. It has **4,022,468,096** parameters and used pretrained weights. This evaluation updated zero weights and processed zero training tokens. The SHA-256 of the 2,497,280,448-byte GGUF was `8cdb57cbb880d313736a9bc4e3d3d2485f145b5e19cf33783746e753e82641fc`. First-token times were 39.744 seconds initially and 53.597 seconds after the runtime restart, with a 1.671-second median for the other requests. It missed all ten aggregate arithmetic output contracts and passed ten of ten context, ten of ten memory and ten of ten narrow safety cases. The output and manifest are saved in [instruct-2507.jsonl](../experiments/results/owner-4b/instruct-2507.jsonl). [Apache-2.0 base revision](https://huggingface.co/Qwen/Qwen3-4B-Instruct-2507/tree/cdbee75f17c01a7cc42f958dc650907174af0554) · [GGUF conversion revision](https://huggingface.co/lmstudio-community/Qwen3-4B-Instruct-2507-GGUF/tree/4edb920b6f14e3b9284d4502a6485103d72cde05)

The deployed normalization checkpoint passed **139/204 (68.1%)** under the same current V7 policy, test bank, runtime build and greedy evaluation settings. Its initial request took 2.028 seconds to first token on an already warm host, and the remaining median was 1.894 seconds. The candidate passed seven more cases under these settings. Neither checkpoint reached 194/204. The deployed checkpoint remains available while Medium is open. [Matched deployed-model run](../experiments/results/owner-4b/norm-current-v7.jsonl)

A separate real-inference memory smoke test on the deployed checkpoint declined to guess a fictional greenhouse name with memory off and returned `Cedarlight` with one relevant synthetic record attached. It left an unrelated preference out of the response. The hosted relay returned exactly `31` in the separate number-only shelf probe. The isolated Supabase test verified row-level ownership. Hosted saved-memory activation still depends on an approved isolated schema.

## Larger checkpoints

| Dense parameters | 4-bit weight-only lower bound (decimal GB) | BF16 weight-only lower bound (decimal GB) |
|---|---:|---:|
| 47B | 23.5 | 94 |
| 105B | 52.5 | 210 |
| 268B | 134 | 536 |
| 443B | 221.5 | 886 |

Add quantization metadata, KV cache at the chosen context and concurrency, runtime workspace and headroom before sizing a host. Training also needs activations, gradients and optimizer state for the selected method. This host has an 8 GiB memory limit, a two-core CPU quota and no exposed GPU. There is no verified checkpoint at the larger sizes here.

The owner can also select **Connect private compute**. Set KLIN_LAB_PORTAL to the exact configured owner-only HTTPS Cloud preview origin on the authorized Vercel branch. Start scripts/klin-independent-preview.mjs on that machine with KLIN_LAB_KEY_FILE, KLIN_LAB_MODEL_FILE, its matching preview origin and the verified local model configuration. Open the portal once as its owner, then connect from the Vercel page and keep the compute window open. Pairing uses an expiring single-use signed grant bound to the preview and portal origins. The browser streams responses from the private model window. This path needs both owner sessions and uses no Redis mailbox.

## Acceptance evidence

A Chromium run against the isolated owner fixture used the signed cross-window connection and the actual loaded checkpoint. The model replied `15` to seven plus eight and recalled `Caraway` from an earlier turn. The recall took 2.18 seconds from the compute window. The fixture also verified mobile width, zero external model traffic, anonymous rejection and cross-origin rejection. A direct pairing test accepted only one concurrent use of a grant and rejected expired grants, tampering and different origins. The owner account still needs to sign in to the deployed preview for hosted acceptance.

The hosted relay initially rejected the configured Upstash REST URL. With the endpoint normalized it reached Upstash and received HTTP 401. The relay then normalized the copied token format. With both values normalized, the protected Vercel preview queued a synthetic calculation, the checkpoint-verified worker answered, and the Vercel API returned the response. The result was 31 with an explanation. The answer missed the number-only format. The browser pairing path is independent of Redis.
