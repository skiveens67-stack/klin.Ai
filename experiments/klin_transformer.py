"""Bounded CPU training on original synthetic sequences; no network or customer data."""
import argparse
import hashlib
import json
import os
from pathlib import Path

import torch
from torch import nn
import torch.nn.functional as F

ALPHABET = " abcdefghijklmnopqrstuvwxyz0123456789:.?\n"
TOKENS = ["<pad>", "<bos>", "<eos>", *ALPHABET]
IDS = {token: i for i, token in enumerate(TOKENS)}
CONTEXT = 48


def corpus():
    colors = ("red", "blue", "green", "gold")
    objects = ("cat", "dog", "bird", "fox", "frog", "leaf", "boat", "kite")
    actions = ("runs", "rests", "moves", "stops")
    train, holdout = [], []
    for c, color in enumerate(colors):
        for o, obj in enumerate(objects):
            for a, action in enumerate(actions):
                text = f"the {color} {obj} {action}."
                (holdout if (c + o + a) % 7 == 0 else train).append(text)
    assert not set(train).intersection(holdout)
    return train, holdout


def encode(text):
    if not isinstance(text, str) or len(text) >= CONTEXT - 1 or any(c not in IDS for c in text):
        raise ValueError("Unsupported text or context length")
    return [1, *[IDS[c] for c in text], 2]


class Brain(nn.Module):
    def __init__(self):
        super().__init__()
        self.embedding = nn.Embedding(len(TOKENS), 48)
        self.position = nn.Embedding(CONTEXT, 48)
        self.layers = nn.ModuleList([
            nn.TransformerEncoderLayer(48, 4, 96, dropout=0, batch_first=True, norm_first=True)
            for _ in range(2)
        ])
        self.norm = nn.LayerNorm(48)
        self.head = nn.Linear(48, len(TOKENS))

    def forward(self, ids):
        length = ids.shape[1]
        x = self.embedding(ids) + self.position(torch.arange(length, device=ids.device))
        mask = torch.triu(torch.ones(length, length, dtype=torch.bool, device=ids.device), diagonal=1)
        for layer in self.layers:
            x = layer(x, src_mask=mask)
        return self.head(self.norm(x))


def batch(texts):
    sequences = [encode(t) for t in texts]
    width = max(map(len, sequences))
    data = torch.tensor([s + [0] * (width - len(s)) for s in sequences], dtype=torch.long)
    return data[:, :-1], data[:, 1:]


def loss(model, x, y):
    return F.cross_entropy(model(x).reshape(-1, len(TOKENS)), y.reshape(-1), ignore_index=0)


@torch.no_grad()
def evaluate(model, texts):
    model.eval()
    x, y = batch(texts)
    logits = model(x)
    valid = y != 0
    return {"loss": float(F.cross_entropy(logits.reshape(-1, len(TOKENS)), y.reshape(-1), ignore_index=0)),
            "token_accuracy": float((logits.argmax(-1)[valid] == y[valid]).float().mean()),
            "tokens": int(valid.sum())}


def train(steps=150, seed=2026):
    if not 1 <= steps <= 500:
        raise ValueError("Training steps must be 1–500")
    torch.set_num_threads(2)
    torch.manual_seed(seed)
    torch.use_deterministic_algorithms(True)
    model = Brain()
    training, holdout = corpus()
    before = evaluate(model, holdout)
    optimizer = torch.optim.AdamW(model.parameters(), lr=0.003)
    for _ in range(steps):
        model.train()
        indices = torch.randint(len(training), (16,)).tolist()
        x, y = batch([training[i] for i in indices])
        optimizer.zero_grad(set_to_none=True)
        error = loss(model, x, y)
        if not torch.isfinite(error):
            raise RuntimeError("Nonfinite loss")
        error.backward()
        nn.utils.clip_grad_norm_(model.parameters(), 1.0)
        optimizer.step()
    after = evaluate(model, holdout)
    metrics = {"steps": steps, "seed": seed, "training_sequences": len(training),
               "holdout_sequences": len(holdout), "parameters": sum(p.numel() for p in model.parameters()),
               "before": before, "after": after, "general_language_verified": False}
    return model, metrics


def save(model, metrics, path):
    path = Path(path)
    payload = {"schema": 1, "architecture": "klin-causal-2x48", "tokens": TOKENS,
               "corpus_sha256": hashlib.sha256(json.dumps(corpus()).encode()).hexdigest(),
               "state_dict": model.state_dict(), "metrics": metrics}
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    try:
        with os.fdopen(fd, "wb") as file:
            torch.save(payload, file)
            file.flush()
            os.fsync(file.fileno())
    except BaseException:
        path.unlink(missing_ok=True)
        raise


def load(path):
    # Local, owner-generated checkpoints only. No untrusted downloads.
    path = Path(path)
    if not path.is_file() or path.stat().st_size > 2_000_000:
        raise ValueError("Invalid checkpoint size")
    data = torch.load(path, map_location="cpu", weights_only=True)
    if (data.get("schema") != 1 or data.get("architecture") != "klin-causal-2x48"
            or data.get("tokens") != TOKENS or data.get("corpus_sha256") != hashlib.sha256(json.dumps(corpus()).encode()).hexdigest()):
        raise ValueError("Checkpoint identity mismatch")
    model = Brain()
    expected = model.state_dict()
    weights = data["state_dict"]
    if set(weights) != set(expected) or any(not isinstance(weights[k], torch.Tensor) or weights[k].shape != expected[k].shape or weights[k].dtype != expected[k].dtype or not torch.isfinite(weights[k]).all() for k in expected):
        raise ValueError("Invalid weights")
    model.load_state_dict(weights, strict=True)
    model.eval()
    return model


@torch.no_grad()
def generate(model, prefix, max_new=24):
    if not 1 <= max_new <= 32:
        raise ValueError("Generation length must be 1–32")
    ids = encode(prefix)[:-1]
    for _ in range(min(max_new, CONTEXT - len(ids))):
        logits = model(torch.tensor([ids]))[0, -1].clone()
        logits[:2] = -torch.inf
        token = int(logits.argmax())
        if token == 2:
            break
        ids.append(token)
    return "".join(TOKENS[i] for i in ids[1:])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--checkpoint", required=True)
    parser.add_argument("--steps", type=int, default=150)
    parser.add_argument("--prefix", default=None)
    args = parser.parse_args()
    torch.set_num_threads(2)
    if args.prefix is not None:
        print(json.dumps({"text": generate(load(args.checkpoint), args.prefix), "general_language_verified": False}))
    else:
        model, metrics = train(args.steps)
        if metrics["after"]["loss"] >= metrics["before"]["loss"]:
            raise RuntimeError("Training did not improve held-out loss")
        save(model, metrics, args.checkpoint)
        reloaded = load(args.checkpoint)
        assert evaluate(reloaded, corpus()[1]) == metrics["after"]
        print(json.dumps(metrics))


if __name__ == "__main__":
    main()
