/**
 * Writes src/dictionary/word-types/<lang>.txt: for spellings real text uses as more than one word type, those types,
 * the most used first (Spanish "bajo": a preposition far more often than an adjective or a noun). The word page's
 * Define tab lists a word's definitions with its most used word type first (define-groups.ts), and a word's short
 * definition comes from that type unless the reader picked another (meaning.ts).
 *
 *   TOOL=build-word-types npx rolldown -c tools/rolldown-tool.config.mjs
 *   node /tmp/build-word-types.mjs es <treebank .conllu files...>
 *
 * Counts come from Universal Dependencies treebanks (https://universaldependencies.org), each token's form, lemma and
 * word class: for Spanish, UD_Spanish-AnCora and UD_Spanish-GSD, as for src/forms/usual (credited in
 * public/forms/NOTICE.txt). A use as a form of another word is kept apart, with that word: "vino" is a noun 45 times
 * and a form of venir 13 times, written "noun verb@venir". Names are not counted, and a type used fewer than MIN_COUNT
 * times is left out; a spelling left with one type is not written.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { tableKey } from '../src/forms/table';

const MIN_COUNT = 2;
/**
 * Languages whose treebank tags an adverb made from an adjective as that adjective, with the relation advmod
 * (Norwegian "helt", "godt", "videre"): such a use counts as an adverb of the spelling itself.
 */
const ADVERBIAL_ADJECTIVES = new Set(['nb']);

/** Universal Dependencies word classes, by the word type Wiktionary's headings name. */
const TYPES: Readonly<Record<string, string>> = {
  ADJ: 'adjective',
  ADP: 'preposition',
  ADV: 'adverb',
  NOUN: 'noun',
  VERB: 'verb',
  AUX: 'verb',
  SCONJ: 'conjunction',
  CCONJ: 'conjunction',
  INTJ: 'interjection',
  PRON: 'pronoun',
  DET: 'determiner',
  NUM: 'numeral',
};

function countTypes(language: string, files: readonly string[]): Map<string, Map<string, number>> {
  const counts = new Map<string, Map<string, number>>();
  for (const file of files) {
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      if (line === '' || line.startsWith('#')) continue;
      const [id = '', form = '', lemma = '', wordClass = '', , , , relation = ''] = line.split('\t');
      const adverbial = ADVERBIAL_ADJECTIVES.has(language) && wordClass === 'ADJ' && relation === 'advmod';
      const type = adverbial ? 'adverb' : TYPES[wordClass];
      if (id.includes('-') || id.includes('.') || !type) continue;
      const spelling = tableKey(language, form.toLowerCase());
      const lemmaKey = tableKey(language, lemma.toLowerCase());
      // An adjective used as an adverb is the adverb the dictionary lists under the spelling itself: Norwegian "helt
      // alene" (completely alone) is tagged as the adjective hel, "whole", which the reader does not need there.
      const key = lemmaKey === spelling || adverbial ? type : `${type}@${lemmaKey}`;
      let types = counts.get(spelling);
      if (!types) counts.set(spelling, (types = new Map()));
      types.set(key, (types.get(key) ?? 0) + 1);
    }
  }
  return counts;
}

function main(): void {
  const [language, ...treebanks] = process.argv.slice(2);
  if (!language || treebanks.length === 0) throw new Error('usage: build-word-types <lang> <.conllu files...>');
  const lines: string[] = [];
  for (const [spelling, types] of countTypes(language, treebanks)) {
    if (spelling.includes(' ')) continue;
    const ranked = [...types].filter(([, count]) => count >= MIN_COUNT).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
    if (ranked.length >= 2) lines.push(`${spelling} ${ranked.map(([type]) => type).join(' ')}`);
  }
  lines.sort();
  const out = `src/dictionary/word-types/${language}.txt`;
  writeFileSync(out, lines.map((line) => `${line}\n`).join(''));
  console.log(`${out}: ${lines.length} spellings`);
}

main();
