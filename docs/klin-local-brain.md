# Klin Local Brain V1 — isolated prototype
This is the first provider-independent inference client, not a newly trained foundation model. It is intentionally not wired into customer chat or enabled on production.
## Run the first model
- Provision a private Linux machine or use an owned development computer with adequate RAM and disk. A candidate model is Qwen3-4B-GGUF under Apache 2.0. Review the upstream license, download the weights from the official publisher, verify the revision and digest, and retain license notices. No automatic download or third-party inference endpoint.
- Install a reviewed, pinned llama.cpp release on that machine. Run its server with the model file and key file readable only by the service user. Example (substitute real paths):
```sh
llama-server -m /private/models/approved-model.gguf --alias klin-local-v1 --host 127.0.0.1 --port 8080 -c 8192 --api-key-file /private/secrets/brain-key
```
- Set KLIN_LOCAL_BRAIN_ENABLED=true, KLIN_LOCAL_BRAIN_MODEL=klin-local-v1 and KLIN_LOCAL_BRAIN_KEY using an environment secret manager. The key must match the server key file. Never commit credentials.
- Run the isolated synthetic smoke test on the same host. No real user messages, private memory, external providers or tools.
```sh
node --experimental-strip-types scripts/klin-local-brain-smoke.mjs
```
## Release gates
Pass the real-model smoke check, evaluate quality and safety with synthetic conversations, measure tokens/sec, RAM, latency and concurrency, verify licensing and capacity, then design authenticated private network integration for the application. Local loopback cannot connect an unrelated hosted app to this server. The current external provider routes are unchanged; never silently forward local-only messages to them. Do not advertise any verified live capacity until end-to-end load tests pass.
References: https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md and https://huggingface.co/Qwen/Qwen3-4B-GGUF .

## V1–V6 and X1 local series
The isolated runner now supports all 21 Standard, Ultra and Ultra Smart modes. V7 Ultra Safe remains a policy layer, not an additional generative model. The normal chat routes and subscription entitlements are unchanged.
- Configure fifteen local rank slots with independently evaluated model identities and dedicated loopback listener ports in 8080–8099. Use the server environment names KLIN_LOCAL_RANK_{rank}_MODEL, _PORT, _KEY, _SPECIALTY (general, coding, analysis, complex), and _APPROVED. Do not commit real values or set approval until the specific model/license/quality is reviewed. Rank 1 is the highest evaluated rank; no ranking is inferred from an alias.
- V1 through V5 each use the same distinct rank mapping as the existing external registry. V6 Standard/Ultra/Ultra Smart use the top 3/4/5 slots including a lead synthesis call. X1 selects 3/4/5 from the eligible pool by configured specialty and rank. Missing ranks fail closed; no external model fallback.
- Enable KLIN_LOCAL_V_SERIES_ENABLED=true only in the isolated synthetic environment. Call runLocalMode from lib/klin-local-v-series.ts with synthetic:true, an exact mode such as v6-ultra-smart, and a synthetic prompt. All requests have bounded length, output and duration, and the ensemble has a 120-second total time budget. V7 policy text is provided to each model, but is not a verified moderation system.
- Run npm test for mocked model response tests. A successful mock test does not establish inference quality, real throughput, or that weights are installed. Verify all 15 local instances and each mode with real synthetic prompts before connecting authenticated customer traffic.
- Do not expose the local ports publicly, send customer data, connect tools, or change current billing. Fifteen separately configured slots do not imply fifteen trained models exist. Hardware, weights and quality evaluation remain prerequisites.

## Private standalone chat preview

Use the same pinned, keyed loopback llama.cpp server and the same local brain variables as the inference smoke test. Keep the model listener private. Set `KLIN_INDEPENDENT_PREVIEW_ENABLED=true` and run:

```sh
node --experimental-strip-types scripts/klin-independent-preview.mjs
```

This runs the single-model test page at `http://127.0.0.1:3000/`. On an owner-only Codex Cloud HTTP preview for port 3000, set `KLIN_INDEPENDENT_PREVIEW_ORIGIN` to the exact HTTPS origin from the portal configuration, without a trailing slash. This opts in to binding the test page to the portal. Cloud provides tester authentication. Use fictional prompts. The app enforces the configured browser origin and one active request. It streams visible answer text and retains completed turns in tab memory. Stopping or losing a response preserves the draft and earlier turns. This process connects only to the keyed loopback model. It has no Gemini or other hosted inference adapter, database, accounts, billing, web access or tools.

The local client's default timeout is 30 seconds. On the CPU test host, set `KLIN_LOCAL_BRAIN_TIMEOUT_MS=150000` to permit cold prefill of the V7 policy prompt. The client rejects values outside 1,000–180,000 milliseconds. Keep llama.cpp request logging free of prompt contents and disable idle prompt caching for this synthetic preview. Instance memory can still retain model context while processing. This test page uses one pretrained model and does not assign V-series ranks.
