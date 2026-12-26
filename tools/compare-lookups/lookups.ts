/**
 * Looks up a list of words with this version's code, in every situation a reader may be in, and writes down each
 * answer and the requests made for it. compare.mjs runs it once for each of the two versions it compares.
 *
 *   node --import ./tools/compare-lookups/browser-parts.mjs <bundle> <language> <words.json> <answers.json>
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { offerFormTable, useFormsStorage } from '../../src/app/form-tables';
import { resumeEndpoint } from '../../src/dictionary/definition-endpoint';
import { forgetRemembered } from '../../src/dictionary/definition-memory';
import { forgetCompounds } from '../../src/dictionary/compound-parts';
import { fetchLemmas, lookupExact, lookupWord } from '../../src/dictionary/lookup';
import { resetNetworkState } from '../../src/dictionary/network';
import { downloadDictionary, useDictionaryStorage } from '../../src/dictionary/offline-dictionary';
import { setDictionarySetting } from '../../src/dictionary/settings';
import { forgetMisses } from '../../src/dictionary/wiktionary-lookup';
import { Answers, OWN_DICTIONARY, readRecorded, type Connection } from './answers';

interface WordToLookUp {
  word: string;
  /** As the page prints it, whether it starts a sentence there, and the text before it: absent for a word from a list. */
  printed?: string;
  opening?: boolean;
  before?: string;
}

interface WordList {
  words: WordToLookUp[];
  phrases: string[];
}

interface Outcome {
  answer: unknown;
  requests: string[];
}

const RECORDED = ['tools/first-page-check/recorded/wiktionary.json.gz', 'tools/compare-lookups/recorded.json.gz'];
const VOCABULARY_DATABASE = 'hilight-vocab';
const DEFINITIONS_STORE = 'definition-cache';
const SITE = 'http://localhost/';

const [language, wordsPath, outPath] = process.argv.slice(2);
if (!language || !wordsPath || !outPath) throw new Error('usage: lookups <language> <words.json> <answers.json>');
const { words, phrases } = JSON.parse(readFileSync(wordsPath, 'utf8')) as WordList;
const answers = new Answers(language, readRecorded(RECORDED));
globalThis.fetch = answers.fetch as typeof fetch;

/** A cache kept in memory, for the downloaded dictionary and the tables of forms. */
function memoryCache(): Cache {
  const kept = new Map<string, Uint8Array>();
  return {
    match: async (url: string) => (kept.has(url) ? new Response(kept.get(url) as BodyInit) : undefined),
    put: async (url: string, response: Response) => void kept.set(url, new Uint8Array(await response.arrayBuffer())),
    delete: async (url: string) => kept.delete(url),
    keys: async () => [...kept.keys()].map((url) => new Request(url)),
  } as unknown as Cache;
}

const gunzip = async (bytes: Uint8Array) => gunzipSync(bytes).toString('utf8');

function storageIn(folder: string) {
  const cache = memoryCache();
  return { base: `${SITE}${folder}/`, open: async () => cache, gunzip, fetch: answers.fetch };
}

/** Long enough for what a lookup leaves running when it answers: the definition being stored, other forms' answers. */
async function settled(): Promise<void> {
  for (let turn = 0; turn < 12; turn++) await new Promise((resolve) => setImmediate(resolve));
}

function connect(connection: Connection): void {
  answers.connection = connection;
  Object.defineProperty(navigator, 'onLine', { value: connection !== 'offline', configurable: true });
  resetNetworkState();
}

/** Empties the store of definitions looked up before; the app itself never needs to. */
function clearDefinitions(): Promise<void> {
  return new Promise((resolve, reject) => {
    const opening = indexedDB.open(VOCABULARY_DATABASE);
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => {
      const database = opening.result;
      const clearing = database.transaction(DEFINITIONS_STORE, 'readwrite');
      clearing.objectStore(DEFINITIONS_STORE).clear();
      clearing.oncomplete = () => {
        database.close();
        resolve();
      };
      clearing.onerror = () => reject(clearing.error);
    };
  });
}

function forgetSession(): void {
  resumeEndpoint();
  forgetMisses();
  forgetCompounds();
  forgetRemembered();
}

async function outcomeOf(look: () => Promise<unknown>): Promise<Outcome> {
  const answer = await look().catch((error: unknown) => ({ threw: String(error) }));
  await settled();
  return { answer: answer instanceof Map ? [...answer] : answer, requests: answers.takeRequests() };
}

type LookUpOptions = NonNullable<Parameters<typeof lookupWord>[2]>;

const looked = ({ word, ...print }: WordToLookUp, options: LookUpOptions = {}) => lookupWord(language!, word, { ...print, ...options });

/** A look-up the reader leaves as its `count`th request is made. "Try again" stops at once; others go on for a moment. */
function leftAtRequest(count: number, word: WordToLookUp, options: LookUpOptions = {}): Promise<unknown> {
  const controller = new AbortController();
  let made = 0;
  answers.listen(() => {
    if (++made === count) controller.abort();
  });
  return looked(word, { ...options, signal: controller.signal }).finally(() => answers.listen(null));
}

type Outcomes = Record<string, Outcome>;

/** "Try again", which also counts the requests it makes. */
async function lookedAfresh(word: WordToLookUp): Promise<unknown> {
  let counted = 0;
  const result = await looked(word, { fresh: true, onRequest: () => counted++ });
  return { result, counted };
}

async function lookedInOwnDictionary(word: WordToLookUp): Promise<unknown> {
  setDictionarySetting(language!, { customUrl: `${OWN_DICTIONARY}{word}` });
  return looked(word).finally(() => setDictionarySetting(language!, null));
}

interface Situation {
  connection: Connection;
  /** What is left of the situation before: the definitions stored on the device, or those in memory too. */
  keeps?: 'stored' | 'everything';
  lookUp(word: WordToLookUp): Promise<unknown>;
}

const SITUATIONS: Record<string, Situation> = {
  'first time': { connection: 'online', lookUp: looked },
  'a moment later': { connection: 'online', keeps: 'everything', lookUp: looked },
  'looked up before': { connection: 'online', keeps: 'stored', lookUp: looked },
  'tried again': { connection: 'online', keeps: 'stored', lookUp: lookedAfresh },
  'Wiktionary busy': { connection: 'busy', lookUp: looked },
  'looked up while busy': { connection: 'online', keeps: 'stored', lookUp: looked },
  'left at the first request': { connection: 'online', lookUp: (word) => leftAtRequest(1, word) },
  'left at the second request, trying again': { connection: 'online', lookUp: (word) => leftAtRequest(2, word, { fresh: true }) },
  'left at the fourth request, trying again': { connection: 'online', lookUp: (word) => leftAtRequest(4, word, { fresh: true }) },
  'again after leaving': { connection: 'online', keeps: 'everything', lookUp: looked },
  'asked for twice at once': { connection: 'online', lookUp: (word) => Promise.all([looked(word), looked(word)]) },
  'exactly this word': { connection: 'online', lookUp: ({ word }) => lookupExact(language!, [word]) },
  'exactly this word, Wiktionary busy': { connection: 'busy', lookUp: ({ word }) => lookupExact(language!, [word]) },
  'dictionary form only': { connection: 'online', lookUp: ({ word }) => fetchLemmas(language!, [word]) },
  'in a dictionary the reader set up': { connection: 'online', lookUp: lookedInOwnDictionary },
  'offline, nothing downloaded': { connection: 'offline', lookUp: looked },
};

const SITUATIONS_ONCE_DOWNLOADED: Record<string, Situation> = {
  'offline, dictionary downloaded': { connection: 'offline', lookUp: looked },
  'online again': { connection: 'online', keeps: 'stored', lookUp: looked },
  'dictionary form only, dictionary downloaded': { connection: 'offline', lookUp: ({ word }) => fetchLemmas(language!, [word]) },
  'Wiktionary busy, dictionary downloaded': { connection: 'busy', lookUp: looked },
};

async function lookUpWord(word: WordToLookUp, situations: Record<string, Situation>): Promise<Outcomes> {
  const outcomes: Outcomes = {};
  for (const [name, { connection, keeps, lookUp }] of Object.entries(situations)) {
    if (keeps !== 'everything') forgetSession();
    if (!keeps) await clearDefinitions();
    connect(connection);
    outcomes[name] = await outcomeOf(() => lookUp(word));
  }
  return outcomes;
}

async function lookUpPhrase(phrase: string): Promise<Outcomes> {
  forgetSession();
  await clearDefinitions();
  connect('online');
  return {
    'the phrase alone': await outcomeOf(() => lookupExact(language!, [phrase, phrase.toLocaleLowerCase(language)])),
    'as a word': await outcomeOf(() => lookupWord(language!, phrase)),
  };
}

const labelOf = ({ word, printed, opening, before }: WordToLookUp) => (printed === undefined ? word : `${word} (printed ${printed}${opening ? ', first in its sentence' : ''}, after "${before ?? ''}")`);

useDictionaryStorage(storageIn('dictionaries'));
useFormsStorage(storageIn('forms'));
await offerFormTable(language);
const found: Record<string, Outcomes> = {};
// The first look-up also loads the language's lists: made once before anything is written down.
if (words[0]) await outcomeOf(() => looked(words[0]!));
for (const word of words) found[labelOf(word)] = await lookUpWord(word, SITUATIONS);
for (const phrase of phrases) found[`phrase: ${phrase}`] = await lookUpPhrase(phrase);
connect('online');
const downloaded = await downloadDictionary(language);
if (downloaded !== 'done') throw new Error(`the ${language} dictionary was not downloaded: ${downloaded}`);
for (const word of words) Object.assign(found[labelOf(word)]!, await lookUpWord(word, SITUATIONS_ONCE_DOWNLOADED));
writeFileSync(outPath, JSON.stringify(found));
process.exit(0);
