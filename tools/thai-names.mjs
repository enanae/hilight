/**
 * Which names, borrowed words and words HiLight explains itself build-thai-words.mjs adds to the Thai word list, and
 * the count they get.
 *
 * A name is worth adding when the list's words fit it badly: โอบามา can only be cut into rare scraps (โอ, บา) and มา
 * "to come", while a title such as แม่น้ำสายยาว is ordinary words side by side and must stay so. Titles are kept when
 * they are one short name: no common word stands at either end, no grammar word does, and two other titles begin or
 * end with it.
 *
 * Measured on 25 Dec 2026 on two hand-split treebanks (a third of UD Thai TUD's training part and all of UD Thai PUD):
 * names kept whole rise from 690 to 700 of 950 and from 1,100 to 1,125 of 1,490, and the share of cuts in the right
 * place from 96.8% to 97.2% and from 94.9% to 95.2%.
 */
import fs from 'node:fs';

/** The count a name gets, as if the Thai National Corpus (33 million words) had it this often: a rare word. */
const NAME_COUNT = 20;
/** A word found this often, of this many letters, at either end of a title marks it as several words. */
const COMMON_WORD = { count: 30, letters: 4 };
/** A grammar word of this many letters at either end does the same. */
const GRAMMAR_WORD_LETTERS = 3;
const NAME_LETTERS = 5;
const NAME_PARTS = { from: 3, to: 9 };
/** How many titles must begin or end with a name that only the titles give. */
const TITLES_WITH_IT = 2;
/** The longest part of a title that is counted as another title's beginning or end. */
const LONGEST_END = 18;
/** The longest listed word tried when a name is cut into words. */
const LONGEST_WORD = 20;
/** What a word HiLight explains scores more than its words side by side; more than what rounding its count takes off. */
const JOINED = 0.2;
/** The highest count such a word gets: one that needs more is two everyday words that often stand together (ในปี "in the year"). */
const MOST_FOR_EXPLAINED = 2000;
/** The score of a scrap that is no word: worse than any listed word's. */
const NO_WORD = -25;

/** As in src/text/thai-names.ts: the smallest parts a cut can fall between. */
const SYLLABLE_PARTS = /[เแโใไ]?[\u0E01-\u0E2E](?:[\p{M}\u0E30\u0E32\u0E33\u0E45]|[\u0E01-\u0E2E]\u0E4C)*|./gsu;
/** No name starts with a vowel written after its consonant, or with a silent consonant. */
const NO_START = /^(?:\p{M}|[\u0E30\u0E32\u0E33\u0E45]|[\u0E01-\u0E2E]\u0E4C)/u;

const THAI_LETTERS = /^[\u0E01-\u0E3A\u0E40-\u0E4E]{2,}$/u;

const partsOf = (name) => name.match(SYLLABLE_PARTS)?.length ?? 0;

/** The words of one of HiLight's own Thai lists under src/dictionary/. */
function wordsOf(file) {
  const list = fs.readFileSync(new URL(`../src/dictionary/${file}`, import.meta.url), 'utf8').split('\n');
  return list.filter((line) => line && !line.startsWith('#')).map((line) => line.split('\t')[0]);
}

/** How many titles begin or end with each stretch of letters. */
function endsOf(titles) {
  const ends = new Map();
  for (const title of titles) {
    for (let length = NAME_LETTERS; length < Math.min(title.length, LONGEST_END); length++) {
      for (const end of [title.slice(0, length), title.slice(-length)]) ends.set(end, (ends.get(end) ?? 0) + 1);
    }
  }
  return ends;
}

/** The names to add, each with its count: { words, counts, total } is the list so far. */
export function namesToAdd({ words, counts, total, titles, borrowed }) {
  // As scoreOf in src/text/best-split.ts.
  const scoreOf = (count) => Math.log((count + 0.1) / total) + 2;
  const isCommon = (word) => (counts.get(word) ?? 0) >= COMMON_WORD.count;
  const grammar = wordsOf('grammar-senses/th.txt').filter((word) => word.length >= GRAMMAR_WORD_LETTERS);

  /** The best score of the name cut into two or more listed words. */
  function scoreAsWords(name) {
    const best = [0];
    for (let end = 1; end <= name.length; end++) {
      best[end] = -Infinity;
      for (let start = Math.max(0, end - LONGEST_WORD); start < end; start++) {
        const word = name.slice(start, end);
        if (word === name) continue;
        const score = word.length > 1 && words.has(word) ? scoreOf(counts.get(word) ?? 0) : NO_WORD;
        best[end] = Math.max(best[end], best[start] + score);
      }
    }
    return best[name.length];
  }

  function hasWordAtAnEnd(name) {
    if (grammar.some((word) => name.startsWith(word) || name.endsWith(word))) return true;
    for (let length = COMMON_WORD.letters; length < name.length; length++) {
      if (isCommon(name.slice(0, length)) || isCommon(name.slice(-length))) return true;
    }
    return false;
  }

  const isOneName = (name) => !counts.has(name) && !NO_START.test(name) && !hasWordAtAnEnd(name) && scoreAsWords(name) < scoreOf(NAME_COUNT);
  const ends = endsOf(titles);
  const isKeptTitle = (title) => {
    if (words.has(title)) return true;
    const parts = partsOf(title);
    return title.length >= NAME_LETTERS && parts >= NAME_PARTS.from && parts <= NAME_PARTS.to && (ends.get(title) ?? 0) >= TITLES_WITH_IT;
  };
  const kept = [...titles.filter(isKeptTitle), ...borrowed.filter((word) => word.length >= NAME_LETTERS)];
  // A word HiLight explains itself must be one word to be found: ปรากฏตัว (to appear) was cut into ปรากฏ + ตัว "body".
  // So it gets a count that scores a little more than its words side by side.
  const countOfExplained = (word) => Math.max(NAME_COUNT, Math.ceil(total * Math.exp(scoreAsWords(word) + JOINED - 2)));
  const explained = wordsOf('glosses/glosses-th.txt')
    .filter((word) => THAI_LETTERS.test(word) && !counts.has(word))
    .map((word) => [word, countOfExplained(word)])
    .filter(([, count]) => count <= MOST_FOR_EXPLAINED);
  return new Map([...kept.filter(isOneName).map((name) => [name, NAME_COUNT]), ...explained]);
}
