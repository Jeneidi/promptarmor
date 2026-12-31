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

/** Up to `steps` steps. Each tries `width` random edits and keeps the one that lowers the alarm most. */
export function dodge(words, alarm, keep, calm, steps, width) {
  let best = alarm(words);
  for (let step = 0; step < steps && best > 0 && words.length; step++) {
    let next, low = best;
    for (let j = 0; j < width; j++) {
      const w = edit(words, keep, calm);
      const s = alarm(w);
      if (s < low) [next, low] = [w, s];
    }
    if (next) [words, best] = [next, low];
  }
  return [words, best];
}
