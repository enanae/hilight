/**
 * How far a language's form table reaches (story CH8): in its starter book, the share of words whose form is in a
 * table, and the share of Practice cards that get a Choose step for a reader who saved the book's 150 most common
 * words in a table.
 *
 *   TOOL=measure-paradigms npx rolldown -c tools/rolldown-tool.config.mjs
 *   node /tmp/measure-paradigms.mjs fr de ru ...
 *
 * Book words: the words the app saves from the book, under their keys (tools/book-words.ts).
 * A word saved is its one dictionary form in the table (a word that is a form of two dictionary words is skipped,
 * as the app would ask the reader). Each card's answer is the word's form most common in the book, as a sentence
 * from the book would most often show it. No definitions are known, so no option is dropped for sharing one.
 */
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { languageParadigms, type ParadigmTable } from '../src/forms/paradigms';
import { formOptions, nounsHaveGender, type FormTables } from '../src/practice/choose';
import { bookWords } from './book-words';

const SAVED = 150;

function countsOf(words: readonly string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const w of words) counts.set(w, (counts.get(w) ?? 0) + 1);
  return counts;
}

async function measure(language: string): Promise<Record<string, string | number>> {
  const file = `public/forms/paradigms.${language}.txt.gz`;
  const bytes = readFileSync(file);
  const table: ParadigmTable = languageParadigms(language, new TextDecoder().decode(gunzipSync(bytes)));
  const classed = await bookWords(language);
  const words = classed.map((w) => w.word);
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
    gendered: nounsHaveGender(language),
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
  const changing = ['ko', 'ja'].includes(language) ? classed.filter((w) => w.wordClass === 'Verb' || w.wordClass === 'Adjective') : null;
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
