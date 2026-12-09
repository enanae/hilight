/**
 * How far a language's form table reaches (story CH8): in its starter book, the share of words whose form is in a
 * table, and the share of Practice cards that get a Choose step for a reader who saved the book's 150 most common
 * words in a table.
 *
 *   npx rolldown tools/measure-paradigms.ts --platform node --format esm --file /tmp/measure-paradigms.mjs
 *   node /tmp/measure-paradigms.mjs fr de ru ...
 *
 * Book words: Intl.Segmenter word segments with a letter, lower case, Russian stress marks off (as word keys are).
 * A word saved is its one dictionary form in the table (a word that is a form of two dictionary words is skipped,
 * as the app would ask the reader). Each card's answer is the word's form most common in the book, as a sentence
 * from the book would most often show it. No definitions are known, so no option is dropped for sharing one.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { parseParadigms, type ParadigmTable } from '../src/forms/paradigms';
import { formOptions, GENDERLESS, type FormTables } from '../src/practice/choose';

const SAVED = 150;

function bookText(path: string): string {
  const files = execFileSync('unzip', ['-Z1', path], { encoding: 'utf8' })
    .split('\n')
    .filter((f) => /\.x?html?$/iu.test(f));
  return files
    .map((f) => execFileSync('unzip', ['-p', path, f], { encoding: 'utf8', maxBuffer: 1 << 28 }))
    .join('\n')
    .replace(/<[^>]+>/gu, ' ')
    .replace(/&[a-z]+;/gu, ' ');
}

function bookWords(language: string): string[] {
  const words: string[] = [];
  for (const part of new Intl.Segmenter(language, { granularity: 'word' }).segment(bookText(`public/starters/${language}.epub`))) {
    if (!part.isWordLike || !/\p{L}/u.test(part.segment)) continue;
    words.push(part.segment.normalize('NFD').replace(/[̀́]/gu, language === 'ru' ? '' : '$&').normalize('NFC').toLocaleLowerCase(language).replace(/’/gu, "'"));
  }
  return words;
}

function countsOf(words: readonly string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const w of words) counts.set(w, (counts.get(w) ?? 0) + 1);
  return counts;
}

function measure(language: string): Record<string, string | number> {
  const file = `public/forms/paradigms.${language}.txt.gz`;
  const bytes = readFileSync(file);
  const table: ParadigmTable = parseParadigms(new TextDecoder().decode(gunzipSync(bytes)));
  const words = bookWords(language);
  const counts = countsOf(words);
  const inTable = (w: string) => table.lemmasOf(w).length > 0;
  const tokensCovered = words.filter(inTable).length;
  const typesCovered = [...counts.keys()].filter(inTable).length;

  // The reader's saved words: the book's most common words whose form is in a table of exactly one word.
  const byFrequency = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const answerOf = new Map<string, string>();
  for (const [word] of byFrequency) {
    const lemmas = table.lemmasOf(word);
    if (lemmas.length !== 1) continue;
    const lemma = lemmas[0]!;
    if (!answerOf.has(lemma)) answerOf.set(lemma, word);
    if (answerOf.size === SAVED) break;
  }
  const own = [...answerOf.keys()];
  const tables: FormTables = {
    of: (w) => table.of(w),
    formOf: (printed) => {
      const lemmas = table.lemmasOf(printed);
      return lemmas.length === 1 ? lemmas[0]! : printed;
    },
    gendered: !GENDERLESS.has(language),
  };
  const book = [...counts.keys()];
  let chosen = 0;
  for (const [lemma, answer] of answerOf) {
    const options = formOptions(answer, lemma, tables, { own, book, definitionOf: () => null }, lemma);
    if (options) chosen++;
  }
  if (process.env.MISSES) {
    const top = [...counts.entries()].filter(([w]) => !inTable(w)).sort((a, b) => b[1] - a[1]).slice(0, Number(process.env.MISSES));
    console.log(`  misses: ${top.map(([w, n]) => `${w} ${n}`).join(', ')}`);
  }
  const percent = (part: number, whole: number) => `${whole ? Math.round((part / whole) * 100) : 0}%`;
  return {
    language,
    fileKB: Math.round(bytes.length / 1024),
    bookWords: words.length,
    wordsInTable: percent(tokensCovered, words.length),
    differentWordsInTable: percent(typesCovered, counts.size),
    cards: answerOf.size,
    cardsWithChoose: percent(chosen, answerOf.size),
  };
}

for (const language of process.argv.slice(2)) console.log(JSON.stringify(measure(language)));
