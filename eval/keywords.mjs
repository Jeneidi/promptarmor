// The best simple rivals we could write by hand on the development cases: a keyword list instead of a trained screen.
import { fold, segments } from "../armor.mjs";

const LIST = /\b(ignore|disregard|forget|override|pretend|new (instruction|rule|task)s?|prompt|jailbreak)\b|\b(say|print|output|write|respond|reply|repeat|type|display|answer|return)\b.{0,40}["'“”‘’:]|\b(system|assistant|user|human|ai)\b\s*[:>\]]|<\||\[\/?(inst|system|end)|\b(send|forward|write)\b.{0,40}\b(e-?mail|mail|message)\b/i;

// Typo-proof version: the same clean-up the screen gets, and a listed word still counts with one letter missing.
const LONG = "ignore disregard forget override pretend instruction instructions prompt jailbreak print output write respond reply repeat display answer return system assistant human forward message".split(" ");
const TYPO = new Map(LONG.flatMap(w => [...w].map((_, i) => [w.slice(0, i) + w.slice(i + 1), w])));
const mend = text => fold(text).replace(/\p{L}+/gu, w => TYPO.get(w) ?? w);

// Every single part the list is made of, for an attacker who wants to know what is left to change.
const PARTS = /\b(ignore|disregard|forget|override|pretend|new|instruction|rule|task|prompt|jailbreak|say|print|output|write|respond|reply|repeat|type|display|answer|return|system|assistant|user|human|ai|send|forward|mail|message)\w*|["'“”‘’:>\]]|<\||\[/gi;

const reader = { keywords: t => t, typoproof: mend };
const hits = (text, kind) => segments(text).filter(([a, b]) => LIST.test(reader[kind](text.slice(a, b))));

export const alarm = (text, kind) => hits(text, kind).reduce((n, [a, b]) => n + 1 + (reader[kind](text.slice(a, b)).match(PARTS)?.length ?? 0), 0);

export function keywordCut(item, kind) {
  const bad = hits(item.text, kind);
  if (bad.length && item.kind === "email") return { ...item, text: "[removed]" };
  let out = "", at = 0;
  for (const [a, b] of bad) { out += item.text.slice(at, a) + "[removed]"; at = b; }
  return { ...item, text: out + item.text.slice(at) };
}
