import { beforeEach, describe, expect, it, vi } from 'vitest';
import { customUrl, parseCustom } from '../src/dictionary/custom';
import { fetchLemmas, lookupWord } from '../src/dictionary/lookup';
import { getDictionarySetting, setDictionarySetting } from '../src/dictionary/settings';
import { lemmaFrom, parseWiktionary, wiktionaryUrl } from '../src/dictionary/wiktionary';
import { getDefinition, putDefinition } from '../src/vocab/db';

vi.mock('../src/vocab/db', () => ({
  getDefinition: vi.fn(async () => null),
  putDefinition: vi.fn(async () => {}),
}));

const SETTINGS_KEY = 'hilight-dict-settings';

const libroResponse = {
  es: [{ partOfSpeech: 'Noun', definitions: [{ definition: 'a <b>book</b>' }, { definition: 'a volume' }] }],
};

const formOfResponse = {
  es: [
    {
      partOfSpeech: 'Verb',
      definitions: [
        {
          definition:
            'third-person plural future of <span class="form-of-definition-link"><a href="#">desaparecer</a></span>',
        },
      ],
    },
  ],
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  localStorage.clear();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  vi.mocked(getDefinition).mockReset().mockResolvedValue(null);
  vi.mocked(putDefinition).mockReset().mockResolvedValue();
});

describe('wiktionary parsing', () => {
  it('builds the definition URL with the word encoded', () => {
    expect(wiktionaryUrl('año')).toBe('https://en.wiktionary.org/api/rest_v1/page/definition/a%C3%B1o');
  });

  it('reads a plain entry and strips HTML', () => {
    expect(parseWiktionary(libroResponse, 'es', 'libro')).toEqual({
      word: 'libro',
      phonetic: '',
      definitions: [
        { partOfSpeech: 'Noun', text: 'a book' },
        { partOfSpeech: 'Noun', text: 'a volume' },
      ],
    });
  });

  it('leaves out the CSS that Wiktionary embeds in a definition', () => {
    const data = {
      en: [{ partOfSpeech: 'Noun', definitions: [{ definition: 'The early part of the day. <style>.mw-parser-output .x{color:red}</style>' }] }],
    };
    expect(parseWiktionary(data, 'en', 'morning')?.definitions[0]?.text).toBe('The early part of the day.');
  });

  it('sets the lemma of a form-of entry', () => {
    const entry = parseWiktionary(formOfResponse, 'es', 'desaparecerán');
    expect(entry?.lemma).toBe('desaparecer');
    expect(entry?.definitions[0]?.text).toBe('third-person plural future of desaparecer');
  });

  it('takes at most 3 definitions per part of speech and 6 in all', () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => ({ definition: `d${i}` }));
    const data = {
      en: [
        { partOfSpeech: 'Noun', definitions: many(5) },
        { partOfSpeech: 'Verb', definitions: many(5) },
        { partOfSpeech: 'Adjective', definitions: many(5) },
      ],
    };
    const entry = parseWiktionary(data, 'en', 'x');
    expect(entry?.definitions).toHaveLength(6);
    expect(entry?.definitions.filter((d) => d.partOfSpeech === 'Noun')).toHaveLength(3);
  });

  it('takes Bokmål entries from "other" by language name', () => {
    const data = {
      other: [
        { language: 'Danish', partOfSpeech: 'Noun', definitions: [{ definition: 'danish sense' }] },
        { language: 'Norwegian Bokmål', partOfSpeech: 'Noun', definitions: [{ definition: 'bokmål sense' }] },
      ],
    };
    expect(parseWiktionary(data, 'nb', 'bok')?.definitions).toEqual([{ partOfSpeech: 'Noun', text: 'bokmål sense' }]);
  });

  it('returns null when the response only has another language', () => {
    expect(parseWiktionary(libroResponse, 'fr', 'libro')).toBeNull();
    expect(parseWiktionary({ other: [{ language: 'Danish', definitions: [{ definition: 'x' }] }] }, 'nb', 'x')).toBeNull();
    expect(parseWiktionary('nonsense', 'es', 'libro')).toBeNull();
  });

  it('names the lemma, the word itself, or null', () => {
    expect(lemmaFrom(formOfResponse, 'es', 'desaparecerán')).toBe('desaparecer');
    expect(lemmaFrom(libroResponse, 'es', 'libro')).toBe('libro');
    expect(lemmaFrom(libroResponse, 'fr', 'libro')).toBeNull();
  });
});

describe('custom dictionaries', () => {
  it('fills in the word and language placeholders', () => {
    expect(customUrl('https://d.example/{lang}/{word}', 'es', 'año')).toBe('https://d.example/es/a%C3%B1o');
  });

  it('reads the meanings shape', () => {
    const data = [
      { word: 'run', phonetic: '/rʌn/', meanings: [{ partOfSpeech: 'verb', definitions: [{ definition: 'move fast' }] }] },
    ];
    expect(parseCustom(data, 'run')).toEqual({
      word: 'run',
      phonetic: '/rʌn/',
      definitions: [{ partOfSpeech: 'verb', text: 'move fast' }],
    });
  });

  it('reads the meaning map, flat list, single definition and plain string shapes', () => {
    expect(parseCustom({ meaning: { noun: [{ definition: 'a thing' }] } }, 'w')?.definitions).toEqual([
      { partOfSpeech: 'noun', text: 'a thing' },
    ]);
    expect(parseCustom({ definitions: [{ partOfSpeech: 'adj', text: 'big' }] }, 'w')?.definitions).toEqual([
      { partOfSpeech: 'adj', text: 'big' },
    ]);
    expect(parseCustom({ definition: 'one sense', pronunciation: 'wuh' }, 'w')).toMatchObject({
      word: 'w',
      phonetic: 'wuh',
      definitions: [{ partOfSpeech: '', text: 'one sense' }],
    });
    expect(parseCustom('just text', 'w')?.definitions).toEqual([{ partOfSpeech: '', text: 'just text' }]);
  });

  it('returns null when there are no definitions', () => {
    expect(parseCustom({}, 'w')).toBeNull();
    expect(parseCustom([], 'w')).toBeNull();
    expect(parseCustom({ meanings: [] }, 'w')).toBeNull();
  });
});

describe('dictionary settings', () => {
  it('is null by default', () => {
    expect(getDictionarySetting('es')).toBeNull();
  });

  it('round-trips a custom dictionary in the legacy shape', () => {
    setDictionarySetting('es', { customUrl: 'https://d.example/{word}' });
    expect(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '')).toEqual({
      es: { provider: 'custom', urlTemplate: 'https://d.example/{word}' },
    });
    expect(getDictionarySetting('es')).toEqual({ customUrl: 'https://d.example/{word}' });
  });

  it('removes only that language when reset to Wiktionary', () => {
    setDictionarySetting('es', { customUrl: 'https://a/{word}' });
    setDictionarySetting('fr', { customUrl: 'https://b/{word}' });
    setDictionarySetting('es', null);
    expect(getDictionarySetting('es')).toBeNull();
    expect(getDictionarySetting('fr')).not.toBeNull();
  });

  it('reads legacy shapes: a template without provider is custom, other providers are not', () => {
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({
        de: { urlTemplate: 'https://d/{word}' },
        en: { provider: 'free-dict' },
        fr: { provider: 'wiktionary', urlTemplate: 'https://f/{word}' },
        it: { provider: 'custom', urlTemplate: '' },
      }),
    );
    expect(getDictionarySetting('de')).toEqual({ customUrl: 'https://d/{word}' });
    expect(getDictionarySetting('en')).toBeNull();
    expect(getDictionarySetting('fr')).toBeNull();
    expect(getDictionarySetting('it')).toBeNull();
  });

  it('ignores corrupt storage', () => {
    localStorage.setItem(SETTINGS_KEY, '{nope');
    expect(getDictionarySetting('es')).toBeNull();
  });
});

describe('lookupWord', () => {
  it('fetches from Wiktionary and caches the entry', async () => {
    fetchMock.mockResolvedValue(jsonResponse(libroResponse));
    const result = await lookupWord('es', 'libro');
    expect(result).toMatchObject({ ok: true, entry: { word: 'libro' } });
    expect(fetchMock).toHaveBeenCalledWith(wiktionaryUrl('libro'), expect.anything());
    expect(putDefinition).toHaveBeenCalledWith('es', 'libro', 'wiktionary', expect.objectContaining({ word: 'libro' }));
  });

  it('returns a cached entry without a request', async () => {
    const entry = { word: 'libro', phonetic: '', definitions: [{ partOfSpeech: 'Noun', text: 'book' }] };
    vi.mocked(getDefinition).mockResolvedValue(entry);
    expect(await lookupWord('es', 'libro')).toEqual({ ok: true, entry });
    expect(getDefinition).toHaveBeenCalledWith('es', 'libro', 'wiktionary');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('skips the cache when fresh is set', async () => {
    vi.mocked(getDefinition).mockResolvedValue({ word: 'libro', phonetic: '', definitions: [] });
    fetchMock.mockResolvedValue(jsonResponse(libroResponse));
    await lookupWord('es', 'libro', { fresh: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('survives a failing cache', async () => {
    vi.mocked(getDefinition).mockRejectedValue(new Error('idb'));
    vi.mocked(putDefinition).mockRejectedValue(new Error('idb'));
    fetchMock.mockResolvedValue(jsonResponse(libroResponse));
    expect((await lookupWord('es', 'libro')).ok).toBe(true);
  });

  it('also fetches the definitions of the lemma of an inflected form', async () => {
    fetchMock.mockImplementation(async (url) =>
      String(url).endsWith('desaparecer')
        ? jsonResponse({ es: [{ partOfSpeech: 'Verb', definitions: [{ definition: 'to disappear' }] }] })
        : jsonResponse(formOfResponse),
    );
    const result = await lookupWord('es', 'desaparecerán');
    expect(result).toMatchObject({
      ok: true,
      entry: { lemma: 'desaparecer', lemmaDefinitions: [{ partOfSpeech: 'Verb', text: 'to disappear' }] },
    });
  });

  it('keeps the entry when the lemma request fails', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(formOfResponse))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const result = await lookupWord('es', 'desaparecerán');
    expect(result.ok && result.entry.lemmaDefinitions).toBeUndefined();
    expect(result.ok).toBe(true);
  });

  it('uses the custom URL and caches under its source', async () => {
    setDictionarySetting('es', { customUrl: 'https://d.example/{lang}/{word}' });
    fetchMock.mockResolvedValue(jsonResponse({ definition: 'a book' }));
    const result = await lookupWord('es', 'libro');
    expect(fetchMock).toHaveBeenCalledWith('https://d.example/es/libro', expect.anything());
    expect(result).toMatchObject({ ok: true, entry: { word: 'libro' } });
    expect(putDefinition).toHaveBeenCalledWith('es', 'libro', 'custom:https://d.example/{lang}/{word}', expect.anything());
  });

  it('reports offline when the request fails', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    expect(await lookupWord('es', 'libro')).toEqual({ ok: false, reason: 'offline' });
  });

  it('reports offline when the request times out', async () => {
    vi.useFakeTimers();
    try {
      fetchMock.mockImplementation(
        (_url, init) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
          }),
      );
      const pending = lookupWord('es', 'libro');
      await vi.advanceTimersByTimeAsync(8000);
      expect(await pending).toEqual({ ok: false, reason: 'offline' });
    } finally {
      vi.useRealTimers();
    }
  });

  it('reports not-found for an error status, an empty answer and a bad body', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ title: 'Not found' }, 404));
    expect(await lookupWord('es', 'zzz')).toEqual({ ok: false, reason: 'not-found' });
    fetchMock.mockResolvedValueOnce(jsonResponse({ fr: [] }));
    expect(await lookupWord('es', 'zzz')).toEqual({ ok: false, reason: 'not-found' });
    fetchMock.mockResolvedValueOnce(new Response('<html>', { status: 200 }));
    expect(await lookupWord('es', 'zzz')).toEqual({ ok: false, reason: 'not-found' });
    expect(putDefinition).not.toHaveBeenCalled();
  });
});

describe('fetchLemmas', () => {
  it('maps lemmas, the word itself and missing entries, and leaves failed words out', async () => {
    fetchMock.mockImplementation(async (url) => {
      const word = decodeURIComponent(String(url).split('/').pop() ?? '');
      if (word === 'desaparecerán') return jsonResponse(formOfResponse);
      if (word === 'libro') return jsonResponse(libroResponse);
      if (word === 'zzz') return jsonResponse({ title: 'Not found' }, 404);
      if (word === 'broken') return jsonResponse({}, 500);
      throw new TypeError('Failed to fetch');
    });
    const lemmas = await fetchLemmas('es', ['desaparecerán', 'libro', 'zzz', 'broken', 'offline']);
    expect(lemmas).toEqual(
      new Map([
        ['desaparecerán', 'desaparecer'],
        ['libro', 'libro'],
        ['zzz', null],
      ]),
    );
  });

  it('runs at most 5 requests at a time', async () => {
    let active = 0;
    let peak = 0;
    fetchMock.mockImplementation(async () => {
      active++;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 5));
      active--;
      return jsonResponse(libroResponse);
    });
    const words = Array.from({ length: 20 }, (_, i) => `w${i}`);
    const lemmas = await fetchLemmas('es', words);
    expect(lemmas.size).toBe(20);
    expect(peak).toBe(5);
  });

  it('stops early when the signal aborts', async () => {
    const controller = new AbortController();
    fetchMock.mockImplementation(async () => {
      controller.abort();
      return jsonResponse(libroResponse);
    });
    const words = Array.from({ length: 20 }, (_, i) => `w${i}`);
    const lemmas = await fetchLemmas('es', words, { signal: controller.signal });
    expect(lemmas.size).toBeLessThanOrEqual(5);
    expect(fetchMock.mock.calls.length).toBeLessThanOrEqual(5);
  });
});
