/**
 * The on-device translation engine in a worker of its own, so translating
 * never blocks the page. One worker serves one language pair: it is started
 * with the engine (Mozilla's Bergamot build, see public/translation-engine)
 * and the pair's one or two models, and the page starts a new worker when
 * the pair changes (reusing one engine for several models crashed it in
 * testing). The settings are those Firefox uses
 * (toolkit/components/translations/content/translations-engine.worker.js).
 * A classic worker: the engine's loader is a classic script.
 */

/** The parts of the engine's Emscripten module used here. */
interface Deletable {
  delete(): void;
}
interface AlignedMemory extends Deletable {
  getByteArrayView(): Uint8Array;
}
interface Vector<T> extends Deletable {
  push_back(item: T): void;
  size(): number;
  get(index: number): T;
}
interface TranslationResponse extends Deletable {
  getTranslatedText(): string;
}
interface Bergamot {
  AlignedMemory: new (size: number, alignment: number) => AlignedMemory;
  AlignedMemoryList: new () => Vector<AlignedMemory>;
  VectorString: new () => Vector<string>;
  VectorResponseOptions: new () => Vector<{ qualityScores: boolean; alignment: boolean; html: boolean }>;
  TranslationModel: new (from: string, to: string, config: string, model: AlignedMemory, lex: AlignedMemory | null, vocabs: Vector<AlignedMemory>, quality: null) => Deletable;
  BlockingService: new (options: { cacheSize: number }) => {
    translate(model: Deletable, messages: Vector<string>, options: Deletable): Vector<TranslationResponse>;
    translateViaPivoting(first: Deletable, second: Deletable, messages: Vector<string>, options: Deletable): Vector<TranslationResponse>;
  };
}
interface ModuleOptions {
  wasmBinary: ArrayBuffer;
  wasmMemory: WebAssembly.Memory;
  print(message: string): void;
  printErr(message: string): void;
  onAbort(): void;
  onRuntimeInitialized(): void;
}

declare function importScripts(...urls: string[]): void;
declare function loadBergamot(options: ModuleOptions): Bergamot;

export interface ModelData {
  /** the engine's language codes, e.g. 'zh-Hans' */
  from: string;
  to: string;
  files: { type: string; bytes: ArrayBuffer }[];
}
export type WorkerRequest =
  | { type: 'start'; glue: string; wasm: ArrayBuffer; models: ModelData[] }
  /** `html`: the text is HTML; the engine carries its tags over onto the translated words they wrap. */
  | { type: 'translate'; id: number; text: string; html?: boolean };
export type WorkerReply =
  | { type: 'started'; memoryBytes: number }
  | { type: 'translated'; id: number; text: string; memoryBytes: number }
  | { type: 'failed'; id: number | null; error: string };

const scope = self as unknown as {
  postMessage(message: WorkerReply): void;
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
};

/** Byte alignment the engine expects for each kind of file. */
const ALIGNMENT: Record<string, number> = { model: 256, lex: 64, vocab: 64, srcvocab: 64, trgvocab: 64 };

const SETTINGS: Record<string, string> = {
  'beam-size': '1',
  normalize: '1.0',
  'word-penalty': '0',
  'max-length-break': '128',
  'mini-batch-words': '1024',
  workspace: '128',
  'max-length-factor': '2.0',
  'skip-cost': 'true',
  'cpu-threads': '0',
  quiet: 'true',
  'quiet-translation': 'true',
  // All of Mozilla's current models are *.intgemm.alphas.bin.
  'gemm-precision': 'int8shiftAlphaAll',
  alignment: 'soft',
};

/** Marian reads its settings as YAML with this exact indentation. */
function settingsText(): string {
  const indent = '            ';
  return `\n${Object.entries(SETTINGS)
    .map(([key, value]) => `${indent}${key}: ${value}\n`)
    .join('')}${indent}`;
}

let engine: { bergamot: Bergamot; service: InstanceType<Bergamot['BlockingService']>; models: Deletable[]; memory: WebAssembly.Memory } | null = null;
/** The engine's last log lines, sent along with an error. */
const log: string[] = [];
const remember = (line: string) => {
  log.push(line);
  if (log.length > 20) log.shift();
};

async function start(glue: string, wasm: ArrayBuffer, models: ModelData[]): Promise<number> {
  const url = URL.createObjectURL(new Blob([glue], { type: 'text/javascript' }));
  try {
    importScripts(url);
  } finally {
    URL.revokeObjectURL(url);
  }
  // 40 MiB to start, as Firefox does; the engine grows it as models need.
  const memory = new WebAssembly.Memory({ initial: 640, maximum: 32768 });
  const bergamot = await new Promise<Bergamot>((resolve, reject) => {
    const module = loadBergamot({
      wasmBinary: wasm,
      wasmMemory: memory,
      print: remember,
      printErr: remember,
      onAbort: () => reject(new Error('The translation engine stopped while starting')),
      onRuntimeInitialized: () => void Promise.resolve().then(() => resolve(module)),
    });
  });
  const built = models.map((model) => buildModel(bergamot, model));
  engine = { bergamot, service: new bergamot.BlockingService({ cacheSize: 0 }), models: built, memory };
  return memory.buffer.byteLength;
}

function buildModel(bergamot: Bergamot, { from, to, files }: ModelData): Deletable {
  const aligned = new Map<string, AlignedMemory>();
  for (const { type, bytes } of files) {
    const alignment = ALIGNMENT[type];
    if (!alignment) throw new Error(`Unknown model file type ${type}`);
    const memory = new bergamot.AlignedMemory(bytes.byteLength, alignment);
    memory.getByteArrayView().set(new Uint8Array(bytes));
    aligned.set(type, memory);
  }
  const vocabs = new bergamot.AlignedMemoryList();
  const shared = aligned.get('vocab');
  const pair = [aligned.get('srcvocab'), aligned.get('trgvocab')];
  if (shared) vocabs.push_back(shared);
  else if (pair[0] && pair[1]) pair.forEach((vocab) => vocabs.push_back(vocab!));
  else throw new Error('The model has no vocabulary');
  const model = aligned.get('model');
  if (!model) throw new Error('The model file is missing');
  return new bergamot.TranslationModel(from, to, settingsText(), model, aligned.get('lex') ?? null, vocabs, null);
}

function translate(text: string, html: boolean): string {
  if (!engine) throw new Error('The translation engine is not started');
  const { bergamot, service, models } = engine;
  const messages = new bergamot.VectorString();
  const options = new bergamot.VectorResponseOptions();
  let responses: Vector<TranslationResponse> | null = null;
  try {
    messages.push_back(text);
    options.push_back({ qualityScores: false, alignment: html, html });
    const [first, second] = models;
    if (!first) throw new Error('No model is loaded');
    responses = second ? service.translateViaPivoting(first, second, messages, options) : service.translate(first, messages, options);
    return responses.get(0).getTranslatedText();
  } finally {
    messages.delete();
    options.delete();
    responses?.delete();
  }
}

scope.onmessage = async ({ data }) => {
  const id = data.type === 'translate' ? data.id : null;
  try {
    if (data.type === 'start') {
      scope.postMessage({ type: 'started', memoryBytes: await start(data.glue, data.wasm, data.models) });
    } else {
      const text = translate(data.text, data.html === true);
      scope.postMessage({ type: 'translated', id: data.id, text, memoryBytes: engine?.memory.buffer.byteLength ?? 0 });
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    scope.postMessage({ type: 'failed', id, error: log.length ? `${message} (engine log: ${log.slice(-5).join(' | ')})` : message });
  }
};
