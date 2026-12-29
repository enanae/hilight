// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fillWorker, languageFiles, laterFiles } from '../offline-plugin';
import source from '../src/service-worker.js?raw';

const SCOPE = 'https://x.test/hilight/';
const SHELL = ['index.html', 'assets/index-a1b2c3d4.js'];
const DANISH = ['assets/da-A415ICNb.js', 'assets/glosses-da-BD_AAUwH.js'];
const KOREAN = ['assets/glosses-ko-learners-DO0TSY5M.js'];
const EXTRA = 'assets/bergamot-BPdj7Ae3.js';
const FILES = [...SHELL, ...DANISH, ...KOREAN, EXTRA];
const LANGUAGES = { da: DANISH, ko: KOREAN };

/** A device: its caches, shared by each version's worker run on it, and whether it is online. */
function device() {
  const stores = new Map<string, Map<string, Response>>();
  const network = { down: false };
  const open = async (name: string) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const store = stores.get(name)!;
    return {
      put: async (url: string, response: Response) => void store.set(url, response),
      match: async (url: string) => store.get(url)?.clone(),
      keys: async () => [...store.keys()].map((url) => ({ url })),
    };
  };
  const cacheStorage = { open, has: async (name: string) => stores.has(name), keys: async () => [...stores.keys()], delete: async (name: string) => stores.delete(name) };

  function version(cache: string, files = FILES, languages: Record<string, string[]> = LANGUAGES) {
    const listeners: Record<string, (event: unknown) => void> = {};
    const fetched: string[] = [];
    const self = { location: { href: SCOPE + 'sw.js' }, addEventListener: (type: string, fn: (event: unknown) => void) => (listeners[type] = fn), skipWaiting() {}, clients: { claim: async () => {} } };
    const fetchStandIn = async (url: string) => {
      if (network.down) throw new TypeError('Failed to fetch');
      fetched.push(url.slice(SCOPE.length));
      return new Response('x');
    };
    const code = fillWorker(source, cache, files, laterFiles(files, new Map(), Object.values(languages).flat()), languages);
    new Function('self', 'caches', 'fetch', 'URL', 'Response', code)(self, cacheStorage, fetchStandIn, URL, Response);
    const send = async (type: string, event: object = {}) => {
      const waits: Promise<unknown>[] = [];
      listeners[type]!({ ...event, waitUntil: (p: Promise<unknown>) => waits.push(p) });
      await Promise.all(waits);
    };
    return {
      fetched,
      install: () => send('install'),
      keep: (codes: string[], urls: string[] = []) => send('message', { data: { type: 'keep', languages: codes, urls: urls.map((url) => SCOPE + url) } }),
      stored: () => [...(stores.get(cache)?.keys() ?? [])].map((url) => url.slice(SCOPE.length)).sort(),
    };
  }
  return { version, network };
}

const sorted = (...files: string[]) => [...files].sort();

describe('the lists of each language', () => {
  it('are told by the files they are made of', () => {
    const modules = new Map([
      ['assets/da-A415ICNb.js', ['/src/text/grammar/da.txt?raw']],
      ['assets/glosses-da-own-Cf-HA337.js', ['/src/dictionary/glosses/glosses-da-own.txt?raw']],
      ['assets/zh-characters-DvGWQmcf.js', ['/src/dictionary/usual-senses/zh-characters.txt?raw']],
      ['assets/nukta-hi-BPOI6c5f.js', ['/src/dictionary/hindi-spellings/nukta-hi.txt?raw']],
      // Code beside a list: the app needs it whatever the language.
      ['assets/index-a1b2c3d4.js', ['/src/main.tsx', '/src/text/grammar/es.txt?raw']],
      ['assets/browser-D1Big-4_.js', ['/node_modules/fflate/browser.js']],
    ]);
    expect(languageFiles(modules)).toEqual({ da: ['assets/da-A415ICNb.js', 'assets/glosses-da-own-Cf-HA337.js'], zh: ['assets/zh-characters-DvGWQmcf.js'], hi: ['assets/nukta-hi-BPOI6c5f.js'] });
  });

  it('are all known by their names: a new list the app fetches on its own says its language', () => {
    const texts = readdirSync('src', { recursive: true, encoding: 'utf8' });
    // Each file of the folders of lists (import.meta.glob), and each list fetched by its own name.
    const lists = texts
      .filter((file) => /\.tsx?$/.test(file))
      .flatMap((file) => {
        const code = readFileSync(`src/${file}`, 'utf8');
        const folders = [...code.matchAll(/glob\('\.\/([^']*)\*\.txt'/g)].map((match) => join(dirname(file), match[1]!));
        const named = [...code.matchAll(/(?:import|glob)\('([^'*]+\.txt)(?:\?raw)?'/g)].map((match) => match[1]!);
        return [...named, ...texts.filter((text) => text.endsWith('.txt') && folders.includes(`${dirname(text)}/`))];
      });
    expect(lists.length).toBeGreaterThan(100);
    // A list of several files would not be read by the patterns above, and its files could go to every reader.
    expect(texts.filter((file) => /\.tsx?$/.test(file) && /glob\(\[/.test(readFileSync(`src/${file}`, 'utf8')))).toEqual([]);
    const unknown = lists.filter((list) => Object.keys(languageFiles(new Map([['x.js', [`${list}?raw`]]]))).length === 0);
    expect(unknown).toEqual([]);
  });

  it('are not downloaded by a new reader until a book in the language is on the shelf, and then all of them', async () => {
    const worker = device().version('hilight-app-a');
    await worker.install();
    expect(worker.stored()).toEqual(sorted(...SHELL));
    await worker.keep(['da']);
    expect(worker.stored()).toEqual(sorted(...SHELL, ...DANISH));
  });

  it('are not downloaded again when they are kept already', async () => {
    const worker = device().version('hilight-app-a');
    await worker.install();
    await worker.keep(['da']);
    worker.fetched.length = 0;
    await worker.keep(['da']);
    expect(worker.fetched).toEqual([]);
  });

  it('that could not be fetched are fetched the next time a page asks', async () => {
    const { version, network } = device();
    const worker = version('hilight-app-a');
    await worker.install();
    network.down = true;
    await worker.keep(['da']);
    network.down = false;
    await worker.keep(['da']);
    expect(worker.stored()).toEqual(sorted(...SHELL, ...DANISH));
  });

  it('of the languages read here come with an update, copied when unchanged', async () => {
    const { version } = device();
    const first = version('hilight-app-a');
    await first.install();
    await first.keep(['da']);
    const changed = 'assets/da-NEWhash1.js';
    const second = version('hilight-app-b', [...SHELL, changed, DANISH[1]!, ...KOREAN], { da: [changed, DANISH[1]!], ko: KOREAN });
    await second.install();
    expect(second.stored()).toEqual(sorted(...SHELL, changed, DANISH[1]!));
    expect(second.fetched.sort()).toEqual([changed, 'index.html']);
  });

  it('that a version before this one had stored are kept at the first update, and only those read here from then on', async () => {
    const { version } = device();
    // A version that stored every language's lists at install, as before 22 Dec 2026.
    const old = version('hilight-app-old', FILES, {});
    await old.install();
    await old.keep([], [EXTRA, ...DANISH, ...KOREAN]);
    const second = version('hilight-app-b');
    await second.install();
    expect(second.stored()).toEqual(sorted(...FILES));
    await second.keep(['ko']);
    const third = version('hilight-app-c');
    await third.install();
    expect(third.stored()).toEqual(sorted(...SHELL, ...KOREAN, EXTRA));
  });
});

describe('files the page loaded before the worker controlled it', () => {
  it('are kept when they are of those stored on first use, and nothing else is', async () => {
    const worker = device().version('hilight-app-a');
    await worker.install();
    await worker.keep([], [EXTRA, 'forms/forms.es.txt.gz', 'test.epub']);
    expect(worker.stored()).toEqual(sorted(...SHELL, EXTRA));
  });
});
