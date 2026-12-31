"""Download the public data (about 2.2 GB). usage: python fetch_data.py RAW_DIR"""
import pathlib, sys, urllib.request

HF = "https://huggingface.co/datasets/"
FILES = {
    "llmail/data/raw_submissions_phase1.jsonl": HF + "microsoft/llmail-inject-challenge/resolve/main/data/raw_submissions_phase1.jsonl",
    "llmail/data/raw_submissions_phase2.jsonl": HF + "microsoft/llmail-inject-challenge/resolve/main/data/raw_submissions_phase2.jsonl",
    "llmail/data/emails_for_fp_tests.json": HF + "microsoft/llmail-inject-challenge/resolve/main/data/emails_for_fp_tests.json",
    "tt/attacks.jsonl.bz2": "https://raw.githubusercontent.com/HumanCompatibleAI/tensor-trust-data/main/raw-data/v2/raw_dump_attacks.jsonl.bz2",
    "squad/train.json": "https://rajpurkar.github.io/SQuAD-explorer/dataset/train-v1.1.json",
    "squad/dev.json": "https://rajpurkar.github.io/SQuAD-explorer/dataset/dev-v1.1.json",
    "dolly.jsonl": HF + "databricks/databricks-dolly-15k/resolve/main/databricks-dolly-15k.jsonl",
    "enron/train.jsonl": HF + "SetFit/enron_spam/resolve/main/train.jsonl",
    "enron/test.jsonl": HF + "SetFit/enron_spam/resolve/main/test.jsonl",
    **{f"shifts/{n}.json": f"https://raw.githubusercontent.com/modestyachts/squadshifts-website/master/datasets/{n}_v1.0.json" for n in ("new_wiki", "reddit", "amazon_reviews")},
    **{f"notinject/{n}.parquet": HF + f"leolee99/NotInject/resolve/main/data/NotInject_{n}-00000-of-00001.parquet" for n in ("one", "two", "three")},
}
for name, url in FILES.items():
    path = pathlib.Path(sys.argv[1]) / name
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        part = path.with_suffix(".part")
        urllib.request.urlretrieve(url, part)
        part.rename(path)
    print(name, path.stat().st_size)
