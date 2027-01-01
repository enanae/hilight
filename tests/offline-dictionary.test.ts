/**
 * A language's dictionary downloaded to the device (offline-dictionary.ts): stored whole or not at all, and used for
 * lookups only when Wiktionary cannot answer, with entries that read like Wiktionary's own.
 */
import { gunzipSync, gzipSync, strToU8 } from 'fflate';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetCompounds } from '../src/dictionary/compound-parts';
import { dictionaryAnsweredLately, fetchLemmas, lookupExact, lookupWord } from '../src/dictionary/lookup';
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
  dictionaryBuild,
  type DictionaryIndex,
  type DictionaryStorage,
  definitionHtml,
} from '../src/dictionary/offline-dictionary';
import { dictionaryBuildOnSite, dropDictionary, updateDictionary } from '../src/app/offline-dictionaries';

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
  const state = { ...build(LINES, perPart), offline: false, fail: null as string | null, requests: [] as string[], gate: null as Promise<void> | null };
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
      if (state.gate) await state.gate;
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
    expect(await downloadDictionary('es')).toBe('server');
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
    await vi.waitFor(async () => {
      const online = await lookupWord('es', 'casa');
      expect(online.ok && online.entry.definitions[0]?.text).toBe('house, home (online)');
      expect(online.ok && online.entry.offline).toBeUndefined();
    });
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

  // Ane, 1 Jan 2027: "even if i download wiktionary i still have to wait".
  it('answers from the download with a connection too, and has Wiktionary’s page for the next look', async () => {
    server();
    await downloadDictionary('es');
    wiktionaryReachable = true;
    const first = await lookupWord('es', 'casa');
    expect(first.ok && first.entry.definitions[0]?.text).toBe('house');
    await vi.waitFor(async () => {
      const next = await lookupWord('es', 'casa');
      expect(next.ok && next.entry.definitions[0]?.text).toBe('house, home (online)');
    });
  });

  const keptFromWiktionary = (word: string) =>
    vi.mocked(putDefinition).mock.calls.some(([, kept, , entry]) => kept === word && !entry.offline);

  it('keeps Wiktionary’s page on the device after one look, so that it is there after a restart', async () => {
    server();
    await downloadDictionary('es');
    wiktionaryReachable = true;
    vi.mocked(putDefinition).mockClear();
    await lookupWord('es', 'casa');
    await vi.waitFor(() => expect(keptFromWiktionary('casa')).toBe(true));
  });

  it('renews a German word at the start of a sentence, which is looked up in both ways it can be written', async () => {
    serveOnePart('de', ['Morgen\tNoun\tmorning', 'morgen\tAdverb\ttomorrow']);
    await downloadDictionary('de');
    wiktionaryReachable = true;
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ de: [{ partOfSpeech: 'Noun', language: 'German', definitions: [{ definition: 'morning (online)' }] }] })));
    const atStart = { printed: 'Morgen', opening: true };
    const first = await lookupWord('de', 'morgen', atStart);
    expect(first.ok && first.entry.offline).toBe(true);
    await vi.waitFor(async () => {
      const next = await lookupWord('de', 'morgen', atStart);
      expect(next.ok && next.entry.offline).toBeUndefined();
      expect(JSON.stringify(next)).toContain('morning (online)');
    });
  });

  it('asks Wiktionary nothing for a word that is only looked up ahead', async () => {
    server();
    await downloadDictionary('es');
    wiktionaryReachable = true;
    vi.mocked(putDefinition).mockClear();
    await lookupWord('es', 'casa', { background: true });
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(keptFromWiktionary('casa')).toBe(false);
  });
});

/** A dictionary of the given lines for `language`, in one part, as the site would serve it. */
function serveOnePart(language: string, lines: string[], format = 1) {
  const key = (line: string) => line.split('\t')[0]!;
  const sorted = [...lines].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
  const bytes = gzipSync(strToU8(sorted.join('\n') + '\n'));
  const index: DictionaryIndex = { format, language, entries: lines.length, bytes: bytes.length, parts: [{ first: key(sorted[0]!), file: 'p.txt.gz', bytes: bytes.length }] };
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

  // Until 24 Dec 2026 6,700 Ukrainian and 400 Russian lines gave the verb's aspect as part of its name.
  it.each([
    ['uk', 'знає', 'знати', '@зна́ти impf@third-person singular present of зна́ти impf (znáty)'],
    ['ru', 'купила', 'купить', '@купи́ть pf@feminine singular past indicative of купи́ть pf (kupítʹ)'],
    ['uk', 'ефектував', 'ефектувати', '@ефектува́ти impf or pf@masculine singular past of ефектува́ти impf or pf (efektuváty)'],
  ])('leads to the verb when the line prints its aspect after it (%s %s)', async (language, form, verb, line) => {
    serveOnePart(language, [`${verb}\tVerb\tto do it`, `${form}\tVerb\t${line}`]);
    expect(await downloadDictionary(language)).toBe('done');
    const result = await lookupWord(language, form);
    expect(result.ok && result.entry.lemma).toBe(verb);
    expect(result.ok && result.entry.lemmaDefinitions?.map((d) => d.text)).toEqual(['to do it']);
  });

  it('keeps a second word that is no grammar mark', () => {
    expect(definitionHtml('@denkst du@contraction of denkst du', 'German', 'de')).toContain('title="denkst du"');
  });

  it('names the dictionary form behind a form of the word, and the first of two spellings', () => {
    expect(definitionHtml('@third active infinitive of ottaa@abessive of third active infinitive of ottaa', 'Finnish', 'fi')).toContain('title="ottaa"');
    expect(definitionHtml('@markkinat /markkina@adessive plural of markkinat', 'Finnish', 'fi')).toContain('title="markkinat"');
    expect(definitionHtml('@end of story@alternative form of end of story', 'English', 'en')).toContain('title="end of story"');
  });

  it.each([
    ['second/third-person singular single-possession possessive ablative of saat', 'saat'],
    ['feminine (singular) nominative of летний', 'летний'],
    ['third singular possessive of sıra', 'sıra'],
    ['third-person singular multiple-possession locative of açık', 'açık'],
  ])('knows a line that only names the form: %s', (line, word) => {
    expect(definitionHtml(line, 'Turkish', 'tr')).toContain(`title="${word}"`);
  });

  it('reads a line the export marked already once, without showing its marks (24 Dec 2026)', () => {
    expect(definitionHtml('@är@pronunciation spelling of är', 'Swedish', 'sv')).not.toContain('@');
    expect(definitionHtml('@अंदर@alternative spelling of अंदर (andar)', 'Hindi', 'hi')).toContain('title="अंदर"');
  });

  it('leaves out the gender printed after a Swedish sense', () => {
    expect(definitionHtml('heat, warmth (high temperature) c', 'Swedish', 'sv')).toBe('heat, warmth (high temperature)');
    expect(definitionHtml('the letter c', 'English', 'en')).toBe('the letter c');
  });
});

describe('a name in another case than its page, offline', () => {
  // "в Барселоні" showed "No definition was found" though Барселона has a page (new text, 24 Dec 2026).
  it.each([
    ['uk', 'Барселоні', 'Барселона\tProper noun\tBarcelona (a city in Spain)', 'Barcelona (a city in Spain)'],
    ['ru', 'Лондоном', 'Лондон\tProper noun\tLondon (the capital city of the United Kingdom)', 'London (the capital city of the United Kingdom)'],
  ])('is found by its dictionary form (%s %s)', async (language, printed, line, text) => {
    serveOnePart(language, [line]);
    expect(await downloadDictionary(language)).toBe('done');
    const result = await lookupWord(language, printed.toLocaleLowerCase(), { printed, opening: false });
    expect(result.ok && result.entry.definitions.map((d) => d.text)).toEqual([text]);
  });
});

describe('a line that only says which form of a word this is, offline', () => {
  it.each([
    ['uk', 'пліткуватиме', 'пліткувати', 'third-person singular synthetic future indicative of пліткува́ти impf (plitkuváty)'],
    ['pl', 'notesie', 'notes', 'vocative/locative singular of notes'],
    ['id', 'merenggang', 'renggang', 'active of renggang'],
    ['fi', 'puin', 'puida', 'first-person singular present/past indicative of puida'],
    ['tr', 'halatımıza', 'halat', 'first-person plural single-possession possessive dative of halat'],
    ['nl', 'uitkomt', 'uitkomen', 'second/third-person singular dependent-clause present indicative of uitkomen'],
    ['nl', 'afkwaamt', 'afkomen', 'second-person (gij) singular dependent-clause past indicative of afkomen'],
    ['nl', 'afbreke', 'afbreken', '(dated or formal) singular dependent-clause present subjunctive of afbreken'],
  ])('leads to the word it names, though the export does not mark it (%s %s)', async (language, form, word, line) => {
    serveOnePart(language, [`${word}\tNoun\tits meaning`, `${form}\tNoun\t${line}`]);
    expect(await downloadDictionary(language)).toBe('done');
    const result = await lookupWord(language, form);
    expect(result.ok && result.entry.lemma).toBe(word);
    expect(result.ok && result.entry.lemmaDefinitions?.map((d) => d.text)).toEqual(['its meaning']);
  });

  it.each(['degree of purity', 'plural of the same kind', 'past of a country', 'first of all', 'possession of weapons'])('keeps "%s" as a definition', (line) => {
    expect(definitionHtml(line, 'X', 'xx')).not.toContain('form-of-definition');
  });
});

describe('a line that only names another spelling of the word, offline', () => {
  it('leads an old German spelling and a Norwegian one that was replaced to the word they name', async () => {
    expect(definitionHtml('@Kuss which was deprecated in the spelling reform@Formerly standard spelling of Kuss which was deprecated in the spelling reform (Rechtschreibreform) of 1996.', 'German', 'de')).toContain('title="Kuss"');
    const replaced = definitionHtml('form removed by a 1982 spelling decision; superseded by musikal', 'Norwegian Bokmål', 'nb');
    expect(replaced).toContain('title="musikal"');
    expect(replaced).toContain('former spelling of');
  });

  // The gloss was cut at its semicolon, "evening meal”)", and the note on where a spelling is used was shown as its definition (26 Dec 2026).
  it.each([
    ['nb', 'kveldsmaten\tNoun\t@kveldsmat@definite singular of kveldsmat (“supper; evening meal”)', 'kveldsmaten', 'supper; evening meal'],
    ['pt', 'projecto\tNoun\tpre-reform spelling (used until 1990) of projeto; still used where the agreement hasn’t come into effect\nprojeto\tNoun\tproject', 'projecto', 'project'],
    ['pt', 'chegar\tVerb\tto arrive\nchegaram\tVerb\tthird-person plural preterite/pluperfect indicative of chegar', 'chegaram', 'to arrive'],
    ['it', "dimmi\tVerb\tcompound of di', the second-person singular imperative form of dire, with mi\ndire\tVerb\tto say", 'dimmi', 'to say'],
    ['it', 'vederlo\tVerb\tcompound of the infinitive vedere with lo\nvedere\tVerb\tto see', 'vederlo', 'to see'],
    ['tr', 'alabilmek\tNoun\tability participle of almak\nalmak\tVerb\tto take', 'alabilmek', 'to take'],
  ])('%s: what the line says of the word it names (%#)', async (language, lines, word, meaning) => {
    serveOnePart(language, lines.split('\n').sort());
    expect(await downloadDictionary(language)).toBe('done');
    const result = await lookupWord(language, word);
    const shown = result.ok ? [...(result.entry.lemmaDefinitions ?? []), ...result.entry.definitions].map((d) => d.text) : [];
    expect(shown).toContain(meaning);
    expect(shown.filter((text) => text.startsWith('still used') || text.endsWith('”)') && !text.includes('“'))).toEqual([]);
  });

  // The export does not mark these as pointers, so "văn hóa" showed the name of a spelling and no meaning (24 Dec 2026).
  it('leads to the word it names, as on Wiktionary\'s page', async () => {
    serveOnePart('vi', ['văn hoá\tNoun\tculture', 'văn hóa\tNoun\tTraditional tone placement spelling of văn hoá.']);
    expect(await downloadDictionary('vi')).toBe('done');
    const result = await lookupWord('vi', 'văn hóa');
    expect(result.ok && result.entry.lemma).toBe('văn hoá');
    expect(result.ok && result.entry.lemmaDefinitions?.map((d) => d.text)).toEqual(['culture']);
  });

  it.each([
    ['post-1990 spelling of naître', 'naître'],
    ['(informal) nuqtaless form of आख़री (āxrī)', 'आख़री'],
    ['Traditional tone placement spelling of cộng hoà liên bang (“federal republic”).', 'cộng hoà liên bang'],
    ['Former spelling of Akt which is no longer standard.', 'Akt'],
    ['pre-reform spelling (used until 1943 in Brazil and 1990 in Portugal) of ação; still used where the agreement hasn’t come into effect', 'ação'],
    ['(Mandarin) erhua form of 雜貨鋪／杂货铺 (záhuòpù)', '雜貨鋪'],
  ])('reads %s as naming %s', (line, word) => {
    const link = /form-of-definition-link.*title="([^"]*)"/u.exec(definitionHtml(line, 'X', 'xx'));
    expect(link?.[1]).toBe(word);
  });

  it.each(['a form of punishment', 'to sterilize a woman as a form of punishment', 'system of government, form of government', 'respectful form of address for any elder man', 'Combined form of oby + -m'])(
    'keeps %s as a definition',
    (line) => {
      expect(definitionHtml(line, 'X', 'xx')).not.toContain('form-of');
    },
  );
});

describe('an Arabic word printed with its vowels, offline', () => {
  // The download had no headwords, so كُتُب "books" showed كَتَبَ "to draw (figures)" first (upd-7, 17 Dec 2026).
  // Format 2 gives each line its headword, and the line is chosen by it as online (arabic-vowels.ts).
  const LINES_AR = [
    'كتب\tVerb\tكَتَبَ\tto draw (figures)\tto write',
    'كتب\tNoun\tكَتْب\t@كَتَبَ@verbal noun of كَتَبَ (kataba)',
    'كتب\tNoun\tكُتُب\t@كِتَاب@plural of كِتَاب (kitāb)',
    'كتاب\tNoun\tكِتَاب\tbook',
  ];

  it('takes the lines whose headword has the printed vowels', async () => {
    serveOnePart('ar', LINES_AR, 2);
    expect(await downloadDictionary('ar')).toBe('done');
    const books = await lookupWord('ar', 'كتب', { printed: 'كُتُب' });
    expect(books.ok).toBe(true);
    if (!books.ok) return;
    expect(books.entry.definitions.map((d) => d.text).join(' | ')).not.toMatch(/draw|write|verbal noun/u);
    expect(books.entry.lemma).toBe('كتاب');
    expect(books.entry.lemmaDefinitions?.map((d) => d.text)).toEqual(['book']);
    const wrote = await lookupWord('ar', 'كتب', { printed: 'كَتَبَ' });
    expect(wrote.ok && wrote.entry.definitions[0]?.text).toBe('to draw (figures)');
  });

  it('keeps every line for the word printed without vowels, and never shows a headword as a definition', async () => {
    serveOnePart('ar', LINES_AR, 2);
    await downloadDictionary('ar');
    const sections = await offlineSections('ar', 'كتب');
    expect(sections?.map((s) => [s.partOfSpeech, s.headword])).toEqual([
      ['Verb', 'كَتَبَ'],
      ['Noun', 'كَتْب'],
      ['Noun', 'كُتُب'],
    ]);
    expect(JSON.stringify(sections)).not.toContain('"كُتُب"]');
    expect(sections?.[0]?.definitions).toEqual(['to draw (figures)', 'to write']);
  });
});

describe('a dictionary downloaded before the site rebuilt it', () => {
  it('is replaced in the background when a book opens online, the old one answering until the new one is whole', async () => {
    const { state, cache } = server();
    await downloadDictionary('es');
    const old = dictionaryBuild((await storedDictionary('es'))!);
    expect(old).not.toBe(dictionaryBuildOnSite('es'));
    Object.assign(state, build(LINES, 4, 'b'));
    state.fail = 'b1.txt.gz';
    // A failed update says nothing and keeps the stored dictionary whole, with what arrived of the new one for next time.
    expect(await updateDictionary('es')).toBe('server');
    expect(cache.stored()).toEqual(['es/a0.txt.gz', 'es/a1.txt.gz', 'es/a2.txt.gz', 'es/b0.txt.gz', 'es/index.json']);
    expect((await offlineSections('es', 'casar'))?.[0]?.definitions).toEqual(['to marry']);
    state.fail = null;
    expect(await updateDictionary('es')).toBe('done');
    expect(cache.stored()).toEqual(['es/b0.txt.gz', 'es/b1.txt.gz', 'es/index.json']);
    // The site's build is stored now: nothing more to download, even where this app expects another build.
    state.requests.length = 0;
    expect(await updateDictionary('es')).toBeNull();
    expect(state.requests.filter((url) => url.endsWith('.txt.gz'))).toEqual([]);
  });

  it('is left alone with none stored, offline, or when it is the build this app came with', async () => {
    const { state } = server();
    expect(await updateDictionary('es')).toBeNull();
    await downloadDictionary('es');
    vi.stubGlobal('navigator', { onLine: false });
    resetNetworkState();
    Object.assign(state, build(LINES, 4, 'b'));
    expect(await updateDictionary('es')).toBeNull();
    expect(await updateDictionary('xx')).toBeNull();
  });

  it('stores nothing when Remove is pressed while it downloads', async () => {
    const { state, cache } = server();
    await downloadDictionary('es');
    Object.assign(state, build(LINES, 1, 'b'));
    let open = () => {};
    state.gate = new Promise((resolve) => (open = resolve));
    const update = updateDictionary('es');
    await vi.waitFor(() => expect(state.requests.some((url) => url.endsWith('b0.txt.gz'))).toBe(true));
    const removed = dropDictionary('es');
    open();
    await Promise.all([removed, update]);
    expect(cache.stored()).toEqual([]);
    expect(await storedDictionary('es')).toBeNull();
  });
});
