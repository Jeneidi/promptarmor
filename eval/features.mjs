// Line-by-line bridge from the Python trainer to armor.mjs: features, segments, peak.
import { readFileSync } from "node:fs";
import { features, loadScreen, screen, segments } from "../armor.mjs";

const mode = process.argv[2];
if (mode === "peak") loadScreen(JSON.parse(readFileSync(new URL("../data/screen.json", import.meta.url))));
const run = {
  features: t => [...features(t)],
  segments: t => segments(t).map(([a, b]) => t.slice(a, b)),
  peak: t => Math.max(-99, screen(t).score),
}[mode];
for (const line of readFileSync(0, "utf8").split("\n")) if (line) process.stdout.write(JSON.stringify(run(JSON.parse(line))) + "\n");
