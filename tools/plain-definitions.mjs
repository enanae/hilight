/**
 * Writes the definitions of phrases as the app's own are written: "To grow rapidly." is "to grow rapidly".
 *
 *   node tools/plain-definitions.mjs    rewrite src/phrases/expressions/expressions-en.txt in place
 *
 * The entries of English in Wiktionary come with a capital and a full stop, which look like sentences in the word
 * panel; those of other languages do not. A first word keeps its capital if the list writes it so inside a definition
 * ("Chinese", "I"), and so does a sentence that is asked or called out ("Do you agree?").
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const LIST = fileURLToPath(new URL('../src/phrases/expressions/expressions-en.txt', import.meta.url));
/** A stop that belongs to the word before it: "etc.", "p.m.", "U.S.". */
const ABBREVIATED = /(?:\betc|\besp|\bvs|\bsb|\bsth|\bsmth|\bMr|\bMrs|\bDr|\bJr|\bSt|\b\p{L}\.\p{L}|\b\p{Lu})\.$/u;

/** How often each word stands inside a definition as written, with its capital or without. */
export function wordsInside(definitions) {
  const counts = new Map();
  for (const definition of definitions) {
    for (const [word] of definition.matchAll(/(?<=[\p{Ll},] )\p{L}+/gu)) counts.set(word, (counts.get(word) ?? 0) + 1);
  }
  return counts;
}

export function plainDefinition(definition, inside) {
  const [, mark, senses] = /^([\^~] )?(.*)$/su.exec(definition);
  return (mark ?? '') + senses.split('; ').map((sense) => withoutStop(withoutCapital(sense, inside))).join('; ');
}

function withoutCapital(sense, inside) {
  const first = /^\p{Lu}\p{Ll}*(?!\p{L})/u.exec(sense)?.[0];
  if (!first || /[?!]$/u.test(sense)) return sense;
  const lower = first.toLowerCase();
  return (inside.get(first) ?? 0) > (inside.get(lower) ?? 0) ? sense : lower + sense.slice(first.length);
}

const withoutStop = (sense) => (sense.endsWith('..') || ABBREVIATED.test(sense) ? sense : sense.replace(/\.$/u, ''));

function rewriteList() {
  const lines = readFileSync(LIST, 'utf8').split('\n').map((line) => line.split('\t'));
  const inside = wordsInside(lines.flatMap(([, definition]) => definition ?? []));
  writeFileSync(LIST, lines.map(([phrase, definition]) => (definition ? `${phrase}\t${plainDefinition(definition, inside)}` : phrase)).join('\n'));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) rewriteList();
