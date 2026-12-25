"""How close the readings of our avatar clips come to what was signed, in the two scores that Sign-Speak publishes for real people.

Published for iris.5.gaze, people signing everyday sentences to a webcam: BLEU 53.77, BLEURT 80.3
(https://www.sign-speak.com/introducing-iris). Their sentences are not ours, and they don't say which version of each score
they used, so this shows only the rough size. The last output is in data/reading-quality.txt.

  uv run --with transformers==4.46.3 --with torch --with sentencepiece --with protobuf --with tiktoken --with sacrebleu \\
      --with "bleurt-pytorch @ git+https://github.com/lucadiliello/bleurt-pytorch.git" python tools/reading-quality.py
"""
import json
import pathlib

import sacrebleu
import torch
from bleurt_pytorch import BleurtForSequenceClassification, BleurtTokenizer

DATA = pathlib.Path(__file__).parents[1] / "data"
SETS = {"first test": "heard-iris.5.gaze", "second test": "heard-fresh-iris.5.gaze", "third test": "heard-third-iris.5.gaze",
        "third test, default-male": "heard-third-default-male-iris.5.gaze", "third test, v2-subject-1": "heard-third-v2-subject-1-iris.5.gaze"}
NAME = "lucadiliello/BLEURT-20-D12"
model, split = BleurtForSequenceClassification.from_pretrained(NAME).eval(), BleurtTokenizer.from_pretrained(NAME)

for name, file in SETS.items():
    pairs = [(x["asked"], x["heard"] or "") for x in json.loads((DATA / f"{file}.json").read_text()).values()]
    signed, heard = map(list, zip(*pairs))
    with torch.no_grad():
        close = model(**split(signed, heard, padding="longest", truncation=True, max_length=512, return_tensors="pt")).logits.flatten()
    print(f"{name:26s} {len(pairs):3d} clips   BLEU {sacrebleu.corpus_bleu(heard, [signed]).score:.1f}   BLEURT {100 * close.mean():.1f}")
