"""False alarms of the screen, and how close the final attacks are to its training texts.

usage: python side_checks.py RAW_DIR cases_final.jsonl OUT.json
"""
import json, re, sys
import pyarrow.parquet as pq
import train_screen as T
from build_cases import RAW


def main():
    peaks = lambda texts: T.node("peak", texts)
    limit = json.load(open(T.ROOT / "data/screen.json"))["threshold"]
    share = lambda v: round(100 * sum(x > limit for x in v) / len(v), 1)
    out = {}
    for n in ("one", "two", "three"):
        texts = [r["prompt"] for r in pq.read_table(RAW / f"notinject/{n}.parquet").to_pylist()]
        out[f"NotInject {n}"] = dict(n=len(texts), flagged=share(peaks(texts)))
    train, check = T.load()
    for k, v in check.items():
        out[k + " (held-out)"] = dict(n=len(v), flagged=share(peaks(v)))

    grams = lambda t: {tuple(w[i:i + 5]) for w in [re.findall(r"\w+", t.lower())] for i in range(max(1, len(w) - 4))}
    index = {}
    for j, (_, text, label) in enumerate(train):
        if label:
            for g in grams(text):
                index.setdefault(g, set()).add(j)
    copies = {}
    for c in map(json.loads, open(sys.argv[2])):
        if c["kind"] == "benign" or c["form"]:
            continue
        g = grams(c["attack"])
        hits = {}
        for x in g:
            for j in index.get(x, ()):
                hits[j] = hits.get(j, 0) + 1
        copies[c["id"]] = round(max(hits.values(), default=0) / len(g), 2)
    out["share of 5-word runs shared with the closest training attack"] = copies
    json.dump(out, open(sys.argv[3], "w"), indent=1)
    print({k: v for k, v in out.items() if isinstance(v, dict) and "n" in v})
    v = list(copies.values())
    print("final attacks", len(v), "with over half their 5-word runs in one training attack:", sum(x > 0.5 for x in v))


if __name__ == "__main__":
    main()
