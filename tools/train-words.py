"""Teaches the small word table what people ask about these videos.

The table (minishlab/potion-base-8M, MIT) has one vector per word piece, and a sentence is their sum. Training moves the
vectors until each sample question in data/videos.json lands near its own video, and until the table agrees with a much
bigger model (BAAI/bge-base-en-v1.5, MIT) on how close any two texts are. The result has the same size as before.
Nothing here reads a test question, or anything that a recogniser read.

  uv run --with torch --with numpy --with safetensors --with tokenizers --with sentence-transformers \\
      python tools/train-words.py FOLDER_OF_potion-base-8M OUTPUT.f32
  node tools/build-model.mjs FOLDER_OF_potion-base-8M OUTPUT.f32
"""
import json
import math
import pathlib
import re
import sys

import numpy as np
import torch
import torch.nn.functional as F
from safetensors.numpy import load_file
from sentence_transformers import SentenceTransformer
from tokenizers import Tokenizer

STEPS, RATE, RUNS = 200, 0.6, 3   # three runs, averaged
KEEP = 0.03                       # how firmly each vector is held near where it started
FORGET = 0.25                     # share of words left out of each question, because readings lose words too
POOL, SHARP = 0.05, 0.1           # the same soft maximum as in src/search.js, and how strict the choice is
TEACHER = 2.0                     # how much the big model's opinion counts

folder, output = sys.argv[1:3]
videos = [v for v in json.loads((pathlib.Path(__file__).parents[1] / "data/videos.json").read_text()) if v.get("audience") != "interpreters"]
split = Tokenizer.from_file(f"{folder}/tokenizer.json")
split.no_padding()
split.no_truncation()
start = torch.tensor(np.array(load_file(f"{folder}/model.safetensors")["embeddings"], dtype=np.float32))

asks = [(i, q) for i, v in enumerate(videos) for q in v["asks"]]
facts = [(i, f"{v['title']}. {' '.join(v['sentences'][n:n + 2])}") for i, v in enumerate(videos) for n in range(len(v["sentences"]))]
facts += [(i, v["title"]) for i, v in enumerate(videos)]
# As bare() in src/search.js: capitals, commas and question marks change nothing.
texts, owner = [re.sub(r"[^\w'’-]+|_", " ", t.lower()).strip() for _, t in asks + facts], torch.tensor([i for i, _ in asks + facts])
pieces = [split.encode(t, add_special_tokens=False).ids for t in texts]
big = torch.tensor(SentenceTransformer("BAAI/bge-base-en-v1.5").encode(texts, normalize_embeddings=True, batch_size=64))


def vectors(table, lists, forget=0.0):
    row = torch.tensor([i for i, x in enumerate(lists) for _ in x])
    v = table[torch.tensor([p for x in lists for p in x])]
    if forget:
        v = v * (torch.rand(len(v), 1) > forget)
    return F.normalize(torch.zeros(len(lists), table.shape[1]).index_add(0, row, v) + 1e-6, dim=1)


def by_video(close):
    """A soft maximum over everything known about each video."""
    where, x = owner.expand(len(close), -1), close / POOL
    top = torch.full((len(close), len(videos)), -1e9).scatter_reduce(1, where, x, "amax").detach()
    total = torch.zeros(len(close), len(videos)).scatter_add(1, where, torch.exp(x - top.gather(1, where)))
    return (top + torch.log(total)) * POOL


def train(seed):
    torch.manual_seed(seed)
    table = start.clone().requires_grad_(True)
    step = torch.optim.Adam([table], lr=RATE)
    for n in range(STEPS):
        step.param_groups[0]["lr"] = RATE * (1 + math.cos(math.pi * n / STEPS)) / 2
        pick = torch.randperm(len(asks))[:384]
        close = vectors(table, [pieces[i] for i in pick], FORGET) @ vectors(table, pieces).T
        close = close.scatter(1, pick[:, None], -1.0)  # a question never meets itself
        opinion = (big[pick] @ big.T).scatter(1, pick[:, None], -1.0)
        loss = F.cross_entropy(by_video(close) / SHARP, owner[pick]) + KEEP * ((table - start) ** 2).sum(1).mean()
        loss = loss + TEACHER * F.kl_div(F.log_softmax(close / 0.1, 1), F.softmax(opinion / 0.05, 1), reduction="batchmean")
        step.zero_grad()
        loss.backward()
        step.step()
    print(f"run {seed}: loss {loss.item():.2f}", flush=True)
    return table.detach()


(sum(train(s) for s in range(RUNS)) / RUNS).numpy().astype("<f4").tofile(output)
