#!/usr/bin/env node
/**
 * Finds the prepositions a language's verbs and adjectives take ("lete etter", look for; "redd for", afraid of) and
 * writes them as expressions for tools/build-expressions.mjs --more. A preposition's meaning comes from the word that
 * takes it (Ane, 11 Dec 2026: "lette etter mat" was asked as "after"), and neither dictionary lists most of these pairs
 * as expressions of their own. Two sources:
 *
 * Each is written with "noe" (something) after it, as Bokmålsordboka writes what a word takes: build-expressions
 * finds it with or without an object after the preposition.
 *
 * 1. English Wiktionary's senses that name the preposition the word takes, "to look (etter / for)" or "(with om) to
 *    report", read from the Wiktextract export (credited in public/forms/NOTICE.txt). The definition is the sense
 *    with the preposition put in: "to look for". Written in English, to --wiktionary <out.json>.
 * 2. Counts in real text (Universal Dependencies treebanks, tools/ud-treebanks.json): a preposition whose phrase hangs
 *    on the verb, or that is the verb's particle, in at least MIN_SHARE of the verb's uses and MIN_COUNT times. Written
 *    in the language ("å lete etter"), to --counted <out.json>, for tools/translate-glosses.mjs to put into English.
 *
 *   node tools/verb-prepositions.mjs nb --wiktionary /tmp/vp-wikt.json --counted /tmp/vp-counted.json \
 *     --kaikki /tmp/kaikki/nb.jsonl <treebank .conllu files...>
 */
import { readFileSync, writeFileSync } from 'node:fs';

const MIN_COUNT = 3;
const MIN_SHARE = 0.3;
/** The infinitive marker put before a counted verb, so that it is translated as a verb ("å lete etter": to look for). */
const INFINITIVE = { nb: 'å', da: 'at', sv: 'att', en: 'to', de: 'zu' };

const args = process.argv.slice(2);
const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const language = args[0];
const wiktionaryOut = option('--wiktionary');
const countedOut = option('--counted');
const kaikki = option('--kaikki');
const treebanks = args.slice(1).filter((arg, i, all) => !arg.startsWith('--') && !all[i - 1]?.startsWith('--'));
if (!language) throw new Error('usage: verb-prepositions <lang> [--wiktionary out] [--counted out] [--kaikki file] <.conllu...>');

const prepositions = grammarList('prepositions');

if (wiktionaryOut && kaikki) {
  const found = {};
  for (const line of readFileSync(kaikki, 'utf8').split('\n')) {
    if (!line) continue;
    const entry = JSON.parse(line);
    if (entry.pos !== 'verb' && entry.pos !== 'adj') continue;
    if (!/^\p{Ll}+$/u.test(entry.word ?? '')) continue;
    for (const sense of entry.senses ?? []) {
      const gloss = sense.glosses?.[0];
      if (!gloss) continue;
      for (const [preposition, definition] of takes(gloss)) {
        const key = `${entry.word} ${preposition} noe`;
        (found[key] ??= []).includes(definition) || found[key].push(definition);
      }
    }
  }
  writeFileSync(wiktionaryOut, JSON.stringify(found));
  console.log(`Wiktionary: ${Object.keys(found).length} words with the preposition they take`);
}

if (countedOut && treebanks.length > 0) {
  const pairs = new Map();
  const uses = new Map();
  for (const file of treebanks) {
    for (const sentence of readFileSync(file, 'utf8').split(/\n\n+/u)) {
      const tokens = new Map();
      for (const line of sentence.split('\n')) {
        const cells = line.split('\t');
        if (cells.length === 10 && /^\d+$/u.test(cells[0])) tokens.set(cells[0], { lemma: cells[2], upos: cells[3], head: cells[6], deprel: cells[7], form: cells[1].toLowerCase() });
      }
      for (const token of tokens.values()) if (token.upos === 'VERB' || token.upos === 'ADJ') uses.set(token.lemma, (uses.get(token.lemma) ?? 0) + 1);
      for (const token of tokens.values()) {
        if (token.upos !== 'ADP' || !prepositions.has(token.form)) continue;
        const head = tokens.get(token.head);
        // The preposition's phrase hangs on the verb or adjective ("lette etter mat": etter → mat → lette), or the
        // preposition is the verb's particle.
        const taker = token.deprel === 'compound:prt' ? head : token.deprel === 'case' && head && /^(?:obl|obj|iobj|nmod)/u.test(head.deprel) ? tokens.get(head.head) : null;
        if (!taker || (taker.upos !== 'VERB' && taker.upos !== 'ADJ') || !/^\p{Ll}+$/u.test(taker.lemma)) continue;
        const key = `${taker.lemma} ${token.form}`;
        pairs.set(key, (pairs.get(key) ?? 0) + 1);
      }
    }
  }
  const counted = {};
  for (const [key, count] of pairs) {
    const word = key.split(' ')[0];
    if (count < MIN_COUNT || count / (uses.get(word) ?? count) < MIN_SHARE) continue;
    const verb = INFINITIVE[language] && !/^\p{Lu}/u.test(word) ? `${INFINITIVE[language]} ` : '';
    counted[`${key} noe`] = [`${verb}${key}`];
  }
  writeFileSync(countedOut, JSON.stringify(counted));
  console.log(`counted: ${Object.keys(counted).length} words with the preposition they take`);
}

/**
 * The prepositions a sense says its word takes, with the sense as it reads with the preposition put in:
 * "to look (etter / for)" gives etter, "to look for"; "(with om) to report, notify about" gives om, "to report,
 * notify about". "to ask, inquire (om / about)" gives om, "to ask, inquire about".
 */
function takes(gloss) {
  const out = [];
  for (const match of gloss.matchAll(/\s*\(([^()]*)\)/gu)) {
    const inside = match[1].trim();
    const pair = /^([\p{Ll}]+(?:\s*\/\s*[\p{Ll}]+)*)\s*\/\s*([^/]+)$/u.exec(inside);
    const withOne = /^(?:with|\+|followed by)\s+[«"“]?([\p{Ll}]+)[»"”]?\)?$/u.exec(inside);
    if (pair) {
      const words = pair[1].split('/').map((w) => w.trim()).filter((w) => prepositions.has(w));
      const english = pair[2].split(',')[0].trim();
      const sense = (gloss.slice(0, match.index) + ' ' + english + gloss.slice(match.index + match[0].length)).replace(/\s+/gu, ' ').trim();
      for (const word of words) out.push([word, sense]);
    } else if (withOne && prepositions.has(withOne[1])) {
      out.push([withOne[1], (gloss.slice(0, match.index) + gloss.slice(match.index + match[0].length)).replace(/\s+/gu, ' ').trim()]);
    }
  }
  return out;
}

/** A list of the language's counted grammar words (src/text/grammar/<lang>.txt), empty when it has none. */
function grammarList(name) {
  try {
    const line = readFileSync(`src/text/grammar/${language}.txt`, 'utf8').split('\n').find((l) => l.startsWith(`${name}:`)) ?? '';
    return new Set(line.slice(name.length + 1).trim().split(' ').filter(Boolean));
  } catch {
    return new Set();
  }
}
