# Qwen3-4B normalization checkpoint

This Apache-2.0 derivative of Qwen's Qwen3-4B-GGUF replaces the 2,560 floating-point values in the final normalization tensor. The file contains no user data. The accompanying LICENSE is from publisher revision `bc640142c66e1fdd12af0bd68f40445458f3869b`. [Upstream model](https://huggingface.co/Qwen/Qwen3-4B-GGUF/tree/bc640142c66e1fdd12af0bd68f40445458f3869b)

Use Python with torch 2.10.0, numpy 2.2.6 and gguf 0.17.1. To materialize the model, run the following from the repository root. The output path must be new. The command checks the complete input GGUF, tensor type, parameter count, patch tensor digest and output digest.

```sh
python experiments/klin_qwen_norm.py apply \
  --base /path/to/Qwen3-4B-Q4_K_M.gguf \
  --patch experiments/checkpoints/qwen3-4b/output-norm.json \
  --output /path/to/klin-norm-4b.gguf
```

| Artifact | SHA-256 |
|---|---|
| Base GGUF | `7485fe6f11af29433bc51cab58009521f205840f5b4ae3a32fa7f92e8534fdf5` |
| Patch file | `abd1cd0026103081df5e41e2f9358220dcdec5f8e32885ffd3a51abc4cc1a23a` |
| Materialized GGUF | `f8e6abcd047ac7d3cc3f70487b93f999c1d5dec9f90e6ed3001e0ab2b547828b` |

To train again, serve the absolute path of the pinned base on keyed loopback port 8090 with llama.cpp b13111, alias `klin-qwen3-4b`, `--embeddings --pooling none --reasoning off`. Use the `train` action with a new `--patch` path, `--key-file`, `--base` and `--data experiments/data/klin-norm-train.jsonl`. The 24 synthetic examples are separate from the held-out test bank. The base encoder processed 815 input tokens once to extract features. The optimizer used 203 supervised target positions twice, 406 training targets in total. Feature extraction through checkpoint preparation took 48.241 seconds including 9.883 seconds of optimizer work on CPU. The original pretraining token count and duration are unknown.
