// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { APP_CACHE_PREFIX, cacheName, fillWorker, laterFiles, neededWith, precacheFiles } from '../offline-plugin';
import source from '../src/service-worker.js?raw';

const BUNDLE = [
  'index.html',
  'assets/index-CFQ0Zgb8.js',
  'assets/index-CFQ0Zgb8.js.map',
  'assets/index-65WrYAUN.css',
  'assets/chinese-DsrTfHeL.js',
  'assets/hanzi-table-DW2FjtyC.js',
  'assets/lindera_wasm-DU1C-sTF.js',
  'assets/lindera_wasm_bg-DuaLSbjx.wasm',
  'assets/lindera_wasm_bg-AinV4Vn5.wasm',
  'assets/literata-latin-opsz-normal-B1x2y3z4.woff2',
  'assets/stroke-DTVvd3b2.mp3',
  'sw.js',
];

describe('precacheFiles', () => {
  it('leaves out the tables of word forms, which the page fetches and keeps itself', () => {
    // public/forms/ is a folder: the plugin reads public/ one level deep, so it sees "forms" only.
    const files = precacheFiles(BUNDLE, ['icon.svg', 'forms', 'forms/tables.json', 'forms/forms.es.txt.gz', 'forms/NOTICE.txt']);
    expect(files.filter((file) => file.startsWith('forms'))).toEqual([]);
  });

  it('keeps the page, scripts, styles, book font, sound clips, manifest and icons, sorted', () => {
    expect(precacheFiles(BUNDLE, ['icon.svg', 'icon-192.png', 'manifest.webmanifest', 'test-multilingual.epub'])).toEqual([
      'assets/chinese-DsrTfHeL.js',
      'assets/hanzi-table-DW2FjtyC.js',
      'assets/index-65WrYAUN.css',
      'assets/index-CFQ0Zgb8.js',
      'assets/lindera_wasm-DU1C-sTF.js',
      'assets/literata-latin-opsz-normal-B1x2y3z4.woff2',
      'assets/stroke-DTVvd3b2.mp3',
      'icon-192.png',
      'icon.svg',
      'index.html',
      'manifest.webmanifest',
    ]);
  });

  it('leaves out the analyser WASM files, source maps, the worker itself and other public files', () => {
    const files = precacheFiles(BUNDLE, ['test-multilingual.epub']);
    expect(files.some((name) => name.endsWith('.wasm') || name.endsWith('.map'))).toBe(false);
    expect(files).not.toContain('sw.js');
    expect(files).not.toContain('test-multilingual.epub');
  });
});

describe('cacheName', () => {
  const files: [string, string][] = [
    ['index.html', '<html>'],
    ['assets/index-a.js', 'code'],
  ];

  it('is the same for the same files and worker', async () => {
    expect(await cacheName(files, 'worker')).toBe(await cacheName([...files], 'worker'));
  });

  it('changes when a file, a file name or the worker changes', async () => {
    const base = await cacheName(files, 'worker');
    expect(await cacheName([files[0]!, ['assets/index-a.js', 'code2']], 'worker')).not.toBe(base);
    expect(await cacheName([files[0]!, ['assets/index-b.js', 'code']], 'worker')).not.toBe(base);
    expect(await cacheName(files, 'worker2')).not.toBe(base);
  });

  it('starts with the prefix the worker clears, which never matches the analyser cache', async () => {
    expect(await cacheName(files, 'worker')).toMatch(new RegExp(`^${APP_CACHE_PREFIX}[0-9a-f]{12}$`));
    expect('hilight-word-data'.startsWith(APP_CACHE_PREFIX)).toBe(false);
  });
});

describe('fillWorker', () => {
  it('fills in the cache name, prefix and file list of the real worker source', () => {
    const filled = fillWorker(source, 'hilight-app-abc', ['index.html', 'assets/a.js']);
    expect(filled).toContain(`const CACHE = "hilight-app-abc";`);
    expect(filled).toContain(`const PREFIX = "${APP_CACHE_PREFIX}";`);
    expect(filled).toContain(`const FILES = ["index.html","assets/a.js"];`);
  });

  it('refuses a source whose placeholders are missing', () => {
    expect(() => fillWorker('const FILES = [];', 'hilight-app-abc', [])).toThrow(/placeholder/);
  });
});

describe('files only some readers need', () => {
  it("are the other languages' analysers and word lists, the translation engine and other scripts' fonts", () => {
    expect(
      laterFiles([
        'index.html',
        'assets/index-a1b2c3d4.js',
        'assets/hanzi-table-CYrkn6NR.js',
        'assets/kiwi.worker-Ce4iJ14q.js',
        'assets/bergamot-BPdj7Ae3.js',
        'assets/literata-latin-opsz-normal-BHZsWIlc.woff2',
        'assets/literata-greek-opsz-normal-DFglUmAd.woff2',
      ]),
    ).toEqual(['assets/hanzi-table-CYrkn6NR.js', 'assets/kiwi.worker-Ce4iJ14q.js', 'assets/bergamot-BPdj7Ae3.js', 'assets/literata-greek-opsz-normal-DFglUmAd.woff2']);
  });

  it('are stored at install after all when a file stored at install imports them, directly or through another', () => {
    const files = ['assets/index-a1b2c3d4.js', 'assets/translator-x1y2z3w4.js', 'assets/simplified-CmDM28DT.js', 'assets/chinese-CiQLqU4Y.js', 'assets/hanzi-table-CYrkn6NR.js'];
    const imports = new Map([
      ['assets/index-a1b2c3d4.js', ['assets/translator-x1y2z3w4.js']],
      ['assets/translator-x1y2z3w4.js', ['assets/simplified-CmDM28DT.js']],
      ['assets/chinese-CiQLqU4Y.js', ['assets/hanzi-table-CYrkn6NR.js']],
    ]);
    expect(laterFiles(files, imports)).toEqual(['assets/chinese-CiQLqU4Y.js', 'assets/hanzi-table-CYrkn6NR.js']);
  });

  it('leave out the link-preview picture', () => {
    expect(precacheFiles(['index.html'], ['preview.png', 'icon.svg'])).toEqual(['icon.svg', 'index.html']);
  });

  /** The filled worker run against a stand-in for the browser: its caches, fetch and events. */
  async function runWorker(files: string[], oldCaches: Record<string, string[]> = {}, { unreadable = [] as string[], imports = new Map<string, string[]>(), unreachable = [] as string[] } = {}) {
    const scope = 'https://x.test/hilight/';
    const stores = new Map<string, Map<string, string>>(Object.entries(oldCaches).map(([name, urls]) => [name, new Map(urls.map((u) => [scope + u, 'old']))]));
    const fetched: string[] = [];
    const modes: Record<string, string | undefined> = {};
    const listeners: Record<string, (event: unknown) => void> = {};
    const open = async (name: string) => {
      if (!stores.has(name)) stores.set(name, new Map());
      const store = stores.get(name)!;
      return {
        put: async (url: string, response: { body: string; unreadable?: boolean }) => {
          // The browser reads the body to store it; a damaged earlier copy fails there.
          if (response.unreadable) throw new TypeError('The body could not be read');
          store.set(url, response.body);
        },
        match: async (url: string) => (store.has(url) ? { ok: true, body: store.get(url), unreadable: name !== 'hilight-app-new' && unreadable.some((u) => scope + u === url) } : undefined),
        keys: async () => [...store.keys()].map((url) => ({ url })),
      };
    };
    const env = {
      self: { location: { href: scope + 'sw.js' }, addEventListener: (type: string, fn: (event: unknown) => void) => (listeners[type] = fn), skipWaiting() {}, clients: { claim: async () => {} } },
      caches: { open, keys: async () => [...stores.keys()], delete: async (name: string) => stores.delete(name) },
      fetch: async (url: string | { url: string }, init?: { cache?: string }) => {
        const href = typeof url === 'string' ? url : url.url;
        fetched.push(href.slice(scope.length));
        modes[href.slice(scope.length)] = init?.cache;
        if (unreachable.includes(href.slice(scope.length))) throw new TypeError('Failed to fetch');
        return { ok: true, redirected: false, body: 'new', clone() { return this; } };
      },
    };
    const later = laterFiles(files, imports);
    const code = fillWorker(source, 'hilight-app-new', files, later, {}, neededWith(later, imports));
    new Function('self', 'caches', 'fetch', 'URL', 'Response', code)(env.self, env.caches, env.fetch, URL, class {});
    const waits: Promise<unknown>[] = [];
    listeners.install!({ waitUntil: (p: Promise<unknown>) => waits.push(p) });
    await Promise.all(waits);
    const installed = [...fetched];
    const request = async (path: string) => {
      let answer: Promise<unknown> | undefined;
      listeners.fetch!({ request: { method: 'GET', url: scope + path, mode: 'no-cors' }, waitUntil: () => {}, respondWith: (p: Promise<unknown>) => (answer = p) });
      await answer;
      await new Promise((ok) => setTimeout(ok, 0));
    };
    const body = (path: string) => stores.get('hilight-app-new')?.get(scope + path);
    return { installed, modes, body, request, stored: () => [...(stores.get('hilight-app-new')?.keys() ?? [])].map((u) => u.slice(scope.length)).sort() };
  }

  const FILES = ['index.html', 'assets/index-a1b2c3d4.js', 'assets/hanzi-table-CYrkn6NR.js', 'assets/korean-B1_2KUDA.js'];

  it('are not stored at install, but stored once the page asks for one', async () => {
    const worker = await runWorker(FILES);
    expect(worker.installed.sort()).toEqual(['assets/index-a1b2c3d4.js', 'index.html']);
    await worker.request('assets/hanzi-table-CYrkn6NR.js');
    expect(worker.stored()).toEqual(['assets/hanzi-table-CYrkn6NR.js', 'assets/index-a1b2c3d4.js', 'index.html']);
  });

  it('are stored at install when the last version had stored them, so a reader who used one keeps it offline', async () => {
    const worker = await runWorker(FILES, { 'hilight-app-old': ['index.html', 'assets/hanzi-table-OLDhash1.js'] });
    expect(worker.installed.sort()).toEqual(['assets/hanzi-table-CYrkn6NR.js', 'assets/index-a1b2c3d4.js', 'index.html']);
  });

  describe('split off in a new version from a file the reader used', () => {
    const PACK = 'assets/korean-kiwi-BtaZTzVU.js';
    const PART = 'assets/korean-usual-senses-DiFON1kN.js';
    const files = ['index.html', PACK, PART];
    const imports = new Map([[PACK, [PART]]]);

    it('are stored at install with it, so that a language pack works offline after an update', async () => {
      const worker = await runWorker(files, { 'hilight-app-old': ['index.html', 'assets/korean-kiwi-OLDhash1.js'] }, { imports });
      expect(worker.installed.sort()).toEqual([PACK, PART, 'index.html']);
    });

    it('are left for later for a reader who did not use it', async () => {
      const worker = await runWorker(files, { 'hilight-app-old': ['index.html'] }, { imports });
      expect(worker.installed).toEqual(['index.html']);
    });

    it('fail the install when they cannot be fetched, which leaves the running version in place until the next try', async () => {
      await expect(runWorker(files, { 'hilight-app-old': ['index.html', 'assets/korean-kiwi-OLDhash1.js'] }, { imports, unreachable: [PART] })).rejects.toThrow('Failed to fetch');
    });
  });

  it('are named with every later file they need, also through a file stored at install', () => {
    const imports = new Map([
      ['a.js', ['shell.js']],
      ['shell.js', ['b.js']],
      ['b.js', ['a.js']],
    ]);
    expect(neededWith(['a.js', 'b.js', 'c.js'], imports)).toEqual({ 'a.js': ['b.js'], 'b.js': ['a.js'] });
  });

  it('are copied from the last version at an update when their content-named file is unchanged, not downloaded again', async () => {
    const worker = await runWorker(FILES, { 'hilight-app-old': ['index.html', 'assets/index-a1b2c3d4.js'] });
    expect(worker.installed).toEqual(['index.html']);
    expect(worker.body('assets/index-a1b2c3d4.js')).toBe('old');
    expect(worker.body('index.html')).toBe('new');
  });

  it('download an unchanged file whose earlier copy cannot be read, rather than fail the update', async () => {
    const worker = await runWorker(FILES, { 'hilight-app-old': ['index.html', 'assets/index-a1b2c3d4.js'] }, { unreadable: ['assets/index-a1b2c3d4.js'] });
    expect(worker.installed.sort()).toEqual(['assets/index-a1b2c3d4.js', 'index.html']);
    expect(worker.body('assets/index-a1b2c3d4.js')).toBe('new');
  });

  it('download a changed file, the page past the HTTP cache and content-named files through it', async () => {
    const worker = await runWorker(FILES, { 'hilight-app-old': ['index.html', 'assets/index-OLDhash1.js'] });
    expect(worker.installed.sort()).toEqual(['assets/index-a1b2c3d4.js', 'index.html']);
    expect(worker.modes).toEqual({ 'index.html': 'reload', 'assets/index-a1b2c3d4.js': 'default' });
  });
});

describe('language data files', () => {
  // The same stand-in for the browser as above, rebuilt here so that each group reads on its own.
  async function runWorker() {
    const scope = 'https://x.test/hilight/';
    const stores = new Map<string, Map<string, string>>();
    const network = { down: false, body: 'v1', stuck: null as Promise<void> | null };
    const listeners: Record<string, (event: unknown) => void> = {};
    const open = async (name: string) => {
      if (!stores.has(name)) stores.set(name, new Map());
      const store = stores.get(name)!;
      return {
        put: async (url: string, response: { body: string }) => void store.set(url, response.body),
        match: async (url: string) => (store.has(url) ? { ok: true, body: store.get(url) } : undefined),
        keys: async () => [...store.keys()].map((url) => ({ url })),
      };
    };
    const self = { location: { href: scope + 'sw.js' }, addEventListener: (type: string, fn: (event: unknown) => void) => (listeners[type] = fn), skipWaiting() {}, clients: { claim: async () => {} } };
    const fetchStandIn = async () => {
      if (network.down) throw new TypeError('Failed to fetch');
      if (network.stuck) await network.stuck;
      const body = network.body;
      return { ok: true, redirected: false, body, clone: () => ({ ok: true, body }) };
    };
    const code = fillWorker(source, 'hilight-app-new', ['index.html']);
    new Function('self', 'caches', 'fetch', 'URL', 'Response', code)(self, { open, keys: async () => [...stores.keys()], delete: async (name: string) => stores.delete(name) }, fetchStandIn, URL, class {});
    const request = async (path: string) => {
      let answer: Promise<unknown> | undefined;
      listeners.fetch!({ request: { method: 'GET', url: scope + path, mode: 'no-cors' }, waitUntil: () => {}, respondWith: (p: Promise<unknown>) => (answer = p) });
      if (!answer) return 'left to the browser';
      const response = (await answer.catch(() => ({ body: 'failed' }))) as { body: string };
      await new Promise((ok) => setTimeout(ok, 0));
      return response.body;
    };
    const kept = () => [...(stores.get('hilight-data-files')?.keys() ?? [])].map((u) => u.slice(scope.length)).sort();
    return { request, network, kept };
  }

  const FILES = ['families/es.json.gz', 'forms/paradigms.es.txt.gz', 'forms/compounds.nb.txt.gz', 'counting/zh.txt.gz', 'words/th.txt.gz', 'words/zh-entries.txt.gz'];

  it('are kept as they are fetched, so the Family tab and the grammar tables work offline', async () => {
    const worker = await runWorker();
    for (const file of FILES) expect(await worker.request(file)).toBe('v1');
    expect(worker.kept()).toEqual([...FILES].sort());
    worker.network.down = true;
    for (const file of FILES) expect(await worker.request(file)).toBe('v1');
  });

  it('come from the network while there is one, so a new version of a file replaces the kept copy', async () => {
    const worker = await runWorker();
    await worker.request('families/es.json.gz');
    worker.network.body = 'v2';
    expect(await worker.request('families/es.json.gz')).toBe('v2');
    worker.network.down = true;
    expect(await worker.request('families/es.json.gz')).toBe('v2');
  });

  it('are the kept copy when the network is there and brings nothing, and the newer one the next time', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    try {
      const worker = await runWorker();
      const ask = async () => {
        const answer = worker.request('words/th.txt.gz');
        await vi.advanceTimersByTimeAsync(3000);
        await vi.advanceTimersByTimeAsync(1);
        return answer;
      };
      await ask();
      let arrives = () => {};
      worker.network.stuck = new Promise((resolve) => (arrives = resolve));
      worker.network.body = 'v2';
      expect(await ask()).toBe('v1');
      arrives();
      await vi.advanceTimersByTimeAsync(1);
      worker.network.down = true;
      expect(await ask()).toBe('v2');
    } finally {
      vi.useRealTimers();
    }
  });

  it('fail offline as before when never fetched', async () => {
    const worker = await runWorker();
    worker.network.down = true;
    expect(await worker.request('families/fr.json.gz')).toBe('failed');
  });

  it('leave the tables of word forms to the page, which keeps them itself', async () => {
    const worker = await runWorker();
    expect(await worker.request('forms/forms.es.txt.gz')).toBe('left to the browser');
    expect(await worker.request('forms/tables.json')).toBe('left to the browser');
  });
});

describe('a newer version installed while a page of the running one starts', () => {
  /** The running version's worker, with the caches given and a newer worker `waiting` or not. */
  function runningWorker(caches: string[], registration: { waiting?: object; installing?: object }) {
    const scope = 'https://x.test/hilight/';
    const stores = new Map<string, Map<string, Response>>(caches.map((name) => [name, new Map()]));
    const listeners: Record<string, (event: unknown) => void> = {};
    const open = async (name: string) => {
      if (!stores.has(name)) stores.set(name, new Map());
      const store = stores.get(name)!;
      return {
        put: async (url: string, response: Response) => void store.set(url, response),
        match: async (url: string) => store.get(url)?.clone(),
        keys: async () => [...store.keys()].map((url) => ({ url })),
      };
    };
    const self = { location: { href: scope + 'sw.js' }, registration, addEventListener: (type: string, fn: (event: unknown) => void) => (listeners[type] = fn), skipWaiting() {}, clients: { claim: async () => {} } };
    const code = fillWorker(source, 'hilight-app-running', ['index.html']);
    const cacheStorage = { open, has: async (name: string) => stores.has(name), keys: async () => [...stores.keys()], delete: async (name: string) => stores.delete(name) };
    new Function('self', 'caches', 'fetch', 'URL', 'Response', code)(self, cacheStorage, async () => new Response('x'), URL, Response);
    const started = async () => {
      const waits: Promise<unknown>[] = [];
      listeners.message!({ data: { type: 'started' }, waitUntil: (p: Promise<unknown>) => waits.push(p) });
      await Promise.all(waits);
    };
    return { started, caches: () => [...stores.keys()].filter((name) => name.startsWith('hilight-app-')).sort() };
  }

  it('keeps the newer version’s cache, which it needs once it takes over', async () => {
    const worker = runningWorker(['hilight-app-older', 'hilight-app-running', 'hilight-app-newer'], { waiting: {} });
    await worker.started();
    expect(worker.caches()).toContain('hilight-app-newer');
  });

  it('fails the newer version’s install when its cache is removed while its files are stored', async () => {
    const scope = 'https://x.test/hilight/';
    const stores = new Map<string, Map<string, Response>>();
    const open = async (name: string) => {
      if (!stores.has(name)) stores.set(name, new Map());
      const store = stores.get(name)!;
      return { put: async (url: string, response: Response) => void store.set(url, response), match: async (url: string) => store.get(url), keys: async () => [] };
    };
    const listeners: Record<string, (event: unknown) => void> = {};
    const self = { location: { href: scope + 'sw.js' }, addEventListener: (type: string, fn: (event: unknown) => void) => (listeners[type] = fn) };
    const cacheStorage = { open, keys: async () => [...stores.keys()], delete: async (name: string) => stores.delete(name) };
    // The running version's page starts while the file is downloaded, and its worker cleans up.
    const fetchStandIn = async () => (stores.delete('hilight-app-newer'), new Response('x'));
    new Function('self', 'caches', 'fetch', 'URL', 'Response', fillWorker(source, 'hilight-app-newer', ['index.html']))(self, cacheStorage, fetchStandIn, URL, Response);
    const waits: Promise<unknown>[] = [];
    listeners.install!({ waitUntil: (p: Promise<unknown>) => waits.push(p) });
    await expect(Promise.all(waits)).rejects.toThrow(/removed during the install/);
  });

  it('removes the caches of older versions when no newer one is on its way, as before', async () => {
    const worker = runningWorker(['hilight-app-older', 'hilight-app-running'], {});
    await worker.started();
    expect(worker.caches()).toEqual(['hilight-app-running']);
  });
});
