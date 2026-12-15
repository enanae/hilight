/**
 * The IPADIC Japanese language pack (lindera with IPADIC, japanese.ts) in a
 * worker of its own (see japanese-ipadic.ts). Starting lindera unpacks the
 * dictionary inside its 16.5 MB WebAssembly file: about a second in Chrome,
 * but 22 seconds in Safari on an iPhone simulator, with the page frozen the
 * whole time (thread "Test every supported file type", 15 Dec 2026). Here it
 * runs beside the page, which stays free to scroll and answer taps.
 *
 * Messages in: { type: 'build', wasm } once, with the downloaded file
 * (transferred, not copied), then analyse requests (see prepared.ts).
 * Messages out: see prepared.ts; the results are the text's words, made here
 * in full, because making them splits parts of the text again (japanese.ts).
 */
import initLindera, { TokenizerBuilder } from 'lindera-wasm-ipadic-web';
import type { Analyser, Token } from '../tokenizer';
import { japaneseAnalyser } from './japanese';
import type { AnalyseRequest, WorkerReply } from './prepared';

export interface IpadicBuildRequest {
  type: 'build';
  wasm: ArrayBuffer;
}

let analyser: Analyser | null = null;

const reply = (message: WorkerReply<Token>) => (self as unknown as Worker).postMessage(message);

async function build(wasm: ArrayBuffer): Promise<void> {
  await initLindera({ module_or_path: wasm });
  const builder = new TokenizerBuilder();
  builder.setDictionary('embedded://ipadic');
  builder.setMode('normal');
  // build() consumes the builder; the tokenizer lives as long as the worker.
  analyser = japaneseAnalyser(builder.build());
}

self.onmessage = (event: MessageEvent<IpadicBuildRequest | AnalyseRequest>) => {
  const request = event.data;
  if (request.type === 'build') {
    build(request.wasm).then(
      () => reply({ type: 'built' }),
      (error: unknown) => reply({ type: 'failed', message: error instanceof Error ? error.message : String(error) }),
    );
  } else {
    reply({ type: 'analysed', id: request.id, results: request.texts.map((text) => analyser?.tokenize(text) ?? []) });
  }
};
