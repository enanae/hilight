/**
 * A language's dictionary downloaded to the device (offline-dictionary.ts): stored whole or not at all, and used for
 * lookups only when Wiktionary cannot answer, with entries that read like Wiktionary's own.
 */
import { gunzipSync, gzipSync, strToU8 } from 'fflate';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dictionaryAnsweredLately, fetchLemmas, forgetCompounds, lookupExact, lookupWord } from '../src/dictionary/lookup';
import { putDefinition } from '../src/vocab/db';
import { forgetMisses } from '../src/dictionary/wiktionary-lookup';
import { forgetRemembered } from '../src/dictionary/definition-memory';
import { resetNetworkState } from '../src/dictionary/network';
import {
  downloadDictionary,
  offlineSections,
  partFor,
  removeDictionary,
  storedDictionary,
  useDictionaryStorage,
  type DictionaryIndex,
  type DictionaryStorage,
} from '../src/dictionary/offline-dictionary';

vi.mock('../src/vocab/db', () => ({
  getDefinitionFrom: vi.fn(async () => null),
  putDefinition: vi.fn(async () => {}),
  deleteDefinitionsFrom: vi.fn(async () => {}),
}));

const BASE = 'http://test/hilight/dictionaries/';

/** A Cache API stand-in, in memory. */
class MemoryCache {
  entries = new Map<string, Uint8Array>();
  async match(request: RequestInfo | URL): Promise<Response | undefined> {
    const bytes = this.entries.get(String(request instanceof Request ? request.url : request));
    return bytes ? new Response(bytes as BodyInit) : undefined;
  }
  async put(request: RequestInfo | URL, response: Response): Promise<void> {
    this.entries.set(String(request), new Uint8Array(await response.arrayBuffer()));
  }
  async delete(request: RequestInfo | URL): Promise<boolean> {
    return this.entries.delete(String(request instanceof Request ? request.url : request));
  }
  async keys(): Promise<Request[]> {
    return [...this.entries.keys()].map((url) => new Request(url));
  }
  stored(): string[] {
    return [...this.entries.keys()].map((url) => url.slice(BASE.length)).sort();
  }
}

/** Lines as tools/build-dictionary.py writes them, sorted, in parts of `perPart` lines. */
const LINES = [
  'bajar\tVerb\tto go down, descend\tto lower',
  'bajo\tAdjective\tshort (of little height)\t(music) bass',
  'bajo\tPreposition\tunder (in both literal and figurative senses)',
  'bajo\tVerb\t@bajar@first-person singular present indicative of bajar',
  'bajísimo\tAdjective\t(music) very low',
  'casa\tNoun\thouse',
  'casa\tVerb\t@casar@third-person singular present indicative of casar',
  'casar\tVerb\tto marry',
];

function build(lines: string[], perPart: number, tag = 'a') {
  const files = new Map<string, Uint8Array>();
  const index: DictionaryIndex = { format: 1, language: 'es', entries: lines.length, bytes: 0, parts: [] };
  // As the tool does: a word's lines stay in one part.
  const word = (line: string) => line.split('\t')[0]!;
  const chunks: string[][] = [];
  for (const line of lines) {
    const last = chunks.at(-1);
    if (last && (last.length < perPart || word(last.at(-1)!) === word(line))) last.push(line);
    else chunks.push([line]);
  }
  chunks.forEach((chunk, n) => {
    const bytes = gzipSync(strToU8(chunk.join('\n') + '\n'));
    const file = `${tag}${n}.txt.gz`;
    files.set(file, bytes);
    index.parts.push({ first: word(chunk[0]!), file, bytes: bytes.length });
    index.bytes += bytes.length;
  });
  return { files, index };
}

function server(perPart = 2) {
  const state = { ...build(LINES, perPart), offline: false, fail: null as string | null, requests: [] as string[] };
  const cache = new MemoryCache();
  const storage: DictionaryStorage = {
    base: BASE,
    open: async () => cache as unknown as Cache,
    gunzip: async (bytes) => new TextDecoder().decode(gunzipSync(bytes)),
    fetch: async (url) => {
      state.requests.push(url);
      if (state.offline) throw new TypeError('Failed to fetch');
      const path = url.slice(BASE.length);
      if (path === 'es/index.json') return new Response(JSON.stringify(state.index));
      const file = state.files.get(path.replace(/^es\//, ''));
      if (!file || path.endsWith(state.fail ?? '\0')) return new Response('', { status: 404 });
      return new Response(file as BodyInit);
    },
  };
  useDictionaryStorage(storage);
  return { state, cache };
}

const fetchMock = vi.fn<typeof fetch>();
let wiktionaryReachable = false;

beforeEach(() => {
  wiktionaryReachable = false;
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset().mockImplementation(async (input) => {
    if (!wiktionaryReachable) throw new TypeError('Failed to fetch');
    const url = new URL(String(input));
    if (url.pathname.includes('/page/definition/')) {
      return new Response(JSON.stringify({ es: [{ partOfSpeech: 'Noun', language: 'Spanish', definitions: [{ definition: 'house, home (online)' }] }] }));
    }
    return new Response(JSON.stringify({ error: { code: 'missingtitle' } }));
  });
  forgetMisses();
  forgetCompounds();
  forgetRemembered();
  resetNetworkState();
});

afterEach(() => {
  useDictionaryStorage(null);
  vi.unstubAllGlobals();
});

describe('downloading a dictionary', () => {
  it('stores every part, then the index, and reads a word from its own part', async () => {
    const { cache } = server();
    expect(await storedDictionary('es')).toBeNull();
    const seen: number[] = [];
    expect(await downloadDictionary('es', { progress: (stored) => seen.push(stored) })).toBe('done');
    expect(cache.stored()).toEqual(['es/a0.txt.gz', 'es/a1.txt.gz', 'es/a2.txt.gz', 'es/index.json']);
    expect(seen.at(-1)).toBe((await storedDictionary('es'))!.bytes);
    const sections = await offlineSections('es', 'casa');
    expect(sections?.map((s) => s.partOfSpeech)).toEqual(['Noun', 'Verb']);
    expect(await offlineSections('es', 'perro')).toEqual([]);
  });

  it('stores no index when a part fails, so a half dictionary is never used', async () => {
    const { state, cache } = server();
    state.fail = 'a1.txt.gz';
    expect(await downloadDictionary('es')).toBe('failed');
    expect(cache.stored().includes('es/index.json')).toBe(false);
    expect(await offlineSections('es', 'casa')).toBeNull();
  });

  it('replaces an earlier build, keeping only the parts the new index names', async () => {
    const { state, cache } = server();
    await downloadDictionary('es');
    Object.assign(state, build(LINES, 4, 'b'));
    expect(await downloadDictionary('es')).toBe('done');
    expect(cache.stored()).toEqual(['es/b0.txt.gz', 'es/b1.txt.gz', 'es/index.json']);
    expect((await offlineSections('es', 'casar'))?.[0]?.definitions).toEqual(['to marry']);
  });

  it('is removed whole', async () => {
    const { cache } = server();
    await downloadDictionary('es');
    await removeDictionary('es');
    expect(cache.stored()).toEqual([]);
    expect(await storedDictionary('es')).toBeNull();
  });

  it('says offline when the site cannot be reached', async () => {
    const { state } = server();
    state.offline = true;
    vi.stubGlobal('navigator', { onLine: false });
    expect(await downloadDictionary('es')).toBe('offline');
  });
});

describe('the part that holds a word', () => {
  it('is the last part whose first word is not after it', () => {
    const { index } = build(LINES, 2);
    // a0: bajar, bajo; a1: bajísimo, casa; a2: casar.
    expect(partFor(index, 'bajar')?.file).toBe('a0.txt.gz');
    expect(partFor(index, 'bajo')?.file).toBe('a0.txt.gz');
    expect(partFor(index, 'casa')?.file).toBe('a1.txt.gz');
    expect(partFor(index, 'casi')?.file).toBe('a2.txt.gz');
    expect(partFor(index, 'abeja')).toBeNull();
  });
});

describe('looking a word up', () => {
  it('reads the downloaded dictionary when Wiktionary cannot be reached, with labels and dictionary forms as online', async () => {
    server();
    await downloadDictionary('es');
    const result = await lookupWord('es', 'bajo');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const texts = result.entry.definitions.map((d) => d.text);
    expect(texts).toContain('under (in both literal and figurative senses)');
    // The verb form leads to its dictionary form, whose definitions come from the same download.
    expect(result.entry.definitions.some((d) => d.formOf && /bajar/u.test(d.lemma ?? ''))).toBe(true);
    expect(JSON.stringify(result.entry)).toContain('to go down');
    const labelled = await lookupWord('es', 'bajísimo');
    expect(labelled.ok && labelled.entry.definitions[0]).toMatchObject({ text: 'very low', labels: ['music'] });
  });

  it('fails as before with no dictionary downloaded', async () => {
    server();
    const result = await lookupWord('es', 'casa');
    expect(result).toMatchObject({ ok: false, reason: 'offline' });
  });

  // Used as it was, the downloaded dictionary's answer stood in for Wiktionary's for good: once online again the word
  // still showed it, without the page's readings and headwords (17 Dec 2026).
  it('is kept marked as the download’s, and Wiktionary answers once it can be reached again', async () => {
    server();
    await downloadDictionary('es');
    vi.mocked(putDefinition).mockClear();
    const offline = await lookupWord('es', 'casa');
    expect(offline.ok && offline.entry.definitions[0]?.text).toBe('house');
    expect(vi.mocked(putDefinition).mock.calls.every(([, , , entry]) => entry.offline === true)).toBe(true);
    expect(await fetchLemmas('es', ['casa'])).toEqual(new Map());
    wiktionaryReachable = true;
    resetNetworkState();
    vi.mocked(putDefinition).mockClear();
    const online = await lookupWord('es', 'casa');
    expect(online.ok && online.entry.definitions[0]?.text).toBe('house, home (online)');
    expect(online.ok && online.entry.offline).toBeUndefined();
    expect(vi.mocked(putDefinition).mock.calls.some(([, word, , entry]) => word === 'casa' && entry.offline === undefined)).toBe(true);
  });

  // The answer of a dictionary on the device says nothing of the connection: taken for Wiktionary's, it made a phrase
  // with no translation offer a download instead of saying "you are offline" (why-none.ts).
  it('does not count as the dictionary answering, which says the device is online', async () => {
    server();
    await downloadDictionary('es');
    vi.stubGlobal('navigator', { onLine: false });
    resetNetworkState();
    expect((await lookupExact('es', ['casa'])).ok).toBe(true);
    expect(await lookupExact('es', ['de la casa'])).toMatchObject({ ok: false });
    expect(dictionaryAnsweredLately()).toBe(false);
  });

  it('asks Wiktionary first whenever it can be reached', async () => {
    server();
    await downloadDictionary('es');
    wiktionaryReachable = true;
    const result = await lookupWord('es', 'casa');
    expect(result.ok && result.entry.definitions[0]?.text).toBe('house, home (online)');
  });
});

/** A dictionary of the given lines for `language`, in one part, as the site would serve it. */
function serveOnePart(language: string, lines: string[]) {
  const key = (line: string) => line.split('\t')[0]!;
  const sorted = [...lines].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
  const bytes = gzipSync(strToU8(sorted.join('\n') + '\n'));
  const index: DictionaryIndex = { format: 1, language, entries: lines.length, bytes: bytes.length, parts: [{ first: key(sorted[0]!), file: 'p.txt.gz', bytes: bytes.length }] };
  const cache = new MemoryCache();
  useDictionaryStorage({
    base: BASE,
    open: async () => cache as unknown as Cache,
    gunzip: async (data) => new TextDecoder().decode(gunzipSync(data)),
    fetch: async (url) => (url.endsWith('/index.json') ? new Response(JSON.stringify(index)) : new Response(bytes as BodyInit)),
  });
}

describe('a form looked up offline', () => {
  // The export prints the dictionary form with its marks, and some with the gender after it (17 Dec 2026: 380,000 of
  // the 405,000 Russian form-of lines, and nearly every Arabic one, led to no meaning offline).
  it('leads to its dictionary form when the line prints it with Russian stress marks', async () => {
    serveOnePart('ru', ['утихать\tVerb\tto quiet down, to calm down', 'утихает\tVerb\t@утиха́ть@third-person singular present indicative imperfective of утиха́ть (utixátʹ)']);
    expect(await downloadDictionary('ru')).toBe('done');
    const result = await lookupWord('ru', 'утихает');
    expect(result.ok && result.entry.lemma).toBe('утихать');
    expect(result.ok && result.entry.lemmaDefinitions?.map((d) => d.text)).toEqual(['to quiet down, to calm down']);
  });

  it('leads to its dictionary form when the line prints it with Arabic vowels and a gender', async () => {
    serveOnePart('ar', ['دستوري\tAdjective\t(law, politics) constitutional', 'دستورية\tAdjective\t@دُسْتُورِيّ m@feminine singular of دُسْتُورِيّ m (dustūriyy, “constitutional”)']);
    expect(await downloadDictionary('ar')).toBe('done');
    const result = await lookupWord('ar', 'دستورية');
    expect(result.ok && result.entry.lemma).toBe('دستوري');
    expect(result.ok && result.entry.lemmaDefinitions?.map((d) => d.text)).toEqual(['constitutional']);
  });
});
