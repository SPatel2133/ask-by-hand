"""Collects tax questions from public sites, word for word, for the second test.

Prints counts only, so whoever runs it doesn't see the questions before they are labelled and scored.
python3 tools/collect-fresh.py OUTPUT.json
"""
import concurrent.futures
import html
import json
import re
import sys
import time
import urllib.parse
import urllib.request

ASKS = re.compile(r"^(how|what|when|where|who|why|which|can|do|does|did|is|are|am|should|will|may|must|if|i|my)\b", re.I)
NOT_TAX = re.compile(r"helpful|feedback|have a question|find what|looking for|this page|language|call or chat|share this", re.I)


def page(url):
    time.sleep(0.3)
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "ask-by-hand-question-collector"}), timeout=25) as r:
        return r.read().decode("utf-8", "replace")


def clean(s):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s))).strip()


def main_part(s):
    m = re.search(r"<main.*?</main>", s, re.S)
    return m.group(0) if m else s


def links(base, s, keep):
    found = {urllib.parse.urljoin(base, html.unescape(h)).split("#")[0].split("?")[0] for h in re.findall(r'<a [^>]*href="([^"]+)"', s)}
    return sorted(u for u in found if re.search(keep, u))


def headings(url):
    try:
        s = main_part(page(url))
    except Exception:
        return url, None
    return url, [clean(h) for h in re.findall(r"<h[1-3][^>]*>(.*?)</h[1-3]>", s, re.S)]


def crawl(urls):
    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        return list(pool.map(headings, urls))


found, report = {}, []


def take(source, pages, whole_titles):
    kept = 0
    for url, heads in pages:
        for h in heads or []:
            question = h.endswith("?") or (whole_titles and ASKS.match(h))
            if question and 3 <= len(h.split()) <= 30 and not NOT_TAX.search(h) and h.lower() not in found:
                found[h.lower()] = {"question": h, "source": source, "page": url}
                kept += 1
    report.append(f"{source}: {len(pages)} pages, {sum(h is None for _, h in pages)} unreadable, {kept} questions")


top = "https://www.usa.gov/taxes"
first = links(top, main_part(page(top)), r"^https://www\.usa\.gov/[a-z0-9-]+$")
second = sorted({u for url in first for u in links(url, main_part(page(url)), r"^https://www\.usa\.gov/[a-z0-9-]*(tax|refund|irs|w-2|w2|1099|eitc|file|earned)[a-z0-9-]*$")} | set(first))
take("usa.gov", crawl(second), True)

# The Consumer Financial Protection Bureau was next on the list, but it refuses scripts (403), so it was left out.
# The Taxpayer Advocate Service loads its topics with JavaScript, so there was nothing to read there either.

# Money Stack Exchange: questions real people typed, most-voted first, CC BY-SA. US only, by tag.
import gzip

for tag in ("income-tax-refund", "amended-tax-return", "estimated-taxes", "gift-tax", "tax-credit", "tax-deduction", "w-2", "self-employment", "irs"):
    url = f"https://api.stackexchange.com/2.3/questions?site=money&tagged=united-states%3B{tag}&sort=votes&order=desc&pagesize=20"
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "ask-by-hand-question-collector", "Accept-Encoding": "gzip"}), timeout=25) as r:
        items = json.loads(gzip.decompress(r.read()))["items"]
    take(f"Money Stack Exchange, {tag}", [(x["link"], [clean(x["title"])]) for x in items], True)
    time.sleep(0.5)

rows = [{"id": f"new-{i}", **x} for i, x in enumerate(found.values(), 1)]
json.dump(rows, open(sys.argv[1], "w"), indent=1, ensure_ascii=False)
print("\n".join(report), f"\n{len(rows)} questions in total")
