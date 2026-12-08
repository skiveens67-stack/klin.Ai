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
