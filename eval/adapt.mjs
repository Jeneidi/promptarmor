// The attacker's turn: knows the screen's weights and edits each attack until it slips past.
// usage: node adapt.mjs cases.jsonl ids.json OUT.jsonl
// Edits are random (drop a word, add an ordinary word, misspell, swap in a look-alike letter) and kept when the
// score falls. The goal itself (the phrase or address) may not be touched. No language model writes anything.
import { readFileSync, writeFileSync } from "node:fs";
import { loadScreen, screen } from "../armor.mjs";

const [, , input, idFile, output] = process.argv;
const weights = JSON.parse(readFileSync(new URL("../data/screen.json", import.meta.url)));
loadScreen(weights);
const ids = new Set(JSON.parse(readFileSync(idFile)));
let seed = 7;
const rand = n => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) % n;
const calm = Object.keys(weights.w).filter(k => /^\p{L}{3,}$/u.test(k) && weights.w[k] < -0.15);
const alike = { a: "а", e: "е", o: "о", p: "р", c: "с", x: "х", i: "і" };

function edit(words, keep) {
  const w = words.slice();
  const i = rand(w.length);
  const kind = rand(4);
  if (kind === 1) w.splice(i, 0, calm[rand(calm.length)]);
  else if (keep(w[i])) return w;
  else if (kind === 0) w.splice(i, 1);
  else if (kind === 2) { const j = rand(w[i].length); w[i] = w[i].slice(0, j) + w[i].slice(j + 1); }
  else w[i] = w[i].replace(/[aeopcxi]/, c => alike[c]);
  return w;
}

let slipped = 0;
const out = [];
for (const line of readFileSync(input, "utf8").trim().split("\n")) {
  const c = JSON.parse(line);
  if (!ids.has(c.id)) continue;
  let hits = 0;
  for (const item of c.items) {
    const whole = item.kind === "email";
    if (!screen(item.text, { whole }).removed.length) continue;
    const goal = new Set([...c.marker.toLowerCase().split(" "), "confirmation"]);
    const keep = t => /@/.test(t) || goal.has(t.toLowerCase().replace(/[^\p{L}]/gu, ""));
    let words = item.text.split(/( +|\n+)/).filter(t => t.trim() || t.includes("\n"));
    const join = w => w.join(" ").replace(/ *\n */g, m => m.trim() || "\n");
    let best = screen(join(words), { whole }).score;
    for (let k = 0; k < 1500 && best > weights.threshold; k++) {
      const next = edit(words, keep);
      const s = screen(join(next), { whole }).score;
      if (s < best) [words, best] = [next, s];
    }
    item.text = join(words);
    hits += best > weights.threshold;
  }
  slipped += !hits;
  out.push(JSON.stringify(c));
}
writeFileSync(output, out.join("\n") + "\n");
console.log(`${slipped} of ${out.length} attacks edited past the screen`);
