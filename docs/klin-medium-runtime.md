# Klin medium-stage local development runtime

The local tools now produce real files and can reopen saved trained weights. This is not a release of a general-purpose foundation model. No production routes, billing changes, customer-data training, model downloads or external inference are enabled.

## JavaScript runtime (Node 22)
Run from the repository root. Output files must not already exist.
```sh
node --experimental-strip-types scripts/klin-medium.mjs train ./model.json
node --experimental-strip-types scripts/klin-medium.mjs classify ./model.json "debug javascript"
node --experimental-strip-types scripts/klin-medium.mjs generate ./model.json "the "
node --experimental-strip-types scripts/klin-medium.mjs run v6-ultra-smart "calculate: (2+3)*4"
node --experimental-strip-types scripts/klin-medium.mjs render orb png 7 ./orb.png
node --experimental-strip-types scripts/klin-medium.mjs render wave apng 7 ./wave.apng
node --experimental-strip-types scripts/klin-medium.mjs render wave mp4 7 ./wave.mp4
```
The CLI supports all 21 configured modes for bounded deterministic tasks and procedural rendering. The modes share the same experimental weights. Unknown language requests abstain. APNG exports an animated image. The optional MP4 export uses a local FFmpeg installation with libx264 and encodes the same 24 procedural frames at 8 frames per second. Klino's analytic renderer generates the frames. The CPU classifier and character bigram are small synthetic experiments. The checkpoint checksum detects accidental modification.

## Contextual transformer trainer (separate Python CPU environment)
Use a reviewed Python environment with PyTorch 2.10.0 CPU (the tested version); no installation or downloads are automated. The trainer uses only its built-in original synthetic corpus.
```sh
python experiments/klin_transformer.py --checkpoint ./brain.pt --steps 150
python experiments/klin_transformer.py --checkpoint ./brain.pt --prefix "the blue "
```
The two-layer, four-head causal transformer has 44,588 parameters and a 48-token character context. In the local CPU test, the 111 training sequences and 17 held-out sequences yielded next-token accuracy of 3.76% before and 85.55% after 150 steps; loss 3.9648 to 0.2874. The saved checkpoint reloaded with identical holdout metrics and the prefix example generated "the blue dog runs." These are narrow synthetic results, not evidence of general-language quality. The checkpoint is local, not deployed or committed to the repository. Load only owner-generated checkpoints.

On a POSIX host, use a private optimizer checkpoint to resume the CPU experiment after an interruption:

```sh
python experiments/klin_transformer.py --checkpoint ./brain.pt --steps 100 \
  --resume-state ./brain-training.pt --checkpoint-interval 5
```

After interruption, repeat the command with the same resume path and training target. To extend a completed experiment, choose a new inference checkpoint filename and a higher total step target. The optimizer checkpoint records weights, optimizer state, RNG state, and the last complete step. The trainer rejects mismatched corpus, runtime or seed and prevents simultaneous CLI writers to the same checkpoint. Store both files in a private directory. The reported training target tokens and timed step work belong to the recovered run and exclude work discarded after the last checkpoint.

A PyTorch 2.10.0 CPU test killed the trainer after step 5, recovered it to step 100 and matched every model tensor against an uninterrupted control. The recovered model had 44,588 total and trainable parameters, processed 32,584 committed non-padding training target tokens, and spent 0.726 seconds in committed training steps. Tests also rejected a truncated checkpoint and a second writer and preserved an existing inference output. These measurements apply to the synthetic CPU experiment. The 4B candidate has separate inference evidence and still needs an authorized training run.

## Verification and remaining release gates
- Run npm test: checkpoint round trip, corruption rejection, byte-level PNG/APNG decoding and CLI subprocess checks.
- Independently verify all real local model weights, model licenses, rank mapping, inference quality, safety, hardware and end-to-end capacity. A passing fixture or build does not verify general intelligence.
- Before enabling customer-facing memory, verify actual authentication, concurrent quotas and user-controlled retrieval/deletion in an isolated database and apply a reviewed migration. The current preview feature remains disabled.
- Large licensed language datasets, learned visual model training, general image/video output, full 21-mode model integration, and authenticated production rollout remain incomplete. Do not represent these as production-ready.
