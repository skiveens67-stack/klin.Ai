"""Bounded CPU training on original synthetic sequences; no network or customer data."""
import argparse
from contextlib import nullcontext
import hashlib
import json
import math
import os
from pathlib import Path
from tempfile import NamedTemporaryFile
from time import perf_counter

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


def corpus_digest():
    return hashlib.sha256(json.dumps(corpus()).encode()).hexdigest()


def write_checkpoint(path, state, replace=False):
    file = NamedTemporaryFile(dir=path.parent, prefix=".klin-checkpoint-", delete=False)
    temp = Path(file.name)
    try:
        with file:
            torch.save(state, file)
            file.flush()
            os.fsync(file.fileno())
        if replace:
            os.replace(temp, path)
        else:
            os.link(temp, path)
            temp.unlink()
        if hasattr(os, "O_DIRECTORY"):
            directory = os.open(path.parent, os.O_RDONLY | os.O_DIRECTORY)
            try:
                os.fsync(directory)
            finally:
                os.close(directory)
    finally:
        temp.unlink(missing_ok=True)


def read_resume_state(path, model, optimizer, identity, steps):
    if not path.is_file() or path.stat().st_size > 4_000_000:
        raise ValueError("Invalid training checkpoint size")
    state = torch.load(path, map_location="cpu", weights_only=True)
    if state.get("identity") != identity:
        raise ValueError("Training checkpoint identity mismatch")
    step, tokens, seconds = state["step"], state["training_target_tokens"], state["training_seconds"]
    if (type(step) is not int or not 1 <= step <= steps
            or type(tokens) is not int or not step <= tokens <= step * 16 * CONTEXT
            or type(seconds) not in (float, int) or not math.isfinite(seconds) or seconds < 0):
        raise ValueError("Invalid training checkpoint telemetry")
    restore_weights(model, state["state_dict"])
    optimizer.load_state_dict(state["optimizer"])
    torch.set_rng_state(state["rng"])
    return state


def train(steps=150, seed=2026, resume_path=None, checkpoint_interval=25):
    if not 1 <= steps <= 500:
        raise ValueError("Training steps must be 1–500")
    if not 1 <= checkpoint_interval <= 500:
        raise ValueError("Checkpoint interval must be 1–500")
    torch.set_num_threads(2)
    torch.manual_seed(seed)
    torch.use_deterministic_algorithms(True)
    model = Brain()
    training, holdout = corpus()
    before = evaluate(model, holdout)
    optimizer = torch.optim.AdamW(model.parameters(), lr=0.003)
    resumed_step, training_tokens, training_seconds = 0, 0, 0.0
    identity = ["klin-causal-2x48-adamw-v1", str(torch.__version__), seed, corpus_digest()]
    if resume_path is not None and resume_path.exists():
        state = read_resume_state(resume_path, model, optimizer, identity, steps)
        resumed_step = state["step"]
        training_tokens = state["training_target_tokens"]
        training_seconds = state["training_seconds"]
        before = state["before"]
        del state
    for step in range(resumed_step + 1, steps + 1):
        started = perf_counter()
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
        training_tokens += int(y.count_nonzero())
        training_seconds += perf_counter() - started
        if resume_path is not None and (step % checkpoint_interval == 0 or step == steps):
            write_checkpoint(resume_path, {
                "identity": identity, "step": step, "before": before,
                "training_target_tokens": training_tokens, "training_seconds": training_seconds,
                "state_dict": model.state_dict(), "optimizer": optimizer.state_dict(), "rng": torch.get_rng_state(),
            }, replace=True)
    after = evaluate(model, holdout)
    metrics = {"steps": steps, "seed": seed, "training_sequences": len(training),
               "holdout_sequences": len(holdout), "parameters": sum(p.numel() for p in model.parameters()),
               "trainable_parameters": sum(p.numel() for p in model.parameters() if p.requires_grad),
               "training_target_tokens": training_tokens, "training_seconds": training_seconds,
               "resumed_step": resumed_step, "before": before, "after": after, "general_language_verified": False}
    return model, metrics


def save(model, metrics, path):
    path = Path(path)
    payload = {"schema": 1, "architecture": "klin-causal-2x48", "tokens": TOKENS,
               "corpus_sha256": corpus_digest(),
               "state_dict": model.state_dict(), "metrics": metrics}
    write_checkpoint(path, payload)


def load(path):
    # Local, owner-generated checkpoints only. No untrusted downloads.
    path = Path(path)
    if not path.is_file() or path.stat().st_size > 2_000_000:
        raise ValueError("Invalid checkpoint size")
    data = torch.load(path, map_location="cpu", weights_only=True)
    if (data.get("schema") != 1 or data.get("architecture") != "klin-causal-2x48"
            or data.get("tokens") != TOKENS or data.get("corpus_sha256") != corpus_digest()):
        raise ValueError("Checkpoint identity mismatch")
    model = Brain()
    restore_weights(model, data["state_dict"])
    model.eval()
    return model


def restore_weights(model, weights):
    expected = model.state_dict()
    if set(weights) != set(expected) or any(not isinstance(weights[k], torch.Tensor) or weights[k].shape != expected[k].shape or weights[k].dtype != expected[k].dtype or not torch.isfinite(weights[k]).all() for k in expected):
        raise ValueError("Invalid weights")
    model.load_state_dict(weights, strict=True)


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
    parser.add_argument("--resume-state", type=Path, help="Private optimizer checkpoint to restore automatically if present")
    parser.add_argument("--checkpoint-interval", type=int, default=25)
    parser.add_argument("--prefix", default=None)
    args = parser.parse_args()
    torch.set_num_threads(2)
    if args.prefix is not None:
        print(json.dumps({"text": generate(load(args.checkpoint), args.prefix), "general_language_verified": False}))
    else:
        output = Path(args.checkpoint)
        resume = args.resume_state
        if output.exists() or (resume is not None and resume.resolve() == output.resolve()):
            parser.error("The inference checkpoint must be a new file, separate from the training checkpoint")
        lock_file = resume.with_name(resume.name + ".lock") if resume is not None else None
        if lock_file is not None and lock_file.resolve() == output.resolve():
            parser.error("The inference checkpoint cannot be the training lock file")
        if lock_file is not None and os.name != "posix":
            parser.error("Automatic training recovery requires a POSIX host")
        lock = os.fdopen(os.open(lock_file, os.O_RDWR | os.O_CREAT, 0o600), "rb") if lock_file else nullcontext()
        with lock:
            if lock_file is not None:
                import fcntl
                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            model, metrics = train(args.steps, resume_path=resume, checkpoint_interval=args.checkpoint_interval)
            if metrics["after"]["loss"] >= metrics["before"]["loss"]:
                raise RuntimeError("Training did not improve held-out loss")
            save(model, metrics, output)
            reloaded = load(output)
            assert evaluate(reloaded, corpus()[1]) == metrics["after"]
            print(json.dumps(metrics))


if __name__ == "__main__":
    main()
