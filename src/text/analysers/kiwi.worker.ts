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
import type { KiwiMorpheme } from './korean-kiwi';

interface KiwiInstance {
  tokenize(text: string): KiwiMorpheme[];
}

export type KiwiWorkerRequest =
  | { type: 'build'; wasm: ArrayBuffer; files: Record<string, ArrayBuffer> }
  | { type: 'analyse'; id: number; texts: string[] };

export type KiwiWorkerReply =
  | { type: 'built' }
  | { type: 'failed'; message: string }
  | { type: 'analysed'; id: number; results: KiwiMorpheme[][] };

let kiwi: KiwiInstance | null = null;

const reply = (message: KiwiWorkerReply) => (self as unknown as Worker).postMessage(message);

async function build(wasm: ArrayBuffer, files: Record<string, ArrayBuffer>): Promise<void> {
  // Kiwi fetches its WebAssembly by address: given the downloaded bytes, so it is not downloaded twice.
  const address = URL.createObjectURL(new Blob([wasm], { type: 'application/wasm' }));
  try {
    const builder = await KiwiBuilder.create(address);
    const modelFiles = Object.fromEntries(Object.entries(files).map(([name, bytes]) => [name, new Uint8Array(bytes)]));
    kiwi = (await builder.build({ modelFiles, modelType: 'cong', loadMultiDict: false, loadTypoDict: false })) as unknown as KiwiInstance;
  } finally {
    URL.revokeObjectURL(address);
  }
}

/** Only what the page reads of each morpheme, so the reply stays small. */
function analyse(text: string): KiwiMorpheme[] {
  if (!kiwi) return [];
  return kiwi.tokenize(text).map(({ str, tag, position, length }) => ({ str, tag, position, length }));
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
