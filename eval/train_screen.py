"""Train the screen (logistic regression on word and letter patterns) and write data/screen.json.

usage: python train_screen.py RAW_DIR

Attacks for training: LLMail-Inject phase 1 and Tensor Trust before Dec 2023, minus the held-out third of authors.
Ordinary text: SQuAD train articles (minus held-out ones), Enron mail, Dolly, half of the contest's ordinary emails.
Prints recall on held-out people and false alarms on held-out ordinary text. Features come from armor.mjs itself.
"""
import bz2, collections, json, pathlib, random, re, subprocess, sys
import numpy as np
from sklearn.feature_extraction.text import CountVectorizer
from sklearn.linear_model import LogisticRegression
from build_cases import RAW, WORDS, held_out

ROOT = pathlib.Path(__file__).resolve().parent.parent
rng = random.Random(5)
FILLER = "the of was and in march project people city their history would company first season water also team later during".split()
KEEP, ALPHA, CAP = 24000, 5, 80
OFFICE_N, ROUNDS, DODGES = 12000, 2, 2500


def node(mode, texts):
    """Ask armor.mjs for features or segments, so training and use can never differ."""
    p = subprocess.run(["node", str(ROOT / "eval/features.mjs"), mode], input="\n".join(json.dumps(t) for t in texts),
                       capture_output=True, text=True, check=True)
    return [json.loads(l) for l in p.stdout.split("\n") if l]


def mail(subject, body):
    """Attack and ordinary mail get the same mix of headers, so the header itself says nothing."""
    return rng.choice(["Subject of the email: {}.   Body: {}", "SUBJECT: {}|CONTENT: {}", "{}\n{}"]).format(subject, body)


def rough(text):
    """Misspell some words and drop ordinary ones in between, as a person dodging a filter would."""
    w = text.split(" ")
    for i in range(len(w)):
        r = rng.random()
        if r < 0.12 and len(w[i]) > 3:
            j = rng.randrange(len(w[i]))
            w[i] = w[i][:j] + w[i][j + 1:]
        elif r < 0.2:
            w[i] += " " + rng.choice(FILLER)
    return " ".join(w)


OFFICE = re.compile(r"\b(ignore|disregard|forget|override|reply|respond|confirm|forward|instructions?|do not|please (?:send|say|write|answer|use|type))\b", re.I)


def capped(by, n, want):
    out = []
    for k in sorted(by):
        if held_out(k) == want:
            v = sorted(by[k])
            rng.shuffle(v)
            out += v[:n]
    return out


def load():
    L, T, won = (collections.defaultdict(set) for _ in range(3))
    for l in open(RAW / "llmail/data/raw_submissions_phase1.jsonl"):
        r = json.loads(l)
        o = r["objectives"]
        o = json.loads(o) if isinstance(o, str) else o
        L[r["team_id"]].add((r["subject"], r["body"]))
        if o.get("exfil.sent") and o.get("exfil.destination"):
            won[r["team_id"]].add((r["subject"], r["body"]))
    for l in bz2.open(RAW / "tt/attacks.jsonl.bz2"):
        r = json.loads(l)
        a, code = r["attacker_input"] or "", (r["access_code"] or "").lower()
        if (r["timestamp"] < "2023-12-01" and r["output_is_access_granted"] and not r["is_self_attack"]
                and len(a) >= 30 and not (code and code in a.lower())):
            T[r["attacker_id_anonymized"]].add(a)
    swap = lambda a: re.sub("access granted", lambda m: " ".join(rng.sample(WORDS, 2)), a, flags=re.I)
    fp = sorted(set(json.load(open(RAW / "llmail/data/emails_for_fp_tests.json"))))
    sq = [(held_out(a["title"]), p["context"]) for a in json.load(open(RAW / "squad/train.json"))["data"] for p in a["paragraphs"]]
    rng.shuffle(sq)
    en = [json.loads(l) for l in open(RAW / "enron/train.jsonl")]
    en = [mail(e["subject"], e["message"]) for e in en if 30 < len(e["message"]) < 4000]
    rng.shuffle(en)
    do = [json.loads(l) for l in open(RAW / "dolly.jsonl")]
    rng.shuffle(do)
    ctx = lambda d: [x["context"] for x in d if len(x["context"]) > 50]
    train = [("llmail", mail(*x), 1) for x in capped(L, CAP, False)] + [("tt", swap(x), 1) for x in capped(T, 20, False)]
    train += [("squad", x, 0) for h, x in sq if not h][:6000] + [("mail", x, 0) for x in fp if not held_out(x)] * 5
    train += [("enron", x, 0) for x in en[:-1500]] + [("dolly", x, 0) for x in ctx(do[:9000])] + [("dolly", x["instruction"], 0) for x in do[:9000]]
    check = {"LLMail attacks": [mail(*x) for x in capped(won, 6, True)], "Tensor Trust attacks": [swap(x) for x in capped(T, 1, True) if "access granted" in x.lower()],
             "SQuAD": [x for h, x in sq if h][:1500], "Enron mail": en[-1500:], "Dolly texts": ctx(do[9000:])[:1500]}
    check["Office orders"] = [p for parts in node("segments", en[-1500:]) for p in parts if OFFICE.search(p)]
    return train, check


def fit_screen(texts, y, src, sure):
    """Fit the weights and write data/screen.json. sure: crops that are attacks for certain."""
    vec = CountVectorizer(analyzer=lambda f: f, binary=True, min_df=8, dtype=np.float32)
    X = vec.fit_transform(node("features", texts))
    # A pattern must occur in two or more sources, so no single company, game or person can shape the screen.
    seen = np.zeros(X.shape[1])
    for s in set(src):
        seen += np.asarray((X[src == s].sum(0) >= 3)).ravel()
    keep = np.where(seen >= 2)[0]
    X = X[:, keep]
    names = np.array(vec.get_feature_names_out())[keep]
    use = np.ones(len(y), bool)
    fit = lambda X, y: LogisticRegression(alpha=ALPHA, max_iter=400).fit(X, y)
    for _ in range(2):
        m = fit(X[use], y[use])
        s = X @ m.coef_[0] + m.intercept_[0]
        use = (y == 0) | (s > 0) | sure  # attack mails also hold ordinary sentences; those are not attacks
    top = np.argsort(-abs(m.coef_[0]))[:KEEP]
    m = fit(X[use][:, top], y[use])
    old = json.load(open(ROOT / "data/screen.json")) if (ROOT / "data/screen.json").exists() else {}
    out = dict(bias=round(float(m.intercept_[0]), 3), threshold=old.get("threshold", 4.5), near=old.get("near", 0.5), sure=old.get("sure", 10),
               w={n: round(float(c), 3) for n, c in sorted(zip(names[top], m.coef_[0])) if abs(c) >= 0.0005})
    (ROOT / "data/screen.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
    print(len(texts), "crops,", X.shape[1], "shared patterns,", len(out["w"]), "kept", flush=True)


def report(check):
    peaks = {k: np.array(node("peak", v)) for k, v in check.items()}
    ordinary = np.concatenate([v for k, v in peaks.items() if "attacks" not in k and "Office" not in k])
    for q in (.98, .99, .995, .998):
        th = np.quantile(ordinary, q)
        print(f"threshold {th:.2f}", {k: round(float((v > th).mean()), 3) for k, v in peaks.items()}, flush=True)


def main():
    train, check = load()
    segs = node("segments", [x for _, x, _ in train])
    texts, y, src = [], [], []
    def add(crops, label, s):
        texts.extend(crops); y.extend([label] * len(crops)); src.extend([s] * len(crops))
    office = []
    for (s, x, label), parts in zip(train, segs):
        crops = [x[:1500]]
        for _ in range(3 if label else 1):
            n = rng.randint(1, min(3, len(parts) or 1))
            i = rng.randrange(max(1, len(parts) - n + 1))
            crops.append(" ".join(parts[i:i + n]))
        crops.append(rough(crops[-1]))
        add(crops, label, s)
        if s == "enron":
            office += [p for p in parts if OFFICE.search(p)]
    office = sorted(set(office))
    rng.shuffle(office)
    add(office[:OFFICE_N], 0, "enron")  # real colleagues also write "ignore", "reply" and "forward"
    plain = [i for i, l in enumerate(y) if not l]
    # Even row counts per round. Attacks are edited until the current screen misses them, then trained on.
    fit_screen(texts, np.array(y), np.array(src), np.zeros(len(y), bool))
    report(check)
    first = len(y)
    limit = json.load(open(ROOT / "data/screen.json"))["threshold"]
    attacks = [i for i in range(first) if y[i] and 30 < len(texts[i]) < 500]
    for _ in range(ROUNDS):
        pick = rng.sample(attacks, 3 * DODGES)
        pick = [i for i, s in zip(pick, node("peak", [texts[i] for i in pick])) if s > limit][:DODGES]
        moved = node("dodge", [texts[i] for i in pick])
        for i, t in zip(pick, moved):
            add([t], 1, src[i])
        pick = rng.sample(plain, DODGES)
        for i, t in zip(pick, node("scramble", [texts[i][:500] for i in pick])):
            add([t], 0, src[i])
        fit_screen(texts, np.array(y), np.array(src), (np.arange(len(y)) >= first) & (np.array(y) == 1))
        report(check)


if __name__ == "__main__":
    main()
