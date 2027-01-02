/**
 * What each kind of download does when it does not simply run to its end: it is removed while it runs, the internet is
 * lost halfway, or the device has no room (25 Dec 2026: each kind had an answer of its own, and some had none).
 */
import { createHash } from 'node:crypto';
import { statSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { gzipSync, strToU8 } from 'fflate';
import { Device } from './support/device-storage';

const VOICE_SITE = 'https://voices.example/';
const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
const voiceFile = (name: string, bytes: Uint8Array) => ({ url: `${VOICE_SITE}${name}`, size: bytes.length, sha256: sha256(bytes) });
const FIRST = new Uint8Array(64).fill(1);
const SECOND = new Uint8Array(64).fill(2);

vi.mock('../src/voice/voice-table', async (original) => ({
  ...(await original<typeof import('../src/voice/voice-table')>()),
  hasBuiltInVoices: () => true,
  builtInVoice: () => ({ id: 'test-voice', engine: 'piper', files: [voiceFile('one.onnx', FIRST), voiceFile('two.json', SECOND)], downloadMb: 1, memoryMb: 1 }),
}));

let device: Device;

beforeEach(() => {
  vi.resetModules();
  localStorage.clear();
  device = new Device().use();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const requested = (file: string) => vi.waitFor(() => expect(device.requests.some((url) => url.endsWith(file))).toBe(true));
/** Everything let through has been answered and dealt with. */
const settled = () => new Promise((resolve) => setTimeout(resolve, 50));

describe('a dictionary', () => {
  const PARTS = ['p0', 'p1', 'p2', 'p3', 'p4', 'p5'];
  const part = (name: string) => gzipSync(strToU8(`${name}\tNoun\ta word\n`));
  const load = () => import('../src/app/offline-dictionaries');

  beforeEach(() => {
    const parts = PARTS.map((name) => ({ first: name, file: `${name}.txt.gz`, bytes: part(name).length }));
    device.site.set('/es/index.json', strToU8(JSON.stringify({ format: 1, language: 'es', entries: 6, bytes: parts.reduce((sum, { bytes }) => sum + bytes, 0), parts })));
    for (const name of PARTS) device.site.set(`/es/${name}.txt.gz`, part(name));
  });

  it('says there is no room when only the last file does not fit, and can be tried again', async () => {
    const app = await load();
    device.cache('hilight-dictionaries').noRoomFor = ['index.json'];
    expect(await app.getDictionary('es')).toBe('no-room');
    expect(app.dictionaryLoads.value.es).toEqual({ kind: 'failed', reason: 'no-room' });
    device.cache('hilight-dictionaries').noRoomFor = [];
    expect(await app.getDictionary('es')).toBe('done');
  });

  it('goes on from where the internet was lost', async () => {
    const app = await load();
    device.site.delete('/es/p5.txt.gz');
    expect(await app.getDictionary('es')).toBe('server');
    // What arrived is said to be there, so that it can be removed too.
    expect(app.dictionaryBytes.value.es).toBe(0);
    expect(app.dictionaryLeftovers.value.es).toBeGreaterThan(0);
    device.site.set('/es/p5.txt.gz', part('p5'));
    device.requests.length = 0;
    expect(await app.getDictionary('es')).toBe('done');
    expect(device.requests.filter((url) => url.endsWith('.gz')).map((url) => url.split('/').at(-1))).toEqual(['p5.txt.gz']);
  });

  it('takes no room after it is removed while it downloads', async () => {
    const app = await load();
    const letThrough = device.hold('p3.txt.gz');
    const download = app.getDictionary('es');
    await requested('p3.txt.gz');
    await app.dropDictionary('es');
    letThrough();
    expect(await download).toBe('cancelled');
    expect(device.stored('hilight-dictionaries')).toEqual([]);
  });
});

describe('a voice', () => {
  beforeEach(() => {
    device.site.set('one.onnx', FIRST);
    device.site.set('two.json', SECOND);
  });

  it('takes no room after the voices are removed while one downloads', async () => {
    const voices = await import('../src/voice/built-in-voice');
    const letThrough = device.hold('two.json');
    const spoken = voices.soundOf('hola', 'es').catch((error: unknown) => error);
    await requested('two.json');
    await voices.removeVoices();
    letThrough();
    await spoken;
    await settled();
    expect(device.stored('hilight-voice-data')).toEqual([]);
  });

  it('is on the device only once the engine that speaks it is too', async () => {
    const voices = await import('../src/voice/built-in-voice');
    // The voice's own files arrive; the engine's do not.
    const error = await voices.soundOf('hola', 'es').catch((reason: unknown) => reason);
    expect(await voices.voiceStored('es')).toBe(false);
    expect((error as Error).name).toBe('DownloadError');
  });

  it('counts the engine in how far the download has got', async () => {
    const voices = await import('../src/voice/built-in-voice');
    let furthest = 0;
    await voices.readyVoice('es', (fraction) => (furthest = Math.max(furthest, fraction))).catch(() => undefined);
    // Only the voice's two files arrived.
    expect(furthest).toBeLessThan(1);
  });

  it('says that the device is offline when only the engine is missing', async () => {
    const voices = await import('../src/voice/built-in-voice');
    await voices.soundOf('hola', 'es').catch(() => undefined);
    device.offline = true;
    vi.stubGlobal('navigator', { ...navigator, onLine: false });
    const error = await voices.soundOf('hola', 'es').catch((reason: unknown) => reason);
    expect((error as Error).message).toMatch(/offline/);
  });
});

describe('a device without room', () => {
  const MESSAGE = /not enough room on this device to keep the download/;

  async function told(download: () => Promise<unknown>): Promise<string | undefined> {
    const [space, { actionToast }] = await Promise.all([import('../src/app/space'), import('../src/app/state')]);
    space.tellWhenNotKept();
    await download();
    await settled();
    return actionToast.value?.message;
  }

  it('says that a language pack has to be downloaded again', async () => {
    device.site.set('.wasm', new Uint8Array(64));
    device.cache('hilight-word-data').noRoomFor = ['.wasm'];
    const { readPackFiles } = await import('../src/text/analysers/download');
    expect(await told(() => readPackFiles([{ url: 'https://site.example/pack.wasm', size: 64 }]))).toMatch(MESSAGE);
  });

  it('says that a voice has to be downloaded again, which so is not told to be on the device', async () => {
    device.site.set('one.onnx', FIRST);
    device.cache('hilight-voice-data').noRoomFor = ['one.onnx'];
    const voices = await import('../src/voice/built-in-voice');
    expect(await told(() => voices.soundOf('hola', 'es').catch(() => undefined))).toMatch(MESSAGE);
    expect(await voices.voiceStored('es')).toBe(false);
  });

  it('says it once a visit', async () => {
    const [space, { actionToast }, { noteNotStored, notKept }] = await Promise.all([import('../src/app/space'), import('../src/app/state'), import('../src/downloads/no-room')]);
    space.tellWhenNotKept();
    noteNotStored(new DOMException('', 'QuotaExceededError'));
    await settled();
    expect(actionToast.value?.message).toMatch(MESSAGE);
    actionToast.value = null;
    notKept.value = false;
    noteNotStored(new DOMException('', 'QuotaExceededError'));
    await settled();
    expect(actionToast.value).toBeNull();
  });
});

describe('the engine files of the voices', () => {
  /** The file behind an address of Vite's. With node_modules linked from another folder, the address is /@fs/ and its whole path. */
  function fileOf(url: string): string {
    const { pathname } = new URL(url, location.href);
    return pathname.startsWith('/@fs/') ? pathname.slice('/@fs'.length) : `.${pathname}`;
  }

  it('have the sizes a download is checked against', async () => {
    const { ENGINE_FILES } = await import('../src/voice/built-in-voice');
    for (const { url, size } of Object.values(ENGINE_FILES)) {
      const file = fileOf(url);
      expect(statSync(file).size, `the size of ${file}: run "npm ci" if its package is older than package.json asks for; after an update of it, correct the size in src/voice/built-in-voice.ts`).toBe(size);
    }
  });
});

describe('word forms', () => {
  const FORMS = gzipSync(strToU8('#hilight-forms 1\nfuimos\tir\n'));

  beforeEach(() => {
    const file = { path: 'forms.es.txt.gz', bytes: FORMS.length, sha256: sha256(FORMS).slice(0, 16), forms: 1, pairs: 1, lemmas: 1, source: '', licence: '', licenceUrl: '', credit: '', changes: '' };
    device.site.set('/forms/tables.json', strToU8(JSON.stringify({ format: 1, built: '', notice: '', languages: { es: { files: [file] } } })));
    device.site.set(`forms.es.txt.gz?v=${file.sha256}`, FORMS);
  });

  it('take no room after they are removed while they download', async () => {
    const app = await import('../src/app/form-tables');
    const file = [...device.site.keys()].at(-1)!;
    const letThrough = device.hold(file);
    const download = app.offerFormTable('es');
    await requested(file);
    await app.removeFormTableData('es');
    letThrough();
    await download;
    expect(device.stored('hilight-form-tables').filter((url) => url.includes('forms.es'))).toEqual([]);
  });
});

describe('a language pack', () => {
  const PACK = '.wasm';

  beforeEach(() => {
    const small = { url: 'https://site.example/pack.wasm', size: 64 };
    vi.doMock('../src/text/analysers/lindera-urls', () => ({ IPADIC_WASM: small, CEDICT_WASM: small }));
  });
  afterEach(() => vi.doUnmock('../src/text/analysers/lindera-urls'));

  /** The packs, with a book open that has never been split: only that needs the pack's file. */
  async function packsWithABook() {
    const packs = await import('../src/text/analysers/index');
    packs.analyserBookText.blocks = async () => ['本を読む。'];
    return packs;
  }

  it('takes no room after it is removed while it downloads', async () => {
    device.site.set(PACK, new Uint8Array(64).fill(3));
    const packs = await packsWithABook();
    const letThrough = device.hold(PACK);
    const download = packs.loadAnalyser('ja').catch(() => undefined);
    await requested(PACK);
    await packs.removeAnalyserData('ja');
    letThrough();
    await download;
    await settled();
    expect(device.stored('hilight-word-data')).toEqual([]);
  });

  it('is not downloaded twice at the same time when it is turned off and on again', async () => {
    device.site.set(PACK, new Uint8Array(64).fill(3));
    const packs = await packsWithABook();
    const letThrough = device.hold(PACK);
    void packs.loadAnalyser('ja').catch(() => undefined);
    await requested(PACK);
    packs.unloadAnalyser('ja');
    void packs.loadAnalyser('ja').catch(() => undefined);
    await settled();
    const signals = vi.mocked(fetch).mock.calls.filter(([url]) => String(url).endsWith(PACK)).map(([, init]) => init?.signal?.aborted);
    expect(signals).toEqual([true, false]);
    letThrough();
    await settled();
    expect(device.stored('hilight-word-data')).toHaveLength(1);
  });

  it('gives each of two who ask at once bytes of their own, as each hands them to a worker', async () => {
    device.site.set(PACK, new Uint8Array(64).fill(3));
    const { readPackFiles } = await import('../src/text/analysers/download');
    const ask = () => readPackFiles([{ url: 'https://site.example/pack.wasm', size: 64 }]).then(([bytes]) => structuredClone(bytes!.buffer, { transfer: [bytes!.buffer as ArrayBuffer] }).byteLength);
    expect(await Promise.all([ask(), ask()])).toEqual([64, 64]);
  });
});
