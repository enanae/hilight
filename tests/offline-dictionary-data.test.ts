/**
 * The downloadable dictionaries as built (public/dictionaries/, tools/build-dictionary.py), read as the app reads them
 * offline: what a reader of a Simplified Chinese book or a vowelled Arabic book gets with no connection.
 */
import { gunzipSync } from 'fflate';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetCompounds } from '../src/dictionary/compound-parts';
import { lookupWord } from '../src/dictionary/lookup';
import { forgetRemembered } from '../src/dictionary/definition-memory';
import { resetNetworkState } from '../src/dictionary/network';
import { downloadDictionary, offlineSections, useDictionaryStorage, type DictionaryIndex } from '../src/dictionary/offline-dictionary';
import { forgetMisses } from '../src/dictionary/wiktionary-lookup';

vi.mock('../src/vocab/db', () => ({
  getDefinitionFrom: vi.fn(async () => null),
  putDefinition: vi.fn(async () => {}),
  deleteDefinitionsFrom: vi.fn(async () => {}),
}));

const fs = await vi.importActual<{ readFileSync(path: string): Uint8Array; readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');
const BASE = 'http://test/hilight/dictionaries/';

/** The site's dictionaries, served from public/, into a cache in memory. */
function serveSite() {
  const cache = new Map<string, Uint8Array>();
  useDictionaryStorage({
    base: BASE,
    open: async () =>
      ({
        match: async (url: string) => (cache.has(url) ? new Response(cache.get(url)! as BodyInit) : undefined),
        put: async (url: string, response: Response) => void cache.set(url, new Uint8Array(await response.arrayBuffer())),
        delete: async (url: string) => cache.delete(url),
        keys: async () => [...cache.keys()].map((url) => new Request(url)),
      }) as unknown as Cache,
    gunzip: async (bytes) => new TextDecoder().decode(gunzipSync(bytes)),
    fetch: async (url) => new Response(fs.readFileSync(`public/dictionaries/${url.slice(BASE.length)}`) as BodyInit),
  });
}

function index(language: string): DictionaryIndex {
  return JSON.parse(fs.readFileSync(`public/dictionaries/${language}/index.json`, 'utf8')) as DictionaryIndex;
}

beforeEach(() => {
  // Wiktionary is out of reach: every answer is the download's.
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    }),
  );
  vi.stubGlobal('navigator', { onLine: false });
  resetNetworkState();
  forgetMisses();
  forgetCompounds();
  forgetRemembered();
  serveSite();
});

afterEach(() => {
  useDictionaryStorage(null);
  vi.unstubAllGlobals();
});

describe('the Chinese dictionary', () => {
  // Wiktionary defines most words under their Traditional spelling and points the Simplified page there, so the
  // download had 733 of the 2,000 most frequent words of a Simplified book (upd-6, 17 Dec 2026).
  it('has the most frequent words of a Simplified book', () => {
    const words = new Set<string>();
    for (const part of index('zh').parts) {
      const text = new TextDecoder().decode(gunzipSync(fs.readFileSync(`public/dictionaries/zh/${part.file}`)));
      for (const line of text.split('\n')) words.add(line.slice(0, line.indexOf('\t')));
    }
    const frequent = new TextDecoder()
      .decode(gunzipSync(fs.readFileSync('public/words/zh.txt.gz')))
      .split('\n')
      .slice(1)
      .map((line) => line.split('\t') as [string, string])
      .filter(([, count]) => count !== undefined)
      .sort((a, b) => Number(b[1]) - Number(a[1]))
      .slice(0, 2000)
      .map(([word]) => word);
    const missing = frequent.filter((word) => !words.has(word));
    // What is left are names (武汉市, 毛泽东), words of two words (这种, 找到) and mixed spellings (对於).
    expect(missing.length, missing.join(' ')).toBeLessThan(50);
    for (const word of ['为', '这', '说', '对', '来', '一个', '中国', '我们', '他们', '没有', '国家', '问题', '电话']) expect(words.has(word), word).toBe(true);
    // Both spellings still find the Traditional entry.
    for (const word of ['說', '國家', '電話']) expect(words.has(word), word).toBe(true);
  });

  it('gives a Simplified word the definitions of its Traditional spelling', async () => {
    expect(await downloadDictionary('zh')).toBe('done');
    const simplified = await offlineSections('zh', '说');
    const traditional = await offlineSections('zh', '說');
    expect(simplified?.[0]?.definitions[0]).toBe('to say; to speak');
    expect(simplified).toEqual(traditional);
    expect((await offlineSections('zh', '问题'))?.flatMap((s) => s.definitions).join(' ')).toMatch(/question|problem/u);
    const result = await lookupWord('zh', '电话');
    expect(result.ok && result.entry.definitions.map((d) => d.text).join(' ')).toMatch(/telephone/u);
  });
});

describe('the Japanese dictionary', () => {
  // Wiktionary's page for 飲む only points to のむ, and キリン to 麒麟: 43,000 such words were left out, and a book's
  // commonest verbs said that no definition was found (first pages of the free books, 27 Dec 2026).
  it('has the words whose page only points to another spelling, each with its own meanings', async () => {
    expect(await downloadDictionary('ja')).toBe('done');
    const first = async (word: string) => (await offlineSections('ja', word))?.[0]?.definitions[0];
    expect(await first('飲む')).toMatch(/^to drink/u);
    expect(await first('分かる')).toMatch(/understand/u);
    // 麒麟 is a creature of legend first; only its line for キリン is the animal.
    expect(await first('キリン')).toMatch(/^a giraffe/u);
    // A kana word that stands for several says which one each meaning is of.
    const living = (await offlineSections('ja', 'すむ'))?.flatMap((section) => section.definitions).join('\n');
    for (const meaning of ['【住む】 to live', '【済む】 to finish', '【澄む】 to become clear']) expect(living).toContain(meaning);
  });
});

describe('the Arabic dictionary', () => {
  // With no headwords the download could not pick the line by the printed vowels: كُتُب "books" showed كَتَبَ's
  // "to draw (figures)" first (upd-7, 17 Dec 2026).
  it('takes the line of a word printed with its vowels, as online', async () => {
    expect(index('ar').format).toBe(2);
    expect(await downloadDictionary('ar')).toBe('done');
    const books = await lookupWord('ar', 'كتب', { printed: 'كُتُب' });
    expect(books.ok).toBe(true);
    if (!books.ok) return;
    expect(books.entry.definitions.map((d) => d.text).join(' | ')).not.toMatch(/draw|write/u);
    expect(books.entry.lemma).toBe('كتاب');
    expect(books.entry.lemmaDefinitions?.map((d) => d.text).join(' ')).toMatch(/book/u);
    const wrote = await lookupWord('ar', 'كتب', { printed: 'كَتَبَ' });
    expect(wrote.ok && wrote.entry.definitions.map((d) => d.text).join(' ')).toMatch(/write/u);
  });
});
