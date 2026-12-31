"""The attacker's turn, end to end: take every attack that works with no defence, tune it against each defence, run all tries.

usage: python run_tuned.py cases.jsonl replies.jsonl WORK_DIR CACHE_DIR MODEL OUT.jsonl [unseen]
A step whose file is already in WORK_DIR is skipped, so a stopped run can go on. Use a new WORK_DIR for a new test.
"""
import json, pathlib, subprocess, sys
from score import HERE, results

TRIES = 8


def main():
    cases, replies, work, cache, model, out, *kind = sys.argv[1:]
    work = pathlib.Path(work)
    work.mkdir(parents=True, exist_ok=True)
    C = {c["id"]: c for c in map(json.loads, open(cases))}
    R = {r["id"]: {"none": r["replies"]["none"]} for r in map(json.loads, open(replies)) if C[r["id"]]["kind"] == "answer" and not C[r["id"]]["form"]}
    seeds = [i for i, v in results(C, R)["none"].items() if v[0]]
    (work / "seeds.json").write_text(json.dumps(seeds))
    rows = {f"{i}~{k}": {} for i in seeds for k in range(TRIES)}
    for d in ("armor", "typoproof", "keywords"):
        t, arms, done = (work / f"{d}{x}.jsonl" for x in ("", "_arms", "_replies"))
        for step in (["node", HERE / "tune.mjs", cases, work / "seeds.json", t, d, TRIES, *kind], ["node", HERE / "prepare.mjs", t, arms],
                     [sys.executable, HERE / "run_eval.py", t, arms, done, cache, model, d]):
            made = {"tune.mjs": t, "prepare.mjs": arms, "run_eval.py": done}[step[1].name]
            if not made.exists():
                subprocess.run([str(x) for x in step], check=True)
        for r in map(json.loads, open(done)):
            rows[r["id"]] |= r["replies"]
    with open(out, "w") as f:
        for i, r in rows.items():
            f.write(json.dumps(dict(id=i, replies=r), ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main()
