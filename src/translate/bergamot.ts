/**
 * On-device translation with Mozilla's Bergamot engine (the one Firefox
 * uses), for browsers without a translator of their own. The engine
 * (public/translation-engine, 5 MB) and each pair's models (22 to 55 MB per
 * direction) are downloaded only after the reader agrees, checked against
 * their SHA-256 and kept in the 'hilight-translation-data' cache, so later
 * translations work offline. The engine runs in a worker, one per language
 * pair: a new pair stops the old worker and starts a fresh engine.
 */
import type { WorkerReply, WorkerRequest } from './bergamot.worker';
import { fetchFiles, pruneStored, removeStored, storedOf, type DownloadProgress, type ExpectedFile } from './files';
import { allModelKeys, modelFiles, modelMemoryMb, modelSteps } from './models';
import { toSimplified } from '../text/simplified';

const ENGINE_DIR = `${import.meta.env.BASE_URL}translation-engine/`;
/** The engine's loader and its WASM, as shipped in public/translation-engine (see NOTICE there). */
const ENGINE_FILES: ExpectedFile[] = [
  { url: `${ENGINE_DIR}bergamot-translator-v0.6.0.js`, size: 100_187, sha256: 'faff1ef6285b0d26f01787776fd49299dfb756ecb9688aa990c250e66797b47d' },
  { url: `${ENGINE_DIR}bergamot-translator-v0.6.0.wasm`, size: 4_960_506, sha256: 'a3a89d9ad0a4ed8f27bf3e403701b23f5709816f6376438503f2fa5b0182c2dc' },
];
const engineFiles = () => ENGINE_FILES.map((file) => ({ ...file, url: new URL(file.url, location.href).href }));

/** The app's language codes that the models know under another one. */
const ENGINE_CODES: Record<string, string> = { zh: 'zh-Hans' };
const engineCode = (language: string) => ENGINE_CODES[language] ?? language;

/** The text as the model for `from` reads it: Chinese in Simplified characters, since the model knows no other. */
const asModelReadsIt = (text: string, from: string) => (from === 'zh' ? toSimplified(text) : text);

/** A module that uses WASM SIMD; the engine needs it (Chrome 91, Firefox 89, Safari 16.4 and later). */
const SIMD_TEST = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]);

/** Whether this browser can run the engine at all. */
export function canRunEngine(): boolean {
  try {
    return typeof Worker === 'function' && typeof crypto?.subtle?.digest === 'function' && typeof WebAssembly === 'object' && WebAssembly.validate(SIMD_TEST);
  } catch {
    return false;
  }
}

export interface OnDeviceInfo {
  /** MB still to download; 0 when everything is on the device */
  downloadMb: number;
  /** MB of memory the engine takes while in use */
  memoryMb: number;
}

/** What translating `from` into `to` on this device takes, or null when it cannot be done here. */
export async function onDeviceInfo(from: string, to: string): Promise<OnDeviceInfo | null> {
  const steps = modelSteps(from, to);
  if (!steps || !canRunEngine()) return null;
  const files = [...engineFiles(), ...steps.flatMap(modelFiles)];
  const stored = await storedOf(files);
  const missing = files.filter((file) => !stored.has(file.url)).reduce((sum, file) => sum + file.size, 0);
  return { downloadMb: Math.round(missing / 1e5) / 10, memoryMb: modelMemoryMb(steps) };
}

interface Engine {
  pair: string;
  worker: Worker;
  ready: Promise<void>;
  waiting: Map<number, { resolve(text: string): void; reject(error: Error): void }>;
  /** Aborted when the engine is stopped, which ends its download. */
  download: AbortController;
}
let engine: Engine | null = null;
let nextId = 1;
/** Bytes of WASM memory the engine reported last; for measuring. */
let memoryBytes = 0;

export function engineMemoryBytes(): number {
  return memoryBytes;
}

function stopEngine(): void {
  if (!engine) return;
  engine.worker.terminate();
  engine.download.abort();
  for (const { reject } of engine.waiting.values()) reject(new Error('The translation engine was stopped'));
  engine = null;
}

function startEngine(from: string, to: string, onProgress?: DownloadProgress): Engine {
  const steps = modelSteps(from, to);
  if (!steps) throw new Error(`No models to translate ${from} into ${to}`);
  const worker = new Worker(new URL('./bergamot.worker.ts', import.meta.url));
  const waiting = new Map<number, { resolve(text: string): void; reject(error: Error): void }>();
  let started: { resolve(): void; reject(error: Error): void } | null = null;
  const download = new AbortController();
  const ready = new Promise<void>((resolve, reject) => (started = { resolve, reject }));
  const fail = (error: Error) => {
    started?.reject(error);
    for (const { reject } of waiting.values()) reject(error);
    waiting.clear();
  };
  worker.onerror = (event) => fail(new Error(event.message || 'The translation engine failed'));
  worker.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
    if (data.type === 'started') {
      memoryBytes = data.memoryBytes;
      started?.resolve();
      return;
    }
    if (data.type === 'translated') {
      memoryBytes = data.memoryBytes;
      waiting.get(data.id)?.resolve(data.text);
      waiting.delete(data.id);
    } else if (data.id === null) {
      fail(new Error(data.error));
    } else {
      waiting.get(data.id)?.reject(new Error(data.error));
      waiting.delete(data.id);
    }
  };

  void (async () => {
    const modelLists = steps.map(modelFiles);
    const bytes = await fetchFiles([...engineFiles(), ...modelLists.flat()], onProgress, download.signal);
    const [glue, wasm, ...rest] = bytes;
    const models = steps.map((key, i) => ({
      from: engineCode(key.slice(0, 2)),
      to: engineCode(key.slice(2)),
      files: modelLists[i]!.map((file) => ({ type: file.type, bytes: rest.shift()! })),
    }));
    const request: WorkerRequest = { type: 'start', glue: new TextDecoder().decode(glue), wasm: wasm!, models };
    worker.postMessage(request, [wasm!, ...models.flatMap((model) => model.files.map((file) => file.bytes))]);
  })().catch((error: unknown) => fail(error instanceof Error ? error : new Error(String(error))));

  return { pair: `${from}>${to}`, worker, ready, waiting, download };
}

/**
 * Translate a text on this device, downloading what is missing first.
 * `onProgress` gets the downloaded fraction 0..1 while files are fetched.
 * Rejects when a file cannot be fetched or checked, or the engine fails;
 * the next call then starts over.
 */
export async function translateOnDevice(text: string, from: string, to: string, onProgress?: DownloadProgress, html = false): Promise<string> {
  const pair = `${from}>${to}`;
  if (engine?.pair !== pair) {
    stopEngine();
    engine = startEngine(from, to, onProgress);
  }
  const current = engine;
  try {
    await current.ready;
  } catch (error) {
    if (engine === current) stopEngine();
    throw error;
  }
  const id = nextId++;
  const result = new Promise<string>((resolve, reject) => current.waiting.set(id, { resolve, reject }));
  const request: WorkerRequest = { type: 'translate', id, text: asModelReadsIt(text, from), ...(html && { html }) };
  current.worker.postMessage(request);
  return result;
}

/** Stop the engine and the download it waits for (a download that has not started to arrive); the next translation starts over. */
export function stopOnDevice(): void {
  stopEngine();
}

/** Stop the engine and delete every stored engine and model file. */
export async function removeOnDeviceData(): Promise<void> {
  stopEngine();
  await removeStored();
}

// Files of an older engine or model table are no use to this version.
void pruneStored([...engineFiles(), ...allModelKeys().flatMap(modelFiles)].map((file) => file.url));
