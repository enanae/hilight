/**
 * Sudachi, the Japanese analyser, in a worker of its own (see
 * japanese-sudachi.ts). Unpacking its 217 MB dictionary and building the
 * tokenizer from it take seconds on a phone; here they run beside the page,
 * which stays free to scroll and answer taps.
 *
 * Messages in: { type: 'build', wasm, dictionary } once, with the downloaded
 * bytes (transferred, not copied; the dictionary gzip-compressed), then
 * analyse requests (see prepared.ts). Messages out: see prepared.ts; the
 * results are SudachiPieces, placed in the text as string indices.
 */
import { initSync, SudachiStateless, TokenizeMode } from './sudachi-glue.js';
import { sudachiPieces, type SudachiPiece } from './japanese-sudachi-words';
import type { AnalyseRequest, WorkerReply } from './prepared';

export interface SudachiBuildRequest {
  type: 'build';
  wasm: ArrayBuffer;
  /** The dictionary, gzip-compressed. */
  dictionary: ArrayBuffer;
}

let sudachi: SudachiStateless | null = null;

const reply = (message: WorkerReply<SudachiPiece>) => (self as unknown as Worker).postMessage(message);

/** Some servers send the file already unpacked (as if it were sent compressed), so look at its first bytes. */
async function unpack(compressed: ArrayBuffer): Promise<Uint8Array> {
  const bytes = new Uint8Array(compressed);
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes;
  const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function build(wasm: ArrayBuffer, dictionary: ArrayBuffer): Promise<void> {
  initSync({ module: wasm });
  const tokenizer = new SudachiStateless();
  // Sudachi copies the dictionary into its own memory: the unpacked bytes here can go once it has.
  tokenizer.initialize_from_bytes(await unpack(dictionary));
  sudachi = tokenizer;
}

function analyse(text: string): SudachiPiece[] {
  const tokenizer = sudachi;
  return tokenizer ? sudachiPieces((given) => tokenizer.tokenize_raw(given, TokenizeMode.B), text) : [];
}

self.onmessage = (event: MessageEvent<SudachiBuildRequest | AnalyseRequest>) => {
  const request = event.data;
  if (request.type === 'build') {
    build(request.wasm, request.dictionary).then(
      () => reply({ type: 'built' }),
      (error: unknown) => reply({ type: 'failed', message: error instanceof Error ? error.message : String((error as { details?: string })?.details ?? error) }),
    );
  } else {
    reply({ type: 'analysed', id: request.id, results: request.texts.map(analyse) });
  }
};
