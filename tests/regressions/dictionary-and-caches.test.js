/**
 * Regressions: definitions come from the book language's entry, a hung
 * lookup gives up, a cached definition is used, and a failed lemma
 * fetch is kept apart from "not in Wiktionary".
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../src/vocab-store.js', () => ({
  getCachedDefinition: vi.fn(async () => null),
  cacheDefinition: vi.fn(async () => {}),
}));

import { PROVIDERS, lookupWord } from '../../src/dictionary.js';
import { fetchLemmas } from '../../src/lemma-fetcher.js';
import { getCachedDefinition } from '../../src/vocab-store.js';

const ONCE = {
  en: [{ partOfSpeech: 'Adverb', language: 'English', definitions: [{ definition: 'One and only one time.' }] }],
  es: [{ partOfSpeech: 'Numeral', language: 'Spanish', definitions: [{ definition: 'eleven' }] }],
};

function respond(body, ok = true) {
  return { ok, status: ok ? 200 : 404, json: async () => body };
}

beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('no network in tests'));
});

afterEach(() => {
  vi.useRealTimers();
});

describe('Wiktionary entries', () => {
  it('takes the entry of the book language even when a definition language is stored', async () => {
    localStorage.setItem('hilight-def-lang', 'en');
    localStorage.setItem('hilight-dict-settings', JSON.stringify({ es: { provider: 'wiktionary' } }));
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(respond(ONCE));
    const result = await lookupWord('es', 'once');
    expect(result.definitions[0].definition).toBe('eleven');
  });

  it('does not fall back to another language when the book language has no entry', async () => {
    localStorage.setItem('hilight-dict-settings', JSON.stringify({ nb: { provider: 'wiktionary' } }));
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(respond({ en: ONCE.en }));
    const result = await lookupWord('nb', 'once');
    expect(result.error).toBe('not-found');
  });

  it('builds a Wiktionary URL for the word', () => {
    expect(PROVIDERS.wiktionary.buildUrl('es', 'año')).toContain(encodeURIComponent('año'));
  });
});

describe('lookup that never answers', () => {
  it('gives up and reports offline', async () => {
    vi.useFakeTimers();
    vi.spyOn(globalThis, 'fetch').mockImplementation((_url, options) => new Promise((_resolve, reject) => {
      options?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
    }));
    const pending = lookupWord('en', 'hello');
    await vi.advanceTimersByTimeAsync(20000);
    const result = await pending;
    expect(result.error).toBe('offline');
  });

  it('gives up when the answer starts but its body never arrives', async () => {
    vi.useFakeTimers();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, options) => ({
      ok: true,
      status: 200,
      json: () => new Promise((_resolve, reject) => {
        options?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
      }),
    }));
    let result;
    lookupWord('en', 'hello').then(r => { result = r; });
    await vi.advanceTimersByTimeAsync(20000);
    expect(result?.error).toBe('offline');
  });
});

describe('definition cache', () => {
  it('shows a cached definition without a network call', async () => {
    getCachedDefinition.mockResolvedValueOnce({ word: 'hello', phonetic: '', definitions: [{ partOfSpeech: '', definition: 'cached' }] });
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(respond([{ word: 'hello', meanings: [{ partOfSpeech: 'noun', definitions: [{ definition: 'from the network' }] }] }]));
    const result = await lookupWord('en', 'hello');
    expect(result.definitions[0].definition).toBe('cached');
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe('lemma fetch', () => {
  it('leaves a word out of the results when the fetch fails, so it is tried again', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('network down'));
    const result = await fetchLemmas('es', ['corriendo']);
    expect(result.has('corriendo')).toBe(false);
  });

  it('records null when Wiktionary has no entry for the word', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(respond({}, false));
    const result = await fetchLemmas('es', ['xyzzy']);
    expect(result.get('xyzzy')).toBeNull();
  });
});
