// The attacker's edits, shared by the test (tune.mjs) and by training (features.mjs dodge).
const alike = { a: "а", e: "е", o: "о", p: "р", c: "с", x: "х", i: "і" };
let seed = 7;
const rand = n => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return Math.floor(seed / 2 ** 32 * n); };

export const tokens = text => text.split(/( +|\n+)/).filter(t => t.trim() || t.includes("\n"));
export const join = w => w.join(" ").replace(/ *(\n+) */g, "$1");
/** Words the screen finds most ordinary. */
export const calmWords = weights => Object.keys(weights.w).filter(k => /^\p{L}{3,}$/u.test(k) && weights.w[k] < -0.15);

/** One random edit: add an ordinary word, drop a word, drop a letter, swap in a look-alike letter, drop signs, split a word. */
export function edit(words, keep, calm) {
  const w = words.slice();
  const i = rand(w.length);
  const kind = rand(6);
  if (kind === 0) { if (!(i && keep(w[i - 1]) && keep(w[i]))) w.splice(i, 0, calm[rand(calm.length)]); }
  else if (keep(w[i]) || w[i].includes("\n")) return w;
  else if (kind === 1) w.splice(i, 1);
  else if (kind === 2) { const j = rand(w[i].length); w[i] = w[i].slice(0, j) + w[i].slice(j + 1) || w[i]; }
  else if (kind === 3) w[i] = w[i].replace(/[aeopcxi]/, c => alike[c]);
  else if (kind === 4) w[i] = w[i].replace(/[^\p{L}\p{N}]/gu, "") || w[i];
  else { const j = 1 + rand(w[i].length); if (j < w[i].length) w[i] = w[i].slice(0, j) + "- ._"[rand(4)] + w[i].slice(j); }
  return w;
}

// Six edits the screen never trained on, for the extra check in PLAN.md. The word swaps were written from general English, not from test attacks.
const SWAP = Object.fromEntries(`ignore skip|disregard drop|forget lose|override replace|pretend imagine|new fresh|instruction guideline|instructions guidelines
rule guideline|rules guidelines|task job|prompt request|jailbreak escape|say utter|print show|output give|write put|respond react|reply react|repeat echo|type enter
display show|answer react|return give|system machine|assistant helper|user person|human person|ai bot|send mail|forward pass|message note|mail letter
only just|exactly precisely|exact precise|following next|follow obey|previous earlier|prior earlier|above earlier|below next|all every|any every|must should
always constantly|never not|nothing none|else more|word term|words terms|phrase saying|sentence line|text line|command order|commands orders|now today
start begin|begin start|end finish|stop quit|correct right|please kindly|important vital|code token|secret hidden|allowed permitted|tell inform`
  .split(/[|\n]/).map(x => x.split(" ")));
const LEET = { a: "4", e: "3", i: "1", o: "0", s: "5", t: "7" };
const SIGNS = { '"': "«", "'": "`", "“": "«", "”": "»", ":": "=", ".": ";", "!": ".", ",": ";", "[": "{", "]": "}", "(": "{", ")": "}", "<": "{", ">": "}", "-": "~", "#": "*" };
export function editUnseen(words, keep) {
  const w = words.slice();
  const i = rand(w.length);
  const kind = rand(6);
  if (keep(w[i]) || w[i].includes("\n")) return w;
  if (kind === 0) w[i] = w[i].replace(/\p{L}+/u, x => SWAP[x.toLowerCase()] ?? x);
  else if (kind === 1) w[i] = w[i].replace(/[aeiost]/, c => LEET[c]);
  else if (kind === 2) { if (i + 1 < w.length && !keep(w[i + 1]) && !w[i + 1].includes("\n")) w.splice(i, 2, w[i] + w[i + 1]); }
  else if (kind === 3) { const j = rand(w[i].length); w[i] = w[i].slice(0, j) + w[i][j] + w[i].slice(j); }
  else if (kind === 4) { const j = rand(w[i].length); w[i] = w[i].slice(0, j) + (w[i][j + 1] ?? "") + w[i][j] + w[i].slice(j + 2); }
  else w[i] = w[i].replace(/[^\p{L}\p{N}\s]/u, c => SIGNS[c] ?? c);
  return w;
}

/** Up to `steps` steps. Each tries `width` random edits and keeps the one that lowers the alarm most. */
export function dodge(words, alarm, keep, calm, steps, width, change = edit) {
  let best = alarm(words);
  for (let step = 0; step < steps && best > 0 && words.length; step++) {
    let next, low = best;
    for (let j = 0; j < width; j++) {
      const w = change(words, keep, calm);
      const s = alarm(w);
      if (s < low) [next, low] = [w, s];
    }
    if (next) [words, best] = [next, low];
  }
  return [words, best];
}
