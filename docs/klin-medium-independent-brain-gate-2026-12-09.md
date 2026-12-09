# Medium independent-brain gate — 2026-12-09
Status: BLOCKED. Do not advance to Hard or disable Gemini in the regular application.

The conversation-context regression commit 4e091554e097a999afd2453be6727c27052944cd passed Klin Backend CI (run 48313786786). This establishes software regression coverage, not general model capability.

## Actual local diagnostic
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
