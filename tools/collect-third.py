"""Collects questions for the third test. Written, with the rules in THIRD_TEST.md, before any of them was seen.

Two sources that no earlier test used in this way: GooAQ, questions that people typed into Google (Khashabi et al., 2021),
and the newest US tax questions on four Stack Exchange sites. It prints counts only, so whoever runs it reads no question.
uv run --with duckdb python tools/collect-third.py OUTPUT.json FOLDER_FOR_DOWNLOADS [EARLIER.json]

With EARLIER.json it goes on where that draw stopped, for 1,000 more (THIRD_TEST.md, "One extension").
"""
import gzip
import html
import json
import pathlib
import random
import re
import sys
import time
import urllib.request

import duckdb

HERE = pathlib.Path(__file__).parents[1] / "data"
TAX = r"\b(tax|taxes|taxed|taxable|irs|w-?2|w-?4|1040x?|1099|refund|deduction|dependents?|withholding|audit(ed)?)\b"
ELSEWHERE = r"\b(uk|canada|canadian|cra|india|gst|vat|australia|ireland|hmrc|council|property tax|sales tax|road tax|car tax|california|texas|florida|new york|ohio|georgia|illinois|pennsylvania|state tax)\b"
EARLIER = json.loads(pathlib.Path(sys.argv[3]).read_text()) if len(sys.argv) > 3 else []
FROM_GOOGLE, FROM_FORUMS = (800, 200) if EARLIER else (400, 100)
draw = random.Random(20261225)

used = {x["question"].lower().strip(" ?.") for f in ("irs_faq_labels", "irs_ita_labels", "fresh_labels") for x in json.loads((HERE / f"{f}.json").read_text())["items"]}
kept, seen = [], []


def key(q):
    return frozenset(re.sub(r"s$", "", w) for w in re.findall(r"[a-z0-9-]+", q.lower()) if w not in {"the", "a", "an", "is", "do", "does", "i", "my", "you", "your", "to", "for", "of", "on", "in"})


seen += [key(x["question"]) for x in EARLIER]


def take(source, questions, count):
    got = 0
    for q, link in questions:
        k = key(q)
        if got == count or not 4 <= len(q.split()) <= 25 or q.lower().strip(" ?.") in used or any(len(k & s) >= 0.75 * len(k | s) for s in seen):
            continue
        seen.append(k)
        kept.append({"question": q, "source": source, "page": link})
        got += 1
    print(f"{source}: {got} questions")


# The two files are fetched whole: reading them in place takes so many requests that the site asks for a pause.
folder = pathlib.Path(sys.argv[2])
for n in range(2):
    if not (folder / f"{n}.parquet").exists():
        urllib.request.urlretrieve(f"https://huggingface.co/datasets/sentence-transformers/gooaq/resolve/~parquet/pair/train/{n:04}.parquet", folder / f"{n}.parquet")
rows = duckdb.connect().execute(f"""SELECT DISTINCT question FROM read_parquet('{folder}/*.parquet')
    WHERE regexp_matches(lower(question), ?) AND NOT regexp_matches(lower(question), ?)""", [TAX, ELSEWHERE]).fetchall()
google = sorted(q for q, in rows)
print(f"{len(google)} US tax questions in GooAQ, {FROM_GOOGLE} drawn at random")
draw.shuffle(google)
take("GooAQ", [(q, "https://huggingface.co/datasets/sentence-transformers/gooaq") for q in google], FROM_GOOGLE)

forums = []
for site, tags in (("money", "united-states;taxes"), ("law", "united-states;tax-law"), ("expatriates", "usa;taxes"), ("freelancing", "taxes")):
    for page in (1, 2):
        url = f"https://api.stackexchange.com/2.3/questions?site={site}&tagged={tags.replace(';', '%3B')}&sort=creation&order=desc&pagesize=100&page={page}"
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "ask-by-hand-question-collector", "Accept-Encoding": "gzip"}), timeout=30) as r:
            forums += [(html.unescape(x["title"]), x["link"]) for x in json.loads(gzip.decompress(r.read()))["items"]]
        time.sleep(0.5)
draw.shuffle(forums)
take("Stack Exchange", forums, FROM_FORUMS)

draw.shuffle(kept)
json.dump([{"id": f"third-{n}", **x} for n, x in enumerate(kept, len(EARLIER) + 1)], open(sys.argv[1], "w"), indent=1, ensure_ascii=False)
print(f"{len(kept)} questions in total")
