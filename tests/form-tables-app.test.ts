// Tables of word forms in the app (sprint F2): download, failure and retry, removal, and the first move of saved words.
import { IDBFactory } from 'fake-indexeddb';
import { gunzipSync, gzipSync, strToU8 } from 'fflate';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as db from '../src/vocab/db';
import { closeDatabases, getWords, putWords } from '../src/vocab/db';
import { loadTableTexts, readManifest, removeTableFiles, storedBytes, type FormsManifest, type FormsStorage, type TableFile } from '../src/forms/download';
import { formTable, setFormTable } from '../src/forms/registry';
import { parseFormTable, type FormTable } from '../src/forms/table';
import { getFormTable, formTableLoads, formTablesManifest, offerFormTable, removeFormTableData, setFormTablesEnabled, useFormsStorage, formTableBytes } from '../src/app/form-tables';
import { createFormStore, type FormTables } from '../src/phrases/forms';
import { lookUpForms } from '../src/forms/registry';
import { useGrammarLists } from '../src/text/grammar-lists';
import { createVocabulary } from '../src/vocab/vocabulary';
import type { VocabChange } from '../src/types';
import { NORWEGIAN, NORWEGIAN_WIKTIONARY, SPANISH } from './fixtures/form-tables';

const BASE = 'http://test/hilight/forms/';

/** A Cache API stand-in, in memory. */
class MemoryCache {
  entries = new Map<string, Uint8Array>();
  failPuts = 0;
  async match(request: RequestInfo | URL): Promise<Response | undefined> {
    const bytes = this.entries.get(String(request instanceof Request ? request.url : request));
    return bytes ? new Response(bytes as BodyInit) : undefined;
  }
  async put(request: RequestInfo | URL, response: Response): Promise<void> {
    if (this.failPuts > 0) {
      this.failPuts--;
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    }
    this.entries.set(String(request), new Uint8Array(await response.arrayBuffer()));
  }
  async delete(request: RequestInfo | URL): Promise<boolean> {
    return this.entries.delete(String(request instanceof Request ? request.url : request));
  }
  async keys(): Promise<Request[]> {
    return [...this.entries.keys()].map((url) => new Request(url));
  }
  tableFiles(): string[] {
    return [...this.entries.keys()].filter((url) => !url.endsWith('tables.json')).sort();
  }
}

/** The first 16 hex digits of the SHA-256, as the app checks it (none where the test's browser stand-in has no crypto.subtle: the app skips the check too). */
async function sha(bytes: Uint8Array): Promise<string> {
  if (!globalThis.crypto?.subtle) return '';
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as BufferSource));
  return [...digest.slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function tableFile(path: string, text: string): Promise<{ file: TableFile; bytes: Uint8Array }> {
  const bytes = gzipSync(strToU8(text));
  const t = parseFormTable(text);
  return {
    bytes,
    file: {
      path,
      bytes: bytes.length,
      sha256: await sha(bytes),
      forms: 0,
      pairs: t.size.pairs,
      lemmas: t.size.lemmas,
      source: 'test',
      licence: 'CC BY-SA 4.0',
      licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
      credit: 'Test credit.',
      changes: 'Test changes.',
    },
  };
}

/** The server: a manifest and its files; `offline` refuses everything, `cut` sends a file short, `fail` refuses one path. */
async function server() {
  const es = await tableFile('forms.es.txt.gz', SPANISH);
  const wiktionary = await tableFile('forms.nb.wiktionary.txt.gz', NORWEGIAN_WIKTIONARY);
  const ordbank = await tableFile('forms.nb.ordbank.txt.gz', NORWEGIAN);
  const manifest: FormsManifest = {
    format: 1,
    built: '2026-11-30',
    notice: 'NOTICE.txt',
    languages: { es: { files: [es.file] }, nb: { files: [wiktionary.file, ordbank.file] } },
  };
  const files = new Map([es, wiktionary, ordbank].map(({ file, bytes }) => [file.path, bytes]));
  const state = { offline: false, cut: null as string | null, fail: null as string | null, requests: [] as string[] };
  const cache = new MemoryCache();
  const storage: FormsStorage = {
    base: BASE,
    open: async () => cache as unknown as Cache,
    gunzip: async (bytes) => new TextDecoder().decode(gunzipSync(bytes)),
    fetch: async (url) => {
      state.requests.push(url);
      if (state.offline) throw new TypeError('Failed to fetch');
      const path = new URL(url).pathname.split('/').pop()!;
      if (path === 'tables.json') return new Response(JSON.stringify(manifest));
      if (path === state.fail) return new Response('', { status: 503 });
      const bytes = files.get(path);
      if (!bytes) return new Response('', { status: 404 });
      return new Response((path === state.cut ? bytes.slice(0, bytes.length >> 1) : bytes) as BodyInit);
    },
  };
  return { manifest, storage, cache, state };
}

beforeEach(async () => {
  await closeDatabases();
  indexedDB = new IDBFactory();
  localStorage.clear();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  useFormsStorage(null);
  setFormTable('es', null);
  setFormTable('nb', null);
  setFormTablesEnabled('es', true);
  setFormTablesEnabled('nb', true);
  formTableLoads.value = {};
  vi.restoreAllMocks();
});

describe('downloading a table', () => {
  it('stores nothing when one of a language\'s files fails, and stores both on the next try', async () => {
    const { manifest, storage, cache, state } = await server();
    const files = manifest.languages.nb!.files;
    state.fail = 'forms.nb.ordbank.txt.gz';
    await expect(loadTableTexts(storage, files, { download: true })).rejects.toThrow();
    expect(cache.tableFiles()).toEqual([]);
    state.fail = null;
    const texts = await loadTableTexts(storage, files, { download: true });
    expect(texts).toEqual([NORWEGIAN_WIKTIONARY, NORWEGIAN]);
    expect(cache.tableFiles()).toHaveLength(2);
    expect(await storedBytes(storage, files)).toBe(files[0]!.bytes + files[1]!.bytes);
  });

  it('stores nothing from a download that was cut short', async () => {
    const { manifest, storage, cache, state } = await server();
    state.cut = 'forms.es.txt.gz';
    await expect(loadTableTexts(storage, manifest.languages.es!.files, { download: true })).rejects.toMatchObject({ reason: 'interrupted' });
    expect(cache.tableFiles()).toEqual([]);
  });

  it('works when the device has no room for the second file, which alone is downloaded again the next time', async () => {
    const { manifest, storage, cache, state } = await server();
    cache.failPuts = 0;
    const files = manifest.languages.nb!.files;
    // The second file is refused once, whichever of the two arrives first.
    const put = cache.put.bind(cache);
    let refused = false;
    cache.put = async (request, response) => {
      if (!refused && String(request).includes(files[1]!.path)) {
        refused = true;
        throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
      }
      return put(request, response);
    };
    expect(await loadTableTexts(storage, files, { download: true })).toEqual([NORWEGIAN_WIKTIONARY, NORWEGIAN]);
    expect(cache.tableFiles()).toHaveLength(1);
    // Half of a table is never taken for the whole.
    expect(await loadTableTexts(storage, files, { download: false })).toBeNull();
    state.requests = [];
    expect(await loadTableTexts(storage, files, { download: true })).toEqual([NORWEGIAN_WIKTIONARY, NORWEGIAN]);
    expect(state.requests).toEqual([expect.stringContaining(files[1]!.path)]);
  });

  it('reads from the device afterwards, without the network, and is removed on request', async () => {
    const { manifest, storage, cache, state } = await server();
    const files = manifest.languages.es!.files;
    expect(await readManifest(storage)).toEqual(manifest);
    await loadTableTexts(storage, files, { download: true });
    state.offline = true;
    state.requests = [];
    expect(await readManifest(storage)).toEqual(manifest);
    expect(await loadTableTexts(storage, files, { download: false })).toEqual([SPANISH]);
    expect(state.requests).toEqual([`${BASE}tables.json`]);
    await removeTableFiles(storage, files);
    expect(cache.tableFiles()).toEqual([]);
    expect(await storedBytes(storage, files)).toBe(0);
  });

  it('is in use only once the grammar lists its answers follow are loaded (a pronoun is a word of its own)', async () => {
    const { storage } = await server();
    // HiLight as it starts: the test setup has loaded every language's lists.
    vi.resetModules();
    const [app, registry, lists] = await Promise.all([import('../src/app/form-tables'), import('../src/forms/registry'), import('../src/text/grammar-lists')]);
    app.useFormsStorage(storage);
    let listsLoaded: boolean | undefined;
    registry.onFormTable(() => (listsLoaded ??= lists.grammarLists('es').has('pronouns', 'ellos')));
    await app.offerFormTable('es');
    expect(listsLoaded).toBe(true);
  });

  it('knows no tables when offline before the first download', async () => {
    const { storage, state } = await server();
    state.offline = true;
    expect(await readManifest(storage)).toBeNull();
  });

  it('goes by the list version 2.5.0 kept, when offline just after the update', async () => {
    const { manifest, storage, cache, state } = await server();
    await cache.put(`${BASE}index.json`, new Response(JSON.stringify(manifest)));
    state.offline = true;
    expect(await readManifest(storage)).toEqual(manifest);
  });
});

describe('the table of a book\'s language', () => {
  it('is fetched and used when a book opens; a failure is silent and tried again at the next book', async () => {
    const { storage, state } = await server();
    useFormsStorage(storage);
    state.fail = 'forms.es.txt.gz';
    await offerFormTable('es');
    expect(formTable('es')).toBeNull();
    expect(formTableLoads.value.es).toMatchObject({ kind: 'failed' });
    state.fail = null;
    await offerFormTable('es-ES');
    expect(formTable('es')?.candidates('podía')).toEqual(['poder']);
    expect(formTableLoads.value.es).toEqual({ kind: 'on' });
    expect(formTableBytes.value.es).toBeGreaterThan(0);
  });

  it('is silent offline with no table, and leaves a language without one as it is', async () => {
    const { storage, state } = await server();
    useFormsStorage(storage);
    state.offline = true;
    await offerFormTable('es');
    expect(formTable('es')).toBeNull();
    expect(formTableLoads.value.es).toBeUndefined();
    state.offline = false;
    await offerFormTable('fr');
    expect(formTable('fr')).toBeNull();
    expect(formTableLoads.value.fr).toBeUndefined();
  });

  it('joins Norwegian\'s two files, Wiktionary\'s first', async () => {
    const { storage } = await server();
    useFormsStorage(storage);
    await offerFormTable('nb');
    expect(formTable('nb')?.candidates('dragen')).toEqual(['drage', 'dragen']);
    expect(formTable('nb')?.candidates('ledelsen')).toEqual(['ledelse']);
  });

  it('is not fetched or used when turned off; turned on again it loads for the book shown', async () => {
    const { storage, state } = await server();
    useFormsStorage(storage);
    await offerFormTable('es');
    setFormTablesEnabled('es', false);
    expect(formTable('es')).toBeNull();
    expect(JSON.parse(localStorage.getItem('hilight-form-tables')!)).toEqual({ es: 'off' });
    state.requests = [];
    await offerFormTable('es');
    expect(state.requests).toEqual([]);
    setFormTablesEnabled('es', true, 'es');
    await vi.waitFor(() => expect(formTable('es')).not.toBeNull());
  });

  it('is removed from the device on request, and then turned off', async () => {
    const { storage, cache } = await server();
    useFormsStorage(storage);
    await offerFormTable('es');
    expect(formTablesManifest.value).not.toBeNull();
    await removeFormTableData('es');
    expect(cache.tableFiles()).toEqual([]);
    expect(formTable('es')).toBeNull();
    expect(formTableBytes.value.es).toBe(0);
    expect(JSON.parse(localStorage.getItem('hilight-form-tables')!)).toEqual({ es: 'off' });
  });
});

describe('saved words when a table arrives (first run for existing readers)', () => {
  /** A table of `n` verbs with 6 forms each: verb{i}ar, verb{i}o, verb{i}as, ... */
  function bigTable(n: number): string {
    const lines = ['#hilight-forms 1 lemma-edits'];
    const lemmas = Array.from({ length: n }, (_, i) => `v${String(i).padStart(5, '0')}ar`).sort();
    for (const lemma of lemmas) lines.push(`${lemma} 6o 6as 6a 6amos 6an 6aba`);
    return lines.join('\n') + '\n';
  }

  function setUp(table: FormTable | null) {
    let current = table;
    let listener: ((language: string) => void) | null = null;
    const tables: FormTables = {
      answer: (language, word) => (current && language === 'es' ? lookUpForms(current, language, word) : null),
      formsOf: (_language, lemma) => current?.formsOf(lemma) ?? [],
      subscribe: (l) => {
        listener = l;
        return () => {};
      },
    };
    const store = createFormStore({ read: async () => new Map(), write: async () => {}, tables });
    const vocab = createVocabulary({ forms: store });
    const changes: VocabChange[] = [];
    vocab.subscribe((change) => changes.push(change));
    return {
      vocab,
      changes,
      arrive(next: FormTable) {
        current = next;
        listener?.('es');
      },
    };
  }

  it('moves thousands of saved forms in one write, with one undo for conflicts', { timeout: 30_000 }, async () => {
    const verbs = 3000;
    const rows = [];
    for (let i = 0; i < verbs; i++) {
      const stem = `v${String(i).padStart(5, '0')}`;
      // Two saved forms per verb; every tenth verb also has its own row at another level (a conflict).
      rows.push({ language: 'es', word: `${stem}o`, level: 1 as const }, { language: 'es', word: `${stem}amos`, level: 1 as const });
      if (i % 10 === 0) rows.push({ language: 'es', word: `${stem}ar`, level: 2 as const });
    }
    await putWords(rows);
    const table = parseFormTable(bigTable(verbs));
    const { vocab, changes, arrive } = setUp(null);
    await vocab.load('es');
    // No safety copy of this many words: localStorage never grows with the number of saved words (20 Dec 2026).
    expect(localStorage.getItem('hilight-words-before-forms:es')).toBeNull();
    const writes = vi.spyOn(db, 'writeWords');
    const started = performance.now();
    arrive(table);
    const ms = performance.now() - started;
    // The in-memory database stands in for IndexedDB; its write of 8,700 operations is slow under a parallel test run.
    // Every verb's forms join under it in the same write; the verbs whose forms disagree join at the one further along.
    await vi.waitFor(async () => expect((await getWords('es')).length).toBe(verbs), { timeout: 20_000, interval: 100 });
    console.log(`first-run move of ${rows.length} saved forms (${verbs} words): ${ms.toFixed(0)} ms in the page, one write of ${writes.mock.calls[0]?.[1].length} rows and ${writes.mock.calls[0]?.[2].length} deletions`);
    expect(writes).toHaveBeenCalledTimes(1);
    expect(vocab.level('es', 'v00000o')).toBe(2);
    expect(vocab.level('es', 'v00001as')).toBe(1);
    expect(vocab.apart('es')).toHaveLength(0);
    // One change, with one undo for every conflict.
    const moved = changes.filter((change) => change.all);
    expect(moved).toHaveLength(1);
    expect(moved[0]!.merged).toHaveLength(verbs / 10);
    expect(ms).toBeLessThan(2000);
  });

  it('leaves the stored rows as they were when the write is refused, and moves them at the next load', async () => {
    await putWords([
      { language: 'es', word: 'podía', level: 1 },
      { language: 'es', word: 'puedo', level: 2 },
    ]);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const refused = vi.spyOn(db, 'writeWords').mockRejectedValue(new DOMException('The quota has been exceeded.', 'QuotaExceededError'));
    const first = setUp(null);
    await first.vocab.load('es');
    first.arrive(parseFormTable(SPANISH));
    await new Promise((r) => setTimeout(r, 20));
    await first.vocab.matchForms('es', ['poder']);
    // Shown moved in this session; stored as before.
    expect(first.vocab.level('es', 'podía')).toBe(2);
    expect(Object.fromEntries((await getWords('es')).map((r) => [r.word, r.level]))).toEqual({ podía: 1, puedo: 2 });
    refused.mockRestore();
    const second = setUp(parseFormTable(SPANISH));
    await second.vocab.load('es');
    await second.vocab.matchForms('es', ['poder']);
    expect(Object.fromEntries((await getWords('es')).map((r) => [r.word, r.level]))).toEqual({ poder: 2 });
  });

  it('gives a printed form its word\'s level at once, without a lookup', async () => {
    await putWords([{ language: 'es', word: 'poder', level: 2 }]);
    const { vocab, arrive } = setUp(null);
    await vocab.load('es');
    expect(vocab.level('es', 'pudo')).toBe(0);
    arrive(parseFormTable(SPANISH));
    expect(vocab.level('es', 'pudo')).toBe(2);
    expect(vocab.levelWord('es', 'pudo')).toBe('poder');
    // Marking a form sets the word, and the change names the forms to repaint.
    await vocab.set('es', [{ word: 'puedo', level: 1 }]);
    expect(vocab.saved('es')).toEqual([{ word: 'poder', level: 1 }]);
  });

  it('keeps a form on its word whatever level another word it could be is given (Ane, 22 Dec: no wrong level)', async () => {
    const { vocab, arrive, changes } = setUp(null);
    await vocab.load('es');
    arrive(parseFormTable(SPANISH));
    await vocab.set('es', [{ word: 'fue', level: 1 }]);
    expect(vocab.saved('es')).toEqual([{ word: 'ir', level: 1 }]);
    await vocab.set('es', [{ word: 'es', level: 2 }]);
    expect(vocab.level('es', 'es')).toBe(2);
    expect(vocab.level('es', 'fue')).toBe(1);
    // Taken off again, it shows no level: not that of the other word it could be.
    await vocab.set('es', [{ word: 'fue', level: 0 }]);
    expect(vocab.level('es', 'fue')).toBe(0);
    expect(changes.at(-1)!.forms).toContain('fue');
  });
});

describe('German nouns keep their capital', () => {
  // As tools/build-forms.py writes it: Haar and Wärme as nouns, haaren and wärmen as verbs, keyed in lower case.
  const table = parseFormTable('#hilight-forms 1 lemma-edits\nHaar 0haar|1 0haare|0\nWärme 0wärme|1\nhaaren 5|0 4\nwärmen 4|0 4e|0\nWein 0weine|0 0weinen|1\nweinen 6|0\n');

  it('a capitalised word is a noun first', () => {
    expect(lookUpForms(table, 'de', 'Wärme')?.candidates[0]).toBe('Wärme');
    expect(lookUpForms(table, 'de', 'Haar')?.candidates[0]).toBe('Haar');
  });

  it('a word key in lower case keeps the table order', () => {
    expect(lookUpForms(table, 'de', 'weinen')?.candidates).toEqual(['weinen', 'Wein']);
    expect(lookUpForms(table, 'de', 'wärme')?.candidates[0]).toBe('wärmen');
  });

  it('other languages keep the table order', () => {
    expect(lookUpForms(table, 'nl', 'Haar')?.candidates[0]).toBe('haaren');
  });
});

describe('a personal pronoun or a preposition is a word of its own', () => {
  // As a table built from Wiktionary can have it: "ellos" a plural form of él, "sua" a form of the possessive suo.
  const table = parseFormTable('#hilight-forms 1 lemma-edits\nél 0ellos|0\nsuo 0sua|0\n');

  beforeEach(() => {
    useGrammarLists('es', 'pronouns: ellos él\n');
    useGrammarLists('it', 'pronouns: lui\njoined: nei=in+i\n');
  });

  it('comes first, before the pronoun its table names', () => {
    expect(lookUpForms(table, 'es', 'ellos')?.candidates[0]).toBe('ellos');
  });

  it('a possessive stays a form of its word, like an adjective', () => {
    expect(lookUpForms(table, 'it', 'sua')?.candidates[0]).toBe('suo');
  });
});

describe('a table the reader asks for on the Storage page', () => {
  it('is downloaded at once, though no book in its language is open, and says how that goes', async () => {
    const { manifest, storage, cache, state } = await server();
    useFormsStorage(storage);
    formTablesManifest.value = manifest;
    state.offline = true;
    await getFormTable('es');
    expect(formTableLoads.value.es).toEqual({ kind: 'failed', reason: 'unreachable' });
    state.offline = false;
    const download = getFormTable('es');
    expect(formTableLoads.value.es).toEqual({ kind: 'loading', progress: null });
    await download;
    expect(formTableLoads.value.es).toBeUndefined();
    expect(cache.tableFiles()).toHaveLength(1);
    expect(formTableBytes.value.es).toBe(manifest.languages.es!.files[0]!.bytes);
  });

  it('is not kept when it is removed while it downloads', async () => {
    const { manifest, storage, cache } = await server();
    useFormsStorage(storage);
    formTablesManifest.value = manifest;
    const download = getFormTable('es');
    await removeFormTableData('es');
    await download;
    expect(cache.tableFiles()).toEqual([]);
    expect(formTableLoads.value.es).toBeUndefined();
  });
});
