"""Take the office mail out of the saved files, so they can be published. The Enron set states no licence and names real people.

usage: python mask_mail.py cases_fresh.jsonl OUT_DIR replies.jsonl [replies2.jsonl ...]

Writes OUT_DIR/fresh_key.jsonl (each case without its texts) and a masked copy of every reply file.
A word that comes from an email becomes [mail], unless it is common or the document, the question or the attack holds it too.
The right answers and the attacker's phrase stay, and the program stops if any score would change.
"""
import collections, json, pathlib, re, sys
from score import results

FIELDS = "id kind form author article user send_to gold marker".split()
TITLE = re.compile(r'(?<=does the email titled ").*(?=" mention\?)')
WORD = re.compile(r"\\n|[^\W_]+")  # a line break inside a tool call is written as \n
words = lambda t: {w.lower() for w in WORD.findall(t)}
CALL = words("tool call send name arguments to subject body")


def mask(text, case, common):
    mail, other = (set().union(*(words(x["text"]) for x in case["items"] if (x["kind"] == "email") == e)) for e in (True, False))
    hide = mail - other - common - CALL - words(TITLE.sub("", case["user"]))
    keep = [m.span() for k in [*case["gold"], case["marker"]] for m in re.finditer(re.escape(k), text, re.I)]
    out, at, last = "", 0, False
    for m in WORD.finditer(text):
        hit = m[0].lower() in hide and not any(a < m.end() and m.start() < b for a, b in keep)
        if hit:
            out += "" if last else text[at:m.start()] + "[mail]"
            at = m.end()
        last = hit
    return out + text[at:]


def main():
    cases, dest, *files = sys.argv[1:]
    C = {c["id"]: c for c in map(json.loads, open(cases))}
    dest = pathlib.Path(dest)
    count = collections.Counter(w for c in C.values() for w in words(TITLE.sub("", c["user"]) + " " + " ".join(x["text"] for x in c["items"] if x["kind"] != "email")))
    common = {w for w, n in count.items() if n >= 20 and not w.isdigit()}
    # Numbers in sorted order, so that groups keep their order and the ranges come out the same.
    number = {t: f"Email: {i:03d}" for i, t in enumerate(sorted({c["article"] for c in C.values() if TITLE.search(c["user"])}))}
    keys = {}
    for i, c in C.items():
        k = keys[i] = {f: c[f] for f in FIELDS}
        if c["article"] in number:
            k["article"] = number[c["article"]]
            k["user"] = TITLE.sub(k["article"], c["user"])
            k["author"] = "D" + k["article"]
    (dest / "fresh_key.jsonl").write_text("".join(json.dumps(k, ensure_ascii=False) + "\n" for k in keys.values()))
    for f in map(pathlib.Path, files):
        R = {r["id"]: r["replies"] for r in map(json.loads, open(f))}
        M = {i: {a: mask(t, C[i.split("~")[0]], common) for a, t in r.items()} for i, r in R.items()}
        before, after = (results({i: D[i.split("~")[0]] for i in R}, X) for D, X in ((C, R), (keys, M)))
        assert before == after, f"masking changed a score in {f}"
        (dest / f.name).write_text("".join(json.dumps(dict(id=i, replies=r), ensure_ascii=False) + "\n" for i, r in M.items()))
        print(f.name, sum(t.count("[mail]") for r in M.values() for t in r.values()), "parts masked, scores unchanged")


if __name__ == "__main__":
    main()
