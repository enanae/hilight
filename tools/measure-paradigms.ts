/**
 * How far a language's form table reaches (story CH8): in its starter book, the share of words whose form is in a
 * table, and the share of Practice cards that get a Choose step for a reader who saved the book's 150 most common
 * words in a table.
 *
 *   TOOL=measure-paradigms npx rolldown -c tools/rolldown-tool.config.mjs
 *   node /tmp/measure-paradigms.mjs fr de ru ...
 *
 * Book words: Intl.Segmenter word segments with a letter, lower case, Russian stress marks off (as word keys are);
 * Korean and Japanese words are their analysers' dictionary forms, as the reader saves them (tools/*-book-words.ts).
 * A word saved is its one dictionary form in the table (a word that is a form of two dictionary words is skipped,
 * as the app would ask the reader). Each card's answer is the word's form most common in the book, as a sentence
 * from the book would most often show it. No definitions are known, so no option is dropped for sharing one.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { languageParadigms, type ParadigmTable } from '../src/forms/paradigms';
import { formOptions, GENDERLESS, type FormTables } from '../src/practice/choose';
import { japaneseBookWords } from './japanese-book-words';
import { koreanBookWords, type BookWord } from './korean-book-words';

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

/** The analysers' words, with the class each was read as: Korean and Japanese only. */
async function classedWords(language: string): Promise<BookWord[] | null> {
  const text = bookText(`public/starters/${language}.epub`);
  if (language === 'ko') return koreanBookWords(text);
  if (language === 'ja') return japaneseBookWords(text);
  return null;
}

async function bookWords(language: string, classed: readonly BookWord[] | null): Promise<string[]> {
  if (classed) return classed.map((w) => w.word);
  const text = bookText(`public/starters/${language}.epub`);
  const words: string[] = [];
  for (const part of new Intl.Segmenter(language, { granularity: 'word' }).segment(text)) {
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

async function measure(language: string): Promise<Record<string, string | number>> {
  const file = `public/forms/paradigms.${language}.txt.gz`;
  const bytes = readFileSync(file);
  const table: ParadigmTable = languageParadigms(language, new TextDecoder().decode(gunzipSync(bytes)));
  const classed = await classedWords(language);
  const words = await bookWords(language, classed);
  const counts = countsOf(words);
  // As the Forms tab finds a table: the word's own, or one that holds it as a form.
  const inTable = (w: string) => table.of(w).length > 0 || table.lemmasOf(w).length > 0;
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
  // Korean and Japanese: of the running words read as verbs and adjectives, the share with a table.
  const changing = classed?.filter((w) => w.wordClass === 'Verb' || w.wordClass === 'Adjective');
  if (process.env.MISSES && changing) {
    const missed = countsOf(changing.filter((w) => !inTable(w.word)).map((w) => w.word));
    const top = [...missed.entries()].sort((a, b) => b[1] - a[1]).slice(0, Number(process.env.MISSES));
    console.log(`  verbs and adjectives missed: ${top.map(([w, n]) => `${w} ${n}`).join(', ')}`);
  }
  return {
    language,
    fileKB: Math.round(bytes.length / 1024),
    ...(changing && { verbsAndAdjectivesInTable: percent(changing.filter((w) => inTable(w.word)).length, changing.length) }),
    bookWords: words.length,
    wordsInTable: percent(tokensCovered, words.length),
    differentWordsInTable: percent(typesCovered, counts.size),
    cards: answerOf.size,
    cardsWithChoose: percent(chosen, answerOf.size),
  };
}

for (const language of process.argv.slice(2)) console.log(JSON.stringify(await measure(language)));
