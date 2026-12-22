/**
 * Kiwi, the Korean analyser, in a worker of its own (see korean-kiwi.ts).
 * Building Kiwi from its model takes seconds on a phone and splitting a whole
 * book takes more; in the page, both froze it (10 s at a phone's speed in
 * testing). Here they run beside the page, which stays free to scroll and
 * answer taps.
 *
 * Messages in: { type: 'build', wasm, files } once, with the downloaded
 * bytes (transferred, not copied); then { type: 'analyse', id, texts }.
 * Messages out: { type: 'built' } or { type: 'failed', message }; and
 * { type: 'analysed', id, results }, the morphemes of each text in order.
 */
// kiwi-nlp's own module, not its KiwiBuilder, so that the model files can be let go once Kiwi is built (see below).
import initKiwi from 'kiwi-nlp/dist/build/kiwi-wasm.js';
import list from './kiwi-files.json';
import type { KiwiMorpheme } from './korean-kiwi';
import { kiwiMorphemes, type KiwiAnswer } from './korean-names';
import type { AnalyseRequest, WorkerReply } from './prepared';

interface KiwiInstance {
  tokenize(text: string): KiwiAnswer[];
}

export interface KiwiBuildRequest {
  type: 'build';
  wasm: ArrayBuffer;
  files: Record<string, ArrayBuffer>;
}

type KiwiWorkerRequest = KiwiBuildRequest | AnalyseRequest;

let kiwi: KiwiInstance | null = null;

const reply = (message: WorkerReply<KiwiMorpheme>) => (self as unknown as Worker).postMessage(message);

async function build(wasm: ArrayBuffer, files: Record<string, ArrayBuffer>): Promise<void> {
  // Kiwi fetches its WebAssembly by address: given the downloaded bytes, so it is not downloaded twice.
  const address = URL.createObjectURL(new Blob([wasm], { type: 'application/wasm' }));
  try {
    kiwi = await builtWithoutKeepingFiles(address, handedOnce(files));
  } finally {
    URL.revokeObjectURL(address);
  }
}

/** Kiwi's WebAssembly module as kiwi-nlp (0.21) starts it: its commands, and the Emscripten file system it reads models from. */
interface KiwiModule {
  api(json: string): string;
  FS: { mkdir(path: string): void; writeFile(path: string, data: Uint8Array): void; unlink(path: string): void; rmdir(path: string): void };
}

const MODEL_FOLDER = 'model';

/**
 * Kiwi built as kiwi-nlp's KiwiBuilder builds it, with its model files then taken out of Kiwi's file system: Kiwi reads
 * them once while it is built and never again, yet KiwiBuilder kept all 44 MB of them for as long as Kiwi lives
 * (22 Dec 2026: a long Korean book with 30,000 saved words reached 1,198 MB on an iPhone once Kiwi was built, where
 * iOS closes a page at about 1,060 MB).
 */
async function builtWithoutKeepingFiles(wasmAddress: string, modelFiles: Record<string, Uint8Array>): Promise<KiwiInstance> {
  const module = (await initKiwi({ locateFile: (path: string) => (path.endsWith('.wasm') ? wasmAddress : path) })) as KiwiModule;
  const command = (method: string, args: unknown[], id?: number): unknown => JSON.parse(module.api(JSON.stringify({ method, id, args })));
  const names = Object.keys(modelFiles);
  module.FS.mkdir(MODEL_FOLDER);
  for (const [name, bytes] of Object.entries(modelFiles)) module.FS.writeFile(`${MODEL_FOLDER}/${name}`, bytes);
  const id = command('build', [{ modelPath: MODEL_FOLDER, modelType: list.modelType, loadMultiDict: false, loadTypoDict: false }]) as number;
  for (const name of names) module.FS.unlink(`${MODEL_FOLDER}/${name}`);
  module.FS.rmdir(MODEL_FOLDER);
  return { tokenize: (text: string) => command('tokenize', [text], id) as KiwiAnswer[] };
}

/**
 * The model files, each given out once and then let go: Kiwi copies them into its own file system, and a copy kept
 * here as well held about 90 MB more while Kiwi was built, the moment the page uses the most memory.
 */
function handedOnce(files: Record<string, ArrayBuffer>): Record<string, Uint8Array> {
  const left = new Map(Object.entries(files));
  for (const name of left.keys()) delete files[name];
  const out: Record<string, Uint8Array> = {};
  for (const name of left.keys()) {
    Object.defineProperty(out, name, {
      enumerable: true,
      get() {
        const bytes = left.get(name);
        left.delete(name);
        return new Uint8Array(bytes ?? new ArrayBuffer(0));
      },
    });
  }
  return out;
}

/** Only what the page reads of each morpheme, so the reply stays small. */
function analyse(text: string): ReturnType<typeof kiwiMorphemes> {
  if (!kiwi) return [];
  return kiwiMorphemes(kiwi, text);
}

self.onmessage = (event: MessageEvent<KiwiWorkerRequest>) => {
  const request = event.data;
  if (request.type === 'build') {
    build(request.wasm, request.files).then(
      () => reply({ type: 'built' }),
      (error: unknown) => reply({ type: 'failed', message: error instanceof Error ? error.message : String(error) }),
    );
  } else {
    reply({ type: 'analysed', id: request.id, results: request.texts.map(analyse) });
  }
};
