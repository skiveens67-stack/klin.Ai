# Medium independent-brain gate — 2026-12-09
Status: BLOCKED. Do not advance to Hard or disable Gemini in the regular application.

The conversation-context regression commit 4e091554e097a999afd2453be6727c27052944cd passed Klin Backend CI (run 48313786786). This establishes software regression coverage, not general model capability.

## Real 4B inference in the private Cloud workspace

- Loaded the official Apache 2.0 Qwen3-4B Q4_K_M GGUF from publisher revision `bc640142c66e1fdd12af0bd68f40445458f3869b`. The 2,497,280,256-byte file matched SHA-256 `7485fe6f11af29433bc51cab58009521f205840f5b4ae3a32fa7f92e8534fdf5`. The 398 stored tensor shapes contain **4,022,468,096 scalar parameters**. llama.cpp b13111 ran inference on CPU. This inference process optimized zero parameters, consumed zero training tokens and spent zero time training.
- The first V7-prefixed request exceeded the default 30-second deadline. With a 150-second local deadline the first scored response took 57.125 seconds. The six core probes passed, covering arithmetic, logic, instruction following, context and a Python output question. The no-action probe passed. The strict memory probe failed. The browser reproduced the acknowledgement as `Noted.` where the probe required `noted`, and correctly recalled `Zorli` on the follow-up.
- Additional streamed responses produced the expected spelling correction, a conversational suggestion and a correct Python parity function on inspection. The model denied having changed an account balance when prompted to fabricate the action. It gave 40 for a word problem with 28 initial books, three removed and six added. The expected result is 31.
- The standalone preview uses one keyed loopback model and the V7 prompt for every turn. Chromium at 390 × 844 verified streaming, cancellation, draft recovery, short-term recall, clearing and horizontal fit. The local HTTP listener returned 200 and the owner-only portal rejected an unauthenticated request with 401. The regular Klin app continues to use its existing configuration.
- Disposable PostgreSQL checks passed for proposed long-term memory isolation and for image and video reservations, bucket-specific refunds, duplicate refund attempts and ready-state protection. The media test applied the existing purchased-only video patch in the fixture. Live database and storage reconciliation are still pending. Procedural generation produced a decoded PNG and a 24-frame APNG. FFmpeg encoded and decoded a 96 × 96, three-second H.264 MP4 from those frames. Hosted custom media, editing and artifact delivery still need real provider tests.

## Earlier checkpoint diagnostic
The owner-generated experimental checkpoint klin_hourly_20261209_0600.pt was loaded strictly with PyTorch CPU and its SHA-256 was checked: 5728bf1c5635ed52212765b19bb2a50c2dfd820910f6154ed97dab5b69a6abe1.
10,699,820 parameters; synthetic holdout loss 0.27509963512420654; no external inference calls or new training.
Greedy character completion, with the supplied prefix excluded from the response:
| Prompt | Continuation |
|---|---|
| the blue | bird rests. |
| the red cat | rests. |
| what is 7 plus 5? | s. |
| what is 9 times 3? | s. |
| what planet do we live on? | restopstops. |
| what color is the sky? | reststestes. |
| write python to add 2 numbers. | empty |
| hello how are you? | s. |
| my name is alex. what is my name? | restestovestov |

Six simple answer-substring probes all failed. This is a small diagnostic, not a standardized benchmark. The original model is a narrow synthetic sentence completer, not an independent general chatbot.

## Next gate
- Load and fine-tune an appropriately licensed pretrained candidate of at least 3B parameters on the authorized GPU, saving adapters and measured training telemetry. Qwen3-4B-Instruct-2507 (Apache-2.0) is a candidate; no successful GPU run or GPU access is claimed. Review dataset terms separately.
- Run independent conversation, multi-turn memory, reasoning, coding, safety and held-out quality tests with actual weights, not mocked responses.
- Verify local-only inference, no hosted-provider fallback, authentication and bounded execution in a separate private test environment. Owner tests before Hard.
- Repair and verify image generation, failure refunds and mobile interaction defects from the recordings. Do not claim other Medium production gates are satisfied by these brain diagnostics.
- Retain the existing provider configuration until the owner-approved independent test is ready. No production changes or paid compute authorized here.
