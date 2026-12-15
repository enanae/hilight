#!/usr/bin/env node
/**
 * Writes tools/verb-pairs-<lang>.txt for German, Swedish and Danish: the verbs English Wiktionary says take a
 * preposition ("warten" [with auf]: to wait for; "skilja" (often with på): to tell apart) and its reflexive senses
 * ("resa" (reflexive): to rise; "sich befassen mit"), as expressions the app finds (src/phrases/expressions.ts).
 * tools/build-expressions.mjs reads the file as it reads tools/expressions-own-<lang>.txt. Norwegian has these from
 * Bokmålsordboka (tools/verb-prepositions.mjs); the phrase and grammar check of 15 Dec 2026 found them missing here
 * ("sätta sig", "leiden unter", "bede om").
 *
 *   curl -sO https://kaikki.org/dictionary/German/kaikki.org-dictionary-German.jsonl   (Swedish, Danish the same)
 *   node tools/wiktionary-verb-pairs.mjs de kaikki.org-dictionary-German.jsonl
 *
 * Written as the app's lists write a language's verbs: German with the verb last ("auf warten", "sich mit befassen"),
 * which the app also finds with the verb first and words between; Swedish and Danish with it first ("vänta på",
 * "resa sig"). Only senses that say so plainly: "sometimes with", "or reflexive" and forms of other verbs are left out.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const REFLEXIVE = { de: 'sich', sv: 'sig', da: 'sig' };
const [language, source] = process.argv.slice(2);
if (!REFLEXIVE[language] || !source) throw new Error('usage: wiktionary-verb-pairs <de|sv|da> <kaikki .jsonl>');

const prepositions = grammarList('prepositions');
/** Pairs whose words are nearly always meant one by one, read in held-out novels: "kamen aus der Stadt" is no "come from". */
const LEFT_OUT = new Set(['aus kommen']);
const found = new Map();

for (const line of readFileSync(source, 'utf8').split('\n')) {
  if (!line.includes('"verb"')) continue;
  const entry = JSON.parse(line);
  if (entry.pos !== 'verb' || !/^\p{Ll}+$/u.test(entry.word ?? '')) continue;
  for (const sense of entry.senses ?? []) {
    const gloss = (sense.raw_glosses ?? sense.glosses ?? [])[0];
    if (!gloss || (sense.tags ?? []).includes('form-of') || /\bform of\b|\bparticiple of\b|\bof [a-zäöüåæø]+$/u.test(gloss)) continue;
    const labels = (/^\(([^()]*)\)/u.exec(gloss)?.[1] ?? '').split(/,\s*/u);
    if (labels.some((label) => /\b(?:archaic|obsolete|dialectal|rare|nonstandard|vulgar|slang|colloquial|informal|regional)\b/u.test(label))) continue;
    const reflexive = labels.some((label) => /^(?:usually |chiefly |often )?reflexive$/u.test(label));
    const preposition = takes(gloss);
    if (!reflexive && !preposition) continue;
    const definition = cleaned(gloss, preposition?.english);
    if (!definition) continue;
    const name = written(entry.word, reflexive, preposition?.word);
    if (!found.has(name) && !LEFT_OUT.has(name)) found.set(name, definition);
  }
}

const lines = [...found].sort(([a], [b]) => (a < b ? -1 : 1)).map(([name, definition]) => `${name}\t${definition}`);
writeFileSync(
  `tools/verb-pairs-${language}.txt`,
  `# ${language}: verbs with the preposition they take, and reflexive verbs, from English Wiktionary (Wiktextract,\n# credited in public/forms/NOTICE.txt). Written by tools/wiktionary-verb-pairs.mjs; do not edit by hand.\n${lines.join('\n')}\n`,
);
console.log(`tools/verb-pairs-${language}.txt: ${lines.length} verbs`);

/** The preposition a sense says its verb takes: "[with auf (+ accusative)]", "(with på)", "(often with till)"; null for none. */
function takes(gloss) {
  for (const match of gloss.matchAll(/[[(]((?:often |usually |chiefly |used |transitively |intransitive, )*with) [«"“]?(\p{Ll}+)[»"”]?([^\])]*)[\])]/gu)) {
    if (!prepositions.has(match[2])) continue;
    const english = /[‘'"“(]\s*([a-z]+)\s*[’'"”)]/u.exec(match[3])?.[1];
    return { word: match[2], english: english && /^(?:about|against|at|by|for|from|in|into|of|off|on|onto|over|to|towards|with|without)$/u.test(english) ? english : undefined };
  }
  return null;
}

/** The sense as a definition: without its labels and the preposition's note; the English preposition put in where the note gives one and the sense lacks it. */
function cleaned(gloss, english) {
  let text = gloss.replace(/^(?:\([^()]*\)\s*)+/u, '').replace(/\s*\[[^\]]*\]/gu, '').replace(/\s*\((?:[a-z]+ |)with [^()]*\)/gu, '');
  text = text.replace(/\s+/gu, ' ').trim().replace(/[.:]$/u, '');
  if (!text || text.length > 120 || !/^[a-z(]/u.test(text)) return null;
  if (!/^to\b/u.test(text) && !/^\(/u.test(text)) text = `to ${text}`;
  if (english && !new RegExp(`\\b${english}\\b`, 'u').test(text.split(/[;,]/u)[0])) text = text.replace(/^([^;,(]*?)(\s*[;,(]|$)/u, `$1 ${english}$2`);
  return text;
}

/** The expression as the language's list writes it. */
function written(verb, reflexive, preposition) {
  const pronoun = reflexive ? REFLEXIVE[language] : null;
  // "zu" before the verb is read as its infinitive's marker ("zu führen": to lead), so "führen zu" keeps the verb first.
  if (language === 'de' && preposition !== 'zu') return [pronoun, preposition, verb].filter(Boolean).join(' ');
  if (language === 'de') return [verb, pronoun, preposition].filter(Boolean).join(' ');
  return [verb, pronoun, preposition].filter(Boolean).join(' ');
}

/** A list of the language's counted grammar words (src/text/grammar/<lang>.txt). */
function grammarList(name) {
  const line = readFileSync(`src/text/grammar/${language}.txt`, 'utf8').split('\n').find((l) => l.startsWith(`${name}:`)) ?? '';
  return new Set(line.slice(name.length + 1).trim().split(' ').filter(Boolean));
}
