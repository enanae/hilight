import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LoadedAnalyser } from '../src/text/analysers';
import {
  analyserFor,
  analyserTimings,
  analyserWasStarted,
  isAnalyserDownloaded,
  isAnalyserLoaded,
  loadAnalyser,
  removeAnalyserData,
  setLanguagePack,
  languagePackSizeMb,
  allAnalysers,
  unloadAnalyser,
} from '../src/text/analysers';
import { loadJapanese } from '../src/text/analysers/japanese-ipadic';
import { loadKiwi } from '../src/text/analysers/korean-kiwi';
import { hasAnalyser, tokenize, type Analyser } from '../src/text/tokenizer';

vi.mock('../src/text/analysers/japanese-ipadic', () => ({ loadJapanese: vi.fn() }));
vi.mock('../src/text/analysers/korean-kiwi', () => ({ loadKiwi: vi.fn() }));
vi.mock('../src/text/analysers/japanese-sudachi', () => ({ loadSudachi: vi.fn() }));
const loader = vi.mocked(loadJapanese);

const fake: Analyser = { tokenize: (text) => [{ text, isWord: true, lemma: 'whole' }] };

/** A loader that reports progress 0.5 and then waits until `finish` succeeds or fails it. */
function controlledLoad() {
  const release = vi.fn();
  let settle!: (ok: boolean) => void;
  const outcome = new Promise<LoadedAnalyser>((resolve, reject) => {
    settle = (ok) => (ok ? resolve({ analyser: fake, release }) : reject(new Error('network down')));
  });
  loader.mockImplementation((onProgress) => {
    onProgress(0.5);
    return outcome;
  });
  const finish = (ok: boolean) => settle(ok);
  return { release, finish };
}

beforeEach(() => {
  loader.mockReset();
});
afterEach(() => unloadAnalyser('ja'));

describe('analyserFor', () => {
  it('describes the Japanese analyser and nothing for English', () => {
    expect(analyserFor('ja')).toMatchObject({ language: 'ja', name: 'Japanese', sizeMb: 17.8 });
    expect(analyserFor('ja')?.credit).toContain('IPADIC');
    expect(analyserFor('ko')).toMatchObject({ name: 'Korean', sizeMb: 46.9 });
    expect(analyserFor('ko')?.credit).toContain('Kiwi');
    expect(analyserFor('zh')).toMatchObject({ name: 'Chinese', sizeMb: 12.4 });
    for (const code of ['ja', 'ko', 'zh']) expect(analyserFor(code)?.benefit).toMatch(/\S/);
    expect(analyserFor('en')).toBeNull();
    expect(analyserFor('toString')).toBeNull();
  });
});

describe('Japanese language packs', () => {
  afterEach(() => setLanguagePack('ja', 'ipadic'));

  it('is IPADIC unless the reader picks Sudachi', () => {
    expect(analyserFor('ja')?.credit).toContain('IPADIC');
    setLanguagePack('ja', 'sudachi');
    expect(analyserFor('ja')).toMatchObject({ name: 'Japanese', sizeMb: 77.7 });
    expect(analyserFor('ja')?.credit).toContain('SudachiDict');
  });

  it('gives both sizes for the choice in Settings, and credits both', () => {
    expect(languagePackSizeMb('ja', 'ipadic')).toBe(17.8);
    expect(languagePackSizeMb('ja', 'sudachi')).toBe(77.7);
    expect(allAnalysers().filter((info) => info.language === 'ja')).toHaveLength(2);
  });
});

describe('loadAnalyser', () => {
  it('registers the analyser once loaded and reports progress', async () => {
    const { finish } = controlledLoad();
    const progress: number[] = [];
    const loading = loadAnalyser('ja', (fraction) => progress.push(fraction));
    expect(isAnalyserLoaded('ja')).toBe(false);
    finish(true);
    await loading;
    expect(progress).toEqual([0.5]);
    expect(isAnalyserLoaded('ja')).toBe(true);
    expect(hasAnalyser('ja')).toBe(true);
    expect(tokenize('目を開けた', 'ja')).toEqual([{ text: '目を開けた', isWord: true, lemma: 'whole' }]);
    await loadAnalyser('ja');
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('shares one promise while loading', async () => {
    const { finish } = controlledLoad();
    const first = loadAnalyser('ja');
    const second = loadAnalyser('ja');
    expect(second).toBe(first);
    finish(true);
    await second;
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('registers nothing and rejects when loading fails, and can be tried again', async () => {
    const { finish } = controlledLoad();
    const loading = loadAnalyser('ja');
    finish(false);
    await expect(loading).rejects.toThrow('network down');
    expect(isAnalyserLoaded('ja')).toBe(false);
    expect(hasAnalyser('ja')).toBe(false);

    const retry = controlledLoad();
    const again = loadAnalyser('ja');
    retry.finish(true);
    await again;
    expect(isAnalyserLoaded('ja')).toBe(true);
  });

  it('rejects for a language without an analyser', async () => {
    await expect(loadAnalyser('en')).rejects.toThrow();
  });

  it('releases and registers nothing when unloaded while loading', async () => {
    const { finish, release } = controlledLoad();
    const loading = loadAnalyser('ja');
    await vi.waitFor(() => expect(loadJapanese).toHaveBeenCalled());
    const givenUp = vi.mocked(loadJapanese).mock.lastCall![1]!;
    expect(givenUp.aborted).toBe(false);
    unloadAnalyser('ja');
    expect(givenUp.aborted).toBe(true);
    finish(true);
    await expect(loading).rejects.toThrow('unloaded');
    expect(release).toHaveBeenCalledTimes(1);
    expect(hasAnalyser('ja')).toBe(false);
  });
});

describe('start-up timings and memory', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('splits the time at the first progress of 1 and says whether the file was stored', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    let now = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    const cache = fakeCaches();
    cache.cache.match.mockImplementation(async () => new Response(new Uint8Array(1)));
    loader.mockImplementation(async (onProgress) => {
      now = 300;
      onProgress(1);
      onProgress(1);
      now = 2400;
      return { analyser: fake, release: vi.fn() };
    });
    await loadAnalyser('ja');
    expect(analyserTimings('ja')).toEqual({ downloadMs: 300, startMs: 2100, cached: true });
    expect(analyserWasStarted('ja')).toBe(true);
  });

  it('deletes the stored files of a pack that would not start, so that they are downloaded again', async () => {
    const cache = fakeCaches();
    cache.cache.match.mockImplementation(async () => new Response(new Uint8Array(1)));
    loader.mockImplementation(async () => {
      throw new Error('the stored file is damaged');
    });
    await expect(loadAnalyser('ja')).rejects.toThrow('damaged');
    expect(cache.cache.delete).toHaveBeenCalled();
  });

  it('keeps the stored files of a pack that was unloaded while loading: nothing is wrong with them', async () => {
    const cache = fakeCaches();
    cache.cache.match.mockImplementation(async () => new Response(new Uint8Array(1)));
    loader.mockImplementation((_onProgress, givenUp) => new Promise((_, reject) => givenUp!.addEventListener('abort', () => reject(new Error('The analyser was released')))));
    const loading = loadAnalyser('ja');
    await vi.waitFor(() => expect(loader.mock.lastCall?.[1]?.aborted).toBe(false));
    unloadAnalyser('ja');
    await expect(loading).rejects.toThrow('released');
    expect(cache.cache.delete).not.toHaveBeenCalled();
  });

  it('keeps the stored files when the pack was not stored before (a download that failed stores nothing)', async () => {
    const cache = fakeCaches();
    loader.mockImplementation(async () => {
      throw new Error('network down');
    });
    await expect(loadAnalyser('ja')).rejects.toThrow('network down');
    expect(cache.cache.delete).not.toHaveBeenCalled();
  });

  it('keeps the memory flag after unloading', async () => {
    const { finish } = controlledLoad();
    const loading = loadAnalyser('ja');
    finish(true);
    await loading;
    unloadAnalyser('ja');
    expect(analyserWasStarted('ja')).toBe(true);
  });

  it('sets the memory flag when unloaded after the download but before start-up finished', async () => {
    // Korean, so that no earlier test has set the flag.
    let started!: () => void;
    vi.mocked(loadKiwi).mockImplementation(
      (onProgress) =>
        new Promise((resolve) => {
          onProgress(1);
          started = () => resolve({ analyser: fake, release: vi.fn() });
        }),
    );
    const loading = loadAnalyser('ko');
    await vi.waitFor(() => expect(loadKiwi).toHaveBeenCalled());
    unloadAnalyser('ko');
    expect(analyserWasStarted('ko')).toBe(false);
    started();
    await expect(loading).rejects.toThrow('unloaded');
    expect(analyserWasStarted('ko')).toBe(true);
    expect(isAnalyserLoaded('ko')).toBe(false);
  });
});

describe('unloadAnalyser', () => {
  it('goes back to the browser splitter and releases the analyser', async () => {
    const { finish, release } = controlledLoad();
    const loading = loadAnalyser('ja');
    finish(true);
    await loading;
    unloadAnalyser('ja');
    expect(release).toHaveBeenCalledTimes(1);
    expect(isAnalyserLoaded('ja')).toBe(false);
    expect(tokenize('目を開けた', 'ja').every((token) => token.lemma === undefined)).toBe(true);
  });
});

/** A small stand-in for `caches`: one named store of responses keyed by URL. */
function fakeCaches() {
  const files = new Map<string, Uint8Array>();
  const cache = {
    match: vi.fn(async (url: string) => (files.has(url) ? new Response(files.get(url) as BodyInit) : undefined)),
    put: vi.fn(async (url: string, response: Response) => void files.set(url, new Uint8Array(await response.arrayBuffer()))),
    delete: vi.fn(async (key: string | Request) => files.delete(typeof key === 'string' ? key : key.url)),
    keys: vi.fn(async () => [...files.keys()].map((url) => new Request(url))),
  };
  vi.stubGlobal('caches', { open: vi.fn(async () => cache) });
  return { files, cache };
}

describe('stored downloads', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('reports and removes an analyser file through its language', async () => {
    const { cache } = fakeCaches();
    expect(await isAnalyserDownloaded('ja')).toBe(false);
    expect(await isAnalyserDownloaded('en')).toBe(false);
    const { finish } = controlledLoad();
    const loading = loadAnalyser('ja');
    finish(true);
    await loading;
    await removeAnalyserData('ja');
    expect(isAnalyserLoaded('ja')).toBe(false);
    expect(cache.delete).toHaveBeenCalledOnce();
    await removeAnalyserData('en');
    expect(cache.delete).toHaveBeenCalledOnce();
  });
});
