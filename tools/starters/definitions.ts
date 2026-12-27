/**
 * Writes public/starters/definitions-<language>.txt.gz: the dictionary's lines for every page the app asks for while a
 * reader looks up every word of the language's starter book (src/dictionary/starter-definitions.ts), and for the same word
 * with its first letter the other way (Воск, воск). The words are
 * looked up with the app's own code and its downloadable dictionary, with no connection, and each page asked for is
 * noted (recording-dictionary.ts). Run by build-definitions.mjs.
 *
 *   node --import ./tools/compare-lookups/browser-parts.mjs <bundle> <language>
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';
import { offerFormTable, useFormsStorage } from '../../src/app/form-tables';
import { printedForLookup } from '../../src/dictionary/cached-lookup';
import { forgetRemembered } from '../../src/dictionary/definition-memory';
import { lookupWord } from '../../src/dictionary/lookup';
import { forgetMisses } from '../../src/dictionary/wiktionary-lookup';
import { dictionaryBuild, parsePart, partFor, useDictionaryStorage, type DictionaryIndex } from '../../src/dictionary/offline-dictionary';
import { withOtherCapital } from '../../src/dictionary/starter-definitions';
import { characterParts } from '../../src/text/character-parts';
import { loadGrammarLists } from '../../src/text/grammar-lists';
import { loadHyphenatedWords } from '../../src/text/hyphenated-words';
import { isVocabulary, sentenceBounds, wordKey, type Token } from '../../src/text/tokenizer';
import { loadVietnameseWords } from '../../src/text/vietnamese-words';
import { bookTokens } from '../book-words';
import { Answers } from '../compare-lookups/answers';
import { askedFor } from './recording-dictionary';

const SITE = 'http://localhost/';
const [language] = process.argv.slice(2) as [string];
const answers = new Answers(language, new Map());
answers.connection = 'offline';
globalThis.fetch = answers.fetch as typeof fetch;

const gunzip = async (bytes: Uint8Array) => gunzipSync(bytes).toString('utf8');
/** A cache that holds every file of the site, as if all had been downloaded. */
const everythingKept = {
  match: async (url: string) => {
    const response = await answers.fetch(url);
    return response.ok ? response : undefined;
  },
  put: async () => {},
  delete: async () => true,
  keys: async () => [],
} as unknown as Cache;

/** The words of a paragraph looked up as the word panel does: each as printed, and its parts where it has some. */
async function lookUpParagraph(tokens: readonly Token[]): Promise<void> {
  const text = tokens.map((token) => token.text).join('');
  const bounds = sentenceBounds(text, language);
  let at = 0;
  for (const token of tokens) {
    const start = at;
    at += token.text.length;
    if (!isVocabulary(token) || !/\p{L}/u.test(token.text)) continue;
    const word = wordKey(token, language);
    const before = text.slice(bounds.find((bound) => bound.start <= start && start < bound.end)?.start ?? 0, start);
    const lookup = token.lookup && token.lookup !== word ? { lookup: token.lookup } : {};
    await lookupWord(language, token.lookup ?? word, printedForLookup({ ...lookup, context: { printed: token.text, before } }));
    // A heading's words are looked up ahead of the reader too, where nothing says yet whether one opens a sentence.
    for (const opening of [true, false]) await lookupWord(language, word, { printed: token.text, opening });
    for (const asked of [word, ...(token.parts ?? characterParts(language, word) ?? [])]) await lookupWord(language, asked);
  }
}

const parts = new Map<string, Map<string, string[]>>();
function readPart(file: string): Map<string, string[]> {
  const read = parts.get(file) ?? parsePart(gunzipSync(readFileSync(`public/dictionaries/${language}/${file}`)).toString('utf8'));
  parts.set(file, read);
  return read;
}

/** The dictionary's lines for a page; the word alone where it has none. */
function linesOf(index: DictionaryIndex, word: string): readonly string[] {
  const part = partFor(index, word);
  return (part && readPart(part.file).get(word)) ?? [`${word}\t`];
}

useFormsStorage({ base: `${SITE}forms/`, gunzip, fetch: answers.fetch, open: async () => everythingKept } as unknown as Parameters<typeof useFormsStorage>[0]);
useDictionaryStorage({ base: `${SITE}dictionaries/`, gunzip, fetch: answers.fetch, open: async () => everythingKept });
await Promise.all([loadGrammarLists(language), loadHyphenatedWords(language), ...(language === 'vi' ? [loadVietnameseWords()] : [])]);
// Before the table of word forms is there, as in a book just opened, the app asks for other pages than after.
for (const paragraph of await bookTokens(language)) await lookUpParagraph(paragraph);
await offerFormTable(language);
forgetRemembered();
forgetMisses();
for (const paragraph of await bookTokens(language)) await lookUpParagraph(paragraph);

const index = JSON.parse(readFileSync(`public/dictionaries/${language}/index.json`, 'utf8')) as DictionaryIndex;
const book = createHash('sha256').update(readFileSync(`public/starters/${language}.epub`)).digest('hex').slice(0, 12);
const hasPage = (word: string) => linesOf(index, word)[0] !== `${word}\t`;
const otherSpellings = [...askedFor].map((word) => withOtherCapital(word, language)).filter(hasPage);
const words = [...new Set([...askedFor, ...otherSpellings])].filter((word) => !/[\t\n]/u.test(word)).sort();
const header = `# book ${book} dictionary ${dictionaryBuild(index)} format ${index.format}`;
const file = gzipSync([header, ...words.flatMap((word) => linesOf(index, word))].join('\n') + '\n', { level: 9 });
writeFileSync(`public/starters/definitions-${language}.txt.gz`, file);
console.log(`${language}: ${words.length} pages asked for, ${Math.round(file.length / 1024)} kB`);
process.exit(0);
