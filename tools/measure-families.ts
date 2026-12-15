/**
 * How many of a starter book's words open a word family on the Family tab, as the app finds it: the word itself, else
 * its one dictionary form in the language's form table, else (for a compound) a part of the word with a family.
 *
 *   TOOL=measure-families npx rolldown -c tools/rolldown-tool.config.mjs
 *   node /tmp/measure-families.mjs sv da ... [--misses N]
 *
 * Book words: the words the app saves from the book, under their keys (tools/book-words.ts): Korean, Japanese and
 * Chinese words are their analysers' dictionary forms (학교에 is 학교), and names and grammar words are left out.
 * Shares are of running words ("tokens") and of different words ("types"). --misses lists the book's most common words
 * that open no family, to look for causes.
 */
import { bookWords } from './book-words';
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { familyOf, lettersFamily, parseFamilies } from '../src/families/families';
import { fallbackForms } from '../src/dictionary/fallback-forms';
import { familyParts } from '../src/families/word-parts';
import { wordChoices } from '../src/families/word-choice';
import { languageParadigms, type ParadigmTable } from '../src/forms/paradigms';

function table(language: string): ParadigmTable | null {
  const file = `public/forms/paradigms.${language}.txt.gz`;
  return existsSync(file) ? languageParadigms(language, new TextDecoder().decode(gunzipSync(readFileSync(file)))) : null;
}

type Way = 'word' | 'form' | 'part' | 'none';

function wayOf(data: ReturnType<typeof parseFamilies>, paradigms: ParadigmTable | null, word: string, language: string): Way {
  // Arabic as the Family tab finds it: the word, else the forms with its article, pronoun or particle taken off.
  if (data.kind === 'letters') return lettersFamily(data, word, null, fallbackForms(language, word)) ? 'form' : familyOf(data, word) ? 'word' : 'none';
  if (familyOf(data, word)) return 'word';
  const lemmas = paradigms?.lemmasOf(word) ?? [];
  if (wordChoices(data, word, lemmas).length > 0) return 'form';
  if (familyParts(data, word, false, language)?.some((part) => part.family)) return 'part';
  return 'none';
}

const args = process.argv.slice(2);
const missesAt = args.indexOf('--misses');
const misses = missesAt >= 0 ? Number(args[missesAt + 1]) : 0;
const languages = args.filter((a, i) => !a.startsWith('--') && (missesAt < 0 || i !== missesAt + 1));

for (const language of languages) {
  const data = parseFamilies(gunzipSync(readFileSync(`public/families/${language}.json.gz`)).toString('utf8'));
  const paradigms = table(language);
  const words = (await bookWords(language)).map((w) => w.word);
  const counts = new Map<string, number>();
  for (const w of words) counts.set(w, (counts.get(w) ?? 0) + 1);
  const ways = new Map<string, Way>([...counts.keys()].map((w) => [w, wayOf(data, paradigms, w, language)]));
  const tokens = { word: 0, form: 0, part: 0, none: 0 };
  for (const w of words) tokens[ways.get(w)!]++;
  const types = [...ways.values()].filter((way) => way !== 'none').length;
  const pct = (n: number, of: number) => `${Math.round((n / of) * 100)}%`;
  console.log(
    JSON.stringify({
      language,
      formTable: paradigms !== null,
      tokens: pct(words.length - tokens.none, words.length),
      byWord: pct(tokens.word, words.length),
      byForm: pct(tokens.form, words.length),
      byPart: pct(tokens.part, words.length),
      types: pct(types, counts.size),
    }),
  );
  if (misses > 0) {
    const kinds = new Map<string, [string, number][]>();
    for (const [w, n] of counts) {
      if (ways.get(w) !== 'none') continue;
      const lemmas = paradigms?.lemmasOf(w) ?? [];
      const known = (x: string) => (data as { words: Record<string, unknown> }).words[x] !== undefined || (data as { words: Record<string, unknown> }).words[x.charAt(0).toUpperCase() + x.slice(1)] !== undefined;
      const kind = known(w) ? 'in file, no relatives' : lemmas.some(known) ? 'its dictionary form in file, no relatives' : lemmas.length > 0 ? 'dictionary form not in file' : 'not in file, no dictionary form';
      kinds.set(kind, [...(kinds.get(kind) ?? []), [w, n]]);
    }
    for (const [kind, list] of kinds) {
      const total = list.reduce((sum, [, n]) => sum + n, 0);
      console.log(`  ${kind}: ${Math.round((total / words.length) * 100)}% of tokens; ${list.sort((a, b) => b[1] - a[1]).slice(0, misses).map(([w, n]) => `${w} ${n}`).join(', ')}`);
    }
  }
}
