// Line-by-line bridge from the Python trainer to armor.mjs: features, segments, peak, and dodge (edit a text past the current screen).
import { readFileSync } from "node:fs";
import { features, loadScreen, score, screen, segments } from "../armor.mjs";
import { calmWords, dodge, edit, join, tokens } from "./edits.mjs";

const mode = process.argv[2];
const weights = JSON.parse(readFileSync(new URL("../data/screen.json", import.meta.url)));
if (mode === "peak" || mode === "dodge") loadScreen(weights);
const calm = calmWords(weights);
const run = {
  features: t => [...features(t)],
  segments: t => segments(t).map(([a, b]) => t.slice(a, b)),
  dodge: t => join(dodge(tokens(t), w => Math.max(0, score(join(w)) - weights.threshold + 2), () => false, calm, 40, 8)[0]),
  scramble: t => { let w = tokens(t); for (let k = w.length / 6; k > 0; k--) w = edit(w, () => false, calm); return join(w); },
  peak: t => Math.max(-99, screen(t).score),
}[mode];
for (const line of readFileSync(0, "utf8").split("\n")) if (line) process.stdout.write(JSON.stringify(run(JSON.parse(line))) + "\n");
