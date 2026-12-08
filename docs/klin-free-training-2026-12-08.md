# Free CPU training run — 2026-12-08

No purchased compute, external inference, customer data or production activation.
Local PyTorch 2.10.0 CPU, four threads. The new language architecture has
1,099,394 trainable parameters. Original synthetic two-subject contextual QA:
6,144 training, 512 validation, 512 final-test examples, distinct fact
combinations. This is not a general-purpose language model.

| Cumulative optimizer steps | Validation exact answer + EOS |
| --- | --- |
| 0 | 0/512 |
| 50 | 145/512 |
| 300 | 279/512 |
| 700 | 267/512 |
| 1100 | 260/512 |

The 1100-step run presented 35,200 examples with replacement, covering 6,115
distinct training examples. Selected checkpoint: step 300, highest validation
exact answer accuracy. Fresh test after checkpoint selection and reload:
288/512 (56.25%), loss 0.5343200564. Color 91/156, object 96/176, place 101/180.
The 300-step selected checkpoint is distinct from the 1100-step final checkpoint.
Selected checkpoint SHA256 29d6e718d44260a257f11c97263262024d7d4de382ae39275e7950ba7e5550b9.
Final checkpoint SHA256 e2814fffba791d6f2d4fea7dc19cc244953061162bdf33f5733e89ed41884ded.
The training is from scratch, not an expansion of the older 73,510-parameter
checkpoint. The larger model has not demonstrated improved general intelligence.

Klino: continued previous 8,241-parameter denoiser for 240 additional optimizer
steps on 2,880 new synthetic sequences, four frames each. Selected after 200
additional steps using validation seed 88776. On fresh test seed 88777, 64
sequences / 256 frames: noisy input MSE 0.0819120109, prior checkpoint MSE
0.0097783692, selected checkpoint MSE 0.0065780184 (32.73% improvement over
prior checkpoint, 91.97% reduction from noisy input). Reload verified.
Checkpoint SHA256 c2c40a4bea5f3542219720cec7a3810cd5342714f4b4b9d78521108b9b806429.
Across both visual training rounds, 400 optimizer steps were attempted and
4,800 sequences presented; selected weights retain 360 steps total.

The owner-facing downloadable training bundle contains source, reports,
selected and final language checkpoints with optimizer state, and selected
visual weights. The weights are not committed to GitHub or deployed.
Further work: learn subject binding reliably before increasing model size;
expand genuinely diverse licensed training data and independent benchmarks.
No claim of general language quality, learned prompt-based media generation,
live capacity or production readiness. This report records the bounded free
run, not a theoretical maximum achievable with free resources.
