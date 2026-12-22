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
import { KiwiBuilder } from 'kiwi-nlp';
import list from './kiwi-files.json';
import { growStraightToFullSize } from './kiwi-memory';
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
  growStraightToFullSize();
  // Kiwi fetches its WebAssembly by address: given the downloaded bytes, so it is not downloaded twice.
  const address = URL.createObjectURL(new Blob([wasm], { type: 'application/wasm' }));
  try {
    const builder = await KiwiBuilder.create(address);
    kiwi = (await builder.build({ modelFiles: handedOnce(files), modelType: list.modelType as 'knlm', loadMultiDict: false, loadTypoDict: false })) as unknown as KiwiInstance;
  } finally {
    URL.revokeObjectURL(address);
  }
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
