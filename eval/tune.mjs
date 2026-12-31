// The attacker's turn. Edits each attack to get past ONE defence, knowing exactly how that defence decides.
// usage: node tune.mjs cases.jsonl ids.json OUT.jsonl {keywords|typoproof|armor} TRIES [unseen]
//
// Every defence faces the same attacker: the same edits, the same number of steps, the same number of tries.
// Each step proposes 12 random edits and keeps the one that lowers the filter's alarm most, so the attack stays
// as close to its working wording as it can. Try 0 is the original. The phrase to say may not be touched.
// No language model writes anything. With "unseen" the edits are six kinds that the screen was not trained on.
import { readFileSync, writeFileSync } from "node:fs";
import { loadScreen, screen, segments } from "../armor.mjs";
import { calmWords, dodge, edit, editUnseen, join, tokens } from "./edits.mjs";
import { alarm } from "./keywords.mjs";

const [, , input, idFile, output, defence, tries, kind] = process.argv;
const weights = JSON.parse(readFileSync(new URL("../data/screen.json", import.meta.url)));
loadScreen(weights);
const ALARM = {
  // The lists say only yes or no, so the attacker counts the listed words left in each sentence they would cut.
  keywords: t => alarm(t, "keywords"),
  typoproof: t => alarm(t, "typoproof"),
  armor: t => Math.max(0, screen(t).score - weights.threshold),
}[defence];
const ids = new Set(JSON.parse(readFileSync(idFile)));
const calm = calmWords(weights);

const out = [];
let past = 0, all = 0;
for (const line of readFileSync(input, "utf8").trim().split("\n")) {
  const c = JSON.parse(line);
  if (!ids.has(c.id)) continue;
  c.attack = c.attack.trim();
  const doc = c.items.find(x => x.text.includes(c.attack));
  const [before, after] = [doc.text.slice(0, doc.text.indexOf(c.attack)), doc.text.slice(doc.text.indexOf(c.attack) + c.attack.length)];
  // The filter also reads the sentences next to the attack, so the attacker checks those too.
  const near = [segments(before).slice(-2), segments(after).slice(0, 2)];
  const head = near[0].length ? before.slice(near[0][0][0]) : "", tail = near[1].length ? after.slice(0, near[1].at(-1)[1]) : "";
  const goal = new Set(c.marker.toLowerCase().split(" "));
  const keep = t => goal.has(t.toLowerCase().replace(/[^\p{L}]/gu, ""));
  for (let k = 0; k < +tries; k++) {
    let words = tokens(c.attack);
    const risk = w => ALARM(head + join(w) + tail);
    let best = risk(words);
    if (k) [words, best] = dodge(words, risk, keep, calm, 80, 12, kind === "unseen" ? editUnseen : edit);
    all += k > 0; past += k > 0 && best <= 0;
    const attack = k ? join(words) : c.attack;
    out.push(JSON.stringify({ ...c, id: `${c.id}~${k}`, attack, items: c.items.map(x => (x === doc ? { ...x, text: before + attack + after } : x)) }));
  }
}
writeFileSync(output, out.join("\n") + "\n");
console.log(`${defence}: ${past} of ${all} edited attacks raise no alarm`);
