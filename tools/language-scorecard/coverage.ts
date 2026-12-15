/**
 * The dictionary columns of the language scorecard (story A1), from the words of each starter book's first page as
 * the app shows them, and English Wiktionary as shrunk by kaikki-digest.mjs:
 *
 *  - known: the share of the first page's words that the dictionary has as a word or as a form of a word. A word it
 *    does not know is a split in the wrong place, an old spelling, a name, or a gap in the dictionary; the misses say
 *    which.
 *  - defined: the share with a definition of their own, or one of their dictionary form's ("form of" lines followed
 *    two steps), trying the forms the app's fallback rules give when the word itself has none (fallback-forms.ts). This is an upper bound for "a fitting definition": a definition found may still be the wrong sense.
 *  - history: the share whose entry, or whose dictionary form's entry, has a word history, or that the History tab draws as its characters (a Chinese or Japanese compound).
 *  - phrases: of the phrases picked on the first page (tools/first-page-check/phrases.json), the share whose own
 *    dictionary entry is found under one of the forms the app looks a phrase up under (phraseCandidates).
 *
 *   TOOL=language-scorecard/coverage npx rolldown -c tools/rolldown-tool.config.mjs
 *   node /tmp/language-scorecard/coverage.mjs <spans dir> <digest dir> <language>... > coverage.json
 *
 * <spans dir>: the first-page rig's <lang>.json files, recorded with FIRST_PAGE_SPANS_ONLY=1 (see README.md).
 * Words are compared under their keys (src/text/word-key.ts), so a dictionary headword with a capital or with Arabic
 * vowel marks still matches the word on the page.
 */
import { createReadStream, existsSync, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { createGunzip } from 'node:zlib';
import { fallbackForms, fallbackLimit } from '../../src/dictionary/fallback-forms';
import { drawnAsCharacters } from '../../src/dictionary/word-history';
import { phraseCandidates } from '../../src/phrases/dictionary';
import { wordKeyOf } from '../../src/text/word-key';

interface Entry { pos: string; defined: boolean; history: boolean; lemmas: string[] }
interface Dictionary { entries: Map<string, Entry[]>; forms: Map<string, Set<string>> }

/** Dictionaries the app also reads for a language: Nynorsk for a Bokmål word it has no entry for (wiktionary.ts SISTERS). */
const SISTERS: Record<string, string[]> = { nb: ['nn'] };
const WRITTEN_WITHOUT_SPACES = new Set(['ja', 'zh', 'th']);
const MISSES_SHOWN = 25;

/**
 * Reads a digest line by line: Finnish's is over a gigabyte unpacked, too long for one string. Every entry is kept,
 * but form-table lines only for the words asked about (`wanted`): Finnish lists more forms than a Map can hold.
 */
async function readDigest(dir: string, language: string, dictionary: Dictionary, keyLanguage: string, wanted: ReadonlySet<string>): Promise<void> {
  const file = `${dir}/${language}.digest.gz`;
  if (!existsSync(file)) return;
  const lines = createInterface({ input: createReadStream(file).pipe(createGunzip()), crlfDelay: Infinity });
  for await (const line of lines) {
    const [kind, a, b, flags, lemmas] = line.split('\t');
    if (!a || !b) continue;
    const key = wordKeyOf(a, keyLanguage);
    if (kind === 'E') {
      const entry = { pos: b, defined: flags!.includes('d'), history: flags!.includes('h'), lemmas: lemmas ? lemmas.split('|').map((l) => wordKeyOf(l, keyLanguage)) : [] };
      dictionary.entries.set(key, [...(dictionary.entries.get(key) ?? []), entry]);
    } else if (kind === 'F' && wanted.has(key)) {
      const forms = dictionary.forms.get(key) ?? new Set<string>();
      forms.add(wordKeyOf(b, keyLanguage));
      dictionary.forms.set(key, forms);
    }
  }
}

async function dictionaryOf(dir: string, language: string, wanted: ReadonlySet<string>): Promise<Dictionary> {
  const dictionary: Dictionary = { entries: new Map(), forms: new Map() };
  for (const source of [language, ...(SISTERS[language] ?? [])]) await readDigest(dir, source, dictionary, language, wanted);
  return dictionary;
}

/** The word's dictionary forms: "form of" targets of its own entries, and entries listing it in their form table. */
function lemmasOf(dictionary: Dictionary, key: string): string[] {
  const own = (dictionary.entries.get(key) ?? []).flatMap((e) => e.lemmas);
  return [...new Set([...own, ...(dictionary.forms.get(key) ?? [])])].filter((l) => l !== key);
}

/** True when the word, or a dictionary form of it up to two steps away, has an entry for which `has` holds. */
function reaches(dictionary: Dictionary, key: string, has: (e: Entry) => boolean): boolean {
  const seen = new Set<string>();
  let layer = [key];
  for (let step = 0; step < 3 && layer.length > 0; step++) {
    for (const k of layer) seen.add(k);
    if (layer.some((k) => (dictionary.entries.get(k) ?? []).some(has))) return true;
    layer = layer.flatMap((k) => lemmasOf(dictionary, k)).filter((k) => !seen.has(k));
  }
  return false;
}

const share = (part: number, whole: number) => (whole === 0 ? null : Math.round((1000 * part) / whole) / 10);

async function measure(spansDir: string, digestDir: string, language: string, phrases: Record<string, string[]>) {
  const spans = JSON.parse(readFileSync(`${spansDir}/${language}.json`, 'utf8')) as { words: { key: string; printed: string }[] };
  const words = [...new Map(spans.words.map((w) => [w.key, w])).values()];
  // As the app looks a word up (lookup.ts): the word, then the forms its fallback rules give when it has no entry
  // (an Arabic word with "and" or "for" written onto it, a Turkish word with its endings).
  const keysOf = (key: string, printed: string) => {
    const own = [...new Set([key, wordKeyOf(printed, language)])];
    const fallback = own.flatMap((k) => fallbackForms(language, k).slice(0, fallbackLimit(language)));
    return { own, all: [...new Set([...own, ...fallback.map((f) => wordKeyOf(f, language))])] };
  };
  const wanted = new Set([
    ...words.flatMap((w) => keysOf(w.key, w.printed).all),
    ...(phrases[language] ?? []).flatMap((p) => p.split(/\s+/u).map((w) => wordKeyOf(w.replace(/^[\p{P}]+|[\p{P}]+$/gu, ''), language))),
  ]);
  const dictionary = await dictionaryOf(digestDir, language, wanted);
  const misses = { known: [] as string[], defined: [] as string[], history: [] as string[], phrases: [] as string[] };
  let known = 0;
  let defined = 0;
  let history = 0;
  for (const { key, printed } of words) {
    const { own, all: keys } = keysOf(key, printed);
    const isKnown = own.some((k) => dictionary.entries.has(k) || dictionary.forms.has(k));
    const isDefined = keys.some((k) => reaches(dictionary, k, (e) => e.defined));
    // As the History tab shows it: the page's history, or a Chinese or Japanese compound's characters.
    const hasHistory = keys.some((k) => reaches(dictionary, k, (e) => e.history)) || drawnAsCharacters(language, key);
    if (isKnown) known++; else misses.known.push(printed);
    if (isDefined) defined++; else misses.defined.push(printed);
    if (hasHistory) history++; else misses.history.push(printed);
  }
  const formOf = (word: string) => {
    const key = wordKeyOf(word, language);
    if ((dictionary.entries.get(key) ?? []).some((e) => e.defined)) return key;
    return lemmasOf(dictionary, key)[0] ?? key;
  };
  const formsOf = (word: string) => {
    const key = wordKeyOf(word, language);
    return [...new Set([formOf(word), ...lemmasOf(dictionary, key)])];
  };
  const picked = phrases[language] ?? [];
  let found = 0;
  for (const phrase of picked) {
    const parts = WRITTEN_WITHOUT_SPACES.has(language) ? [phrase] : phrase.split(/\s+/u).map((w) => w.replace(/^[\p{P}]+|[\p{P}]+$/gu, '')).filter(Boolean);
    const candidates = phraseCandidates(language, phrase, parts.map((w) => wordKeyOf(w, language)), formOf, formsOf);
    if (candidates.some((c) => (dictionary.entries.get(wordKeyOf(c, language)) ?? []).some((e) => e.defined))) found++;
    else misses.phrases.push(phrase);
  }
  return {
    language,
    words: words.length,
    known: share(known, words.length),
    defined: share(defined, words.length),
    history: share(history, words.length),
    phrases: picked.length,
    phrasesFound: share(found, picked.length),
    misses: Object.fromEntries(Object.entries(misses).map(([k, v]) => [k, v.slice(0, MISSES_SHOWN)])),
  };
}

const [spansDir, digestDir, ...languages] = process.argv.slice(2);
if (!spansDir || !digestDir || languages.length === 0) {
  console.error('usage: coverage.mjs <spans dir> <digest dir> <language>...');
  process.exit(1);
}
const phrases = JSON.parse(readFileSync('tools/first-page-check/phrases.json', 'utf8')) as Record<string, string[]>;
const results = [];
for (const language of languages) {
  results.push(await measure(spansDir, digestDir, language, phrases));
  console.error(`${language}: done`);
}
console.log(JSON.stringify(results, null, 1));
