import { beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetCompounds } from '../src/dictionary/compound-parts';
import { lookupWord, sharedLookupsRunning } from '../src/dictionary/lookup';
import { forgetMisses } from '../src/dictionary/wiktionary-lookup';
import { forgetRemembered } from '../src/dictionary/definition-memory';
import { deleteDefinitionsFrom, getDefinitionFrom, putDefinition } from '../src/vocab/db';

vi.mock('../src/vocab/db', () => ({
  getDefinitionFrom: vi.fn(async () => null),
  putDefinition: vi.fn(async () => {}),
  deleteDefinitionsFrom: vi.fn(async () => {}),
}));

const fetchMock = vi.fn<typeof fetch>();
const MISSING_PAGE = { error: { code: 'missingtitle', info: "The page you specified doesn't exist." } };

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

/** The word a request asks for: the definition endpoint's path or the page parameter. */
function wordOf(input: unknown): string {
  // The app's own files (public/forms/compounds.nb.txt.gz) are asked for by a path on the site.
  const url = new URL(String(input), 'https://hilight.test/');
  const rest = '/api/rest_v1/page/definition/';
  return url.pathname.startsWith(rest) ? decodeURIComponent(url.pathname.slice(rest.length)) : (url.searchParams.get('page') ?? '');
}

/** Words in `known` have a Norwegian entry; the rest are missing, and those `hang` picks answer only by failing when aborted. */
function route(known: Record<string, string>, hang: (word: string) => boolean = () => false): void {
  fetchMock.mockReset().mockImplementation((input, init) => {
    const word = wordOf(input);
    if (word === '') return Promise.resolve(new Response('', { status: 404 }));
    if (hang(word)) {
      return new Promise((_, reject) => {
        const fail = () => reject(new DOMException('aborted', 'AbortError'));
        if (init?.signal?.aborted) fail();
        init?.signal?.addEventListener('abort', fail);
      });
    }
    if (String(input).includes('/rest_v1/')) {
      const text = known[word];
      return Promise.resolve(text ? jsonResponse({ nb: [{ partOfSpeech: 'Noun', definitions: [{ definition: text }] }] }) : jsonResponse({}, 404));
    }
    return Promise.resolve(jsonResponse(MISSING_PAGE));
  });
}

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  vi.mocked(putDefinition).mockClear();
  forgetMisses();
  forgetCompounds();
  forgetRemembered();
});

describe('the deletion of old cached definitions', () => {
  // First in this file: it runs once per page.
  it('waits until the first lookup has returned', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    let answer: (entry: null) => void = () => {};
    vi.mocked(getDefinitionFrom).mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
    route({ hund: 'dog' });
    const pending = lookupWord('nb', 'hund');
    await Promise.resolve();
    expect(deleteDefinitionsFrom).not.toHaveBeenCalled();
    answer(null);
    expect((await pending).ok).toBe(true);
    expect(deleteDefinitionsFrom).not.toHaveBeenCalled();
    // jsdom has no requestIdleCallback, so the timer stands in for it.
    await vi.advanceTimersByTimeAsync(5000);
    expect(deleteDefinitionsFrom).toHaveBeenCalledWith(['wiktionary', 'wiktionary:2', 'wiktionary:3', 'wiktionary:4', 'wiktionary:5']);
    vi.useRealTimers();
  });
});

describe('a cancelled lookup', () => {
  /** The word and its own forms answer at once; the compound's parts wait. */
  const isPart = (word: string) => word !== '' && !word.startsWith('krigsakadem');

  it('cancels the part lookups of a compound and remembers nothing', async () => {
    route({}, isPart);
    const controller = new AbortController();
    const pending = lookupWord('nb', 'krigsakademiet', { signal: controller.signal });
    await vi.waitFor(() => expect(fetchMock.mock.calls.some(([input]) => isPart(wordOf(input)))).toBe(true));
    controller.abort();
    expect(await pending).toEqual({ ok: false, reason: 'offline' });
    // The requests stop once nobody has asked for the word for a moment (see shared-lookups.ts).
    const parts = fetchMock.mock.calls.filter(([input]) => isPart(wordOf(input)));
    await vi.waitFor(() => expect(parts.every(([, init]) => init?.signal?.aborted)).toBe(true), { timeout: 2000 });

    // Neither the compound nor its parts were remembered as missing.
    route({ krig: 'war', akademi: 'academy' });
    expect(await lookupWord('nb', 'krigsakademiet')).toMatchObject({ parts: [{ word: 'krig' }, { word: 'akademi' }] });
  });

  it('caches nothing when aborted before the answer arrives', async () => {
    route({}, () => true);
    const controller = new AbortController();
    const pending = lookupWord('nb', 'hund', { signal: controller.signal });
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());
    controller.abort();
    expect(await pending).toEqual({ ok: false, reason: 'offline' });
    // Asked again within a moment, the word would join the lookup on its way (see shared-lookups.ts); after it, it starts again.
    await vi.waitFor(() => expect(sharedLookupsRunning()).toBe(0), { timeout: 2000 });
    route({ hund: 'dog' });
    expect((await lookupWord('nb', 'hund')).ok).toBe(true);
    expect(putDefinition).toHaveBeenCalledTimes(1);
  });

  it('cancels the lemma lookup of an inflected form', async () => {
    const formOf = 'plural of <span class="form-of-definition-link"><a href="#">hund</a></span>';
    fetchMock.mockReset().mockImplementation((input, init) => {
      if (wordOf(input) === 'hunder') return Promise.resolve(jsonResponse({ nb: [{ partOfSpeech: 'Noun', definitions: [{ definition: formOf }] }] }));
      return new Promise((_, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))));
    });
    const controller = new AbortController();
    const pending = lookupWord('nb', 'hunder', { signal: controller.signal });
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    controller.abort();
    expect(await pending).toEqual({ ok: false, reason: 'offline' });
    expect(putDefinition).not.toHaveBeenCalled();
  });
});

describe('an entry kept under an earlier cache key', () => {
  it('is shown without waiting on the network, and a fresh copy is fetched and stored afterwards', async () => {
    const kept = { word: 'katt', phonetic: '', definitions: [{ partOfSpeech: 'Noun', text: 'cat (kept)' }] };
    vi.mocked(getDefinitionFrom).mockImplementation(async (_l, word) => (word === 'katt' ? { entry: kept, source: 'wiktionary:8' } : null));
    route({ katt: 'cat' });
    const found = await lookupWord('nb', 'katt');
    expect(found.ok && found.entry.definitions[0]?.text).toBe('cat (kept)');
    expect(fetchMock).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(putDefinition).toHaveBeenCalledWith('nb', 'katt', expect.stringMatching(/^wiktionary:/), expect.objectContaining({ word: 'katt' })));
    const again = await lookupWord('nb', 'katt');
    expect(again.ok && again.entry.definitions[0]?.text).toBe('cat');
    vi.mocked(getDefinitionFrom).mockReset().mockImplementation(async () => null);
  });
});
