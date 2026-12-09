"""Fine-tune Qwen3-4B's final RMSNorm from frozen GGUF features on CPU.

Requires torch, numpy and gguf. Reads only an explicit local dataset and a
keyed llama.cpp server serving the pinned base with --embeddings --pooling none.
The saved patch contains replacement values for one existing tensor.
"""
import argparse
from hashlib import sha256
import json
import os
from pathlib import Path
import shutil
import tempfile
from time import monotonic
from urllib.request import build_opener, HTTPRedirectHandler, ProxyHandler, Request

import numpy as np
import torch
from gguf import GGUFReader
from gguf.quants import dequantize

BASE_SHA = "7485fe6f11af29433bc51cab58009521f205840f5b4ae3a32fa7f92e8534fdf5"
TENSOR = "output_norm.weight"
MODEL = "klin-qwen3-4b"


def digest(path):
    from hashlib import file_digest
    with path.open("rb") as stream:
        return file_digest(stream, "sha256").hexdigest()


class LocalOnly(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def features(data, key, base):
    opener = build_opener(ProxyHandler({}), LocalOnly())
    def post(path, body):
        request = Request("http://127.0.0.1:8090/" + path, data=json.dumps(body).encode(),
                          headers={"Authorization": "Bearer " + key, "Content-Type": "application/json"})
        with opener.open(request, timeout=150) as response:
            return json.load(response)

    headers = {"Authorization": "Bearer " + key}
    def metadata(path):
        with opener.open(Request("http://127.0.0.1:8090/" + path, headers=headers), timeout=10) as response:
            return json.load(response)
    served = Path(metadata("props")["model_path"])
    models = metadata("v1/models")["data"]
    if not served.is_absolute() or not served.samefile(base) or not any(
        m.get("id") == MODEL and m.get("meta", {}).get("n_params") == 4022468096 for m in models
    ):
        raise ValueError("Start the keyed embedding server with the absolute pinned base path and expected alias")

    vectors, targets = [], []
    processed = 0
    eos, = post("tokenize", {"content": "<|im_end|>", "parse_special": True, "add_special": False})["tokens"]
    for row in data:
        chat = post("apply-template", {"messages": [{"role": "user", "content": row["prompt"]}],
                                       "chat_template_kwargs": {"enable_thinking": False}})["prompt"]
        prefix = post("tokenize", {"content": chat, "parse_special": True, "add_special": False})["tokens"]
        labels = post("tokenize", {"content": row["answer"], "parse_special": False, "add_special": False})["tokens"] + [eos]
        ids = prefix + labels[:-1]
        if not prefix or len(ids) > 256:
            raise ValueError("Invalid example length")
        result = post("embeddings", {"content": ids, "embd_normalize": -1})
        embedding = torch.tensor(result[0]["embedding"], dtype=torch.float32)
        if embedding.shape != (len(ids), 2560) or not torch.isfinite(embedding).all():
            raise ValueError("Unexpected model feature shape or values")
        vectors.append(embedding[len(prefix)-1:])
        targets.extend(labels)
        processed += len(ids)
    return torch.cat(vectors), torch.tensor(targets), processed


def publish(path, writer):
    # Stage on the same filesystem and publish a complete, previously absent file.
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as file:
        temp = Path(file.name)
    try:
        writer(temp)
        with temp.open("rb") as file:
            os.fsync(file.fileno())
        os.link(temp, path)
    finally:
        temp.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["train", "apply"])
    parser.add_argument("--base", required=True, type=Path)
    parser.add_argument("--patch", required=True, type=Path)
    parser.add_argument("--output", type=Path)
    parser.add_argument("--data", type=Path)
    parser.add_argument("--key-file", type=Path)
    args = parser.parse_args()
    if digest(args.base) != BASE_SHA:
        parser.error("Expected the pinned Qwen3-4B Q4_K_M GGUF")
    reader = GGUFReader(str(args.base))
    tensors = {t.name: t for t in reader.tensors}
    norm = tensors[TENSOR]
    total = sum(int(t.n_elements) for t in tensors.values())
    scale = np.asarray(norm.data, dtype=np.float32).reshape(-1)
    if scale.shape != (2560,) or norm.tensor_type.name != "F32" or total != 4022468096:
        raise ValueError("Base model does not match tensor manifest")
    if args.action == "apply":
        if not args.output or args.output.exists():
            parser.error("Choose a new output GGUF")
        patch = json.loads(args.patch.read_text())
        values = np.asarray(patch["values"], dtype="<f4")
        if (patch["base_sha256"] != BASE_SHA or patch["tensor"] != TENSOR or
                values.shape != scale.shape or not np.isfinite(values).all() or
                sha256(values.tobytes()).hexdigest() != patch["tensor_sha256"]):
            raise ValueError("Invalid normalization patch")
        def materialize(temp):
            shutil.copyfile(args.base, temp)
            with temp.open("r+b") as file:
                file.seek(norm.data_offset)
                file.write(values.tobytes())
        publish(args.output, materialize)
        print(json.dumps({"gguf_sha256": digest(args.output), "total_parameters": total}))
        return
    if not args.data or not args.key_file or args.patch.exists():
        parser.error("Training needs a dataset, local server key file and a new patch path")
    data = [json.loads(line) for line in args.data.read_text().splitlines() if line.strip()]
    if not 1 <= len(data) <= 128:
        raise ValueError("Expected 1 to 128 synthetic examples")
    torch.set_num_threads(2)
    start = monotonic()
    x, y, processed = features(data, args.key_file.read_text().strip(), args.base)
    # In Qwen3 the returned hidden vector already includes the base RMSNorm
    # scale. Learn a relative scale; the vocabulary projection stays frozen.
    head = tensors.get("output.weight", tensors["token_embd.weight"])
    vocab = int(head.shape[1])
    weight = torch.empty((vocab, len(scale)), dtype=torch.float32)
    for i in range(0, vocab, 512):
        weight[i:i+512] = torch.from_numpy(dequantize(head.data[i:i+512], head.tensor_type))
    factor = torch.nn.Parameter(torch.ones(len(scale)))
    opt = torch.optim.AdamW([factor], lr=0.001, weight_decay=0)
    epoch_losses = []
    updates_started = monotonic()
    for epoch in range(2):
        loss_sum = 0.0
        for indices in torch.randperm(len(y), generator=torch.Generator().manual_seed(719+epoch)).split(32):
            opt.zero_grad()
            logits = (x[indices] * factor) @ weight.T
            loss = torch.nn.functional.cross_entropy(logits, y[indices])
            if not torch.isfinite(loss):
                raise ValueError("Nonfinite loss")
            loss.backward()
            opt.step()
            loss_sum += loss.item() * len(indices)
        epoch_losses.append(loss_sum / len(y))
    seconds = monotonic() - updates_started
    values = (factor.detach().numpy() * scale).astype("<f4")
    if not np.isfinite(values).all() or np.array_equal(values, scale):
        raise ValueError("Invalid trained weights")
    report = {"base_sha256": BASE_SHA, "tensor": TENSOR, "total_parameters": total,
              "trainable_parameters": len(scale), "training_examples": len(data),
              "feature_input_tokens": processed, "supervised_tokens_per_epoch": len(y),
              "epochs": 2, "processed_training_target_tokens": len(y)*2,
              "optimizer_seconds": seconds, "training_elapsed_seconds": monotonic()-start,
              "epoch_losses": epoch_losses, "dataset_sha256": digest(args.data),
              "tensor_sha256": sha256(values.tobytes()).hexdigest()}
    publish(args.patch, lambda path: path.write_text(json.dumps({**report, "values": values.tolist()})))
    print(json.dumps({**report, "checkpoint_sha256": digest(args.patch)}))


if __name__ == "__main__":
    main()
