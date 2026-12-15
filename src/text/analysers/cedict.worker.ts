/**
 * The Chinese language pack (lindera with CC-CEDICT, chinese.ts) in a worker
 * of its own (see chinese-pack.ts). Starting lindera unpacks the dictionary
 * inside its WebAssembly file, which froze the page for seconds in Safari when
 * it ran there (Japanese, its twin, froze an iPhone simulator for 22 seconds,
 * 15 Dec 2026). Here it runs beside the page, which stays free to scroll and
 * answer taps.
 *
 * Messages in: { type: 'build', wasm, texts } once, with the downloaded file
 * (transferred, not copied) and the shown book's text, whose names are found
 * once the word counts are in (chinese-names.ts); then analyse requests (see
 * prepared.ts), and { type: 'book', texts } when another book is shown. Messages out: see prepared.ts; the results are where each
 * text's words are (chinese-places.ts). The page makes the words from them,
 * because they follow the reader's settings (the script, how readings are
 * written).
 */
import initLindera, { TokenizerBuilder } from 'lindera-wasm-cc-cedict-web';
import { bookNames, commonCharacters } from './chinese-names';
import { chinesePlaces } from './chinese-places';
import { chineseWords, loadChineseWords, setBookNames } from './chinese-words';
import type { LinderaTokenizer, Placed } from './lindera';
import type { AnalyseRequest, WorkerReply } from './prepared';

export interface CedictBuildRequest {
  type: 'build';
  wasm: ArrayBuffer;
  /** The shown book's text, block by block. */
  texts: string[];
}

/** A message that another book is shown: its names are found from now on. */
export interface CedictBookMessage {
  type: 'book';
  texts: string[];
}

let tokenizer: LinderaTokenizer | null = null;
/** The shown book's text: the last one the page sent. */
let bookTexts: readonly string[] = [];

const reply = (message: WorkerReply<Placed>) => (self as unknown as Worker).postMessage(message);

/** Keep the names of the shown book whole (chinese-names.ts), once the word counts are in. */
function findNames(built: LinderaTokenizer): void {
  const list = chineseWords();
  setBookNames(list ? bookNames(bookTexts, built, commonCharacters(list)) : []);
}

async function build(wasm: ArrayBuffer): Promise<void> {
  // Without the counts (offline before they were ever fetched), lindera's own split is used.
  const counts = loadChineseWords();
  await initLindera({ module_or_path: wasm });
  const builder = new TokenizerBuilder();
  builder.setDictionary('embedded://cc-cedict');
  builder.setMode('normal');
  // build() consumes the builder; the tokenizer lives as long as the worker.
  const built = builder.build();
  await counts;
  findNames(built);
  tokenizer = built;
}

self.onmessage = (event: MessageEvent<CedictBuildRequest | CedictBookMessage | AnalyseRequest>) => {
  const request = event.data;
  if (request.type === 'book') {
    bookTexts = request.texts;
    if (tokenizer) findNames(tokenizer);
  } else if (request.type === 'build') {
    bookTexts = request.texts;
    build(request.wasm).then(
      () => reply({ type: 'built' }),
      (error: unknown) => reply({ type: 'failed', message: error instanceof Error ? error.message : String(error) }),
    );
  } else {
    // Plain objects: lindera's own piece objects are freed once read (lindera.ts).
    reply({ type: 'analysed', id: request.id, results: request.texts.map((text) => (tokenizer ? chinesePlaces(tokenizer, text) : [])) });
  }
};
