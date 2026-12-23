/**
 * The IPADIC Japanese language pack, the smaller of the two (see index.ts):
 * lindera with IPADIC, its words made by japanese.ts, running in a worker
 * (ipadic.worker.ts) so that starting it never freezes the page.
 */
import wasmUrl from 'lindera-wasm-ipadic-web/lindera_wasm_bg.wasm?url';
import type { Token } from '../tokenizer';
import { download } from './download';
import { analyserRefined, type LoadedAnalyser } from './index';
import type { IpadicBuildRequest } from './ipadic.worker';
import { otherReadingOf } from './japanese-both-readings';
import { readBesideOtherPack } from './japanese-marked-words';
import { IPADIC_SPLITS, SUDACHI_SPLITS } from './japanese-split-versions';
import type { SudachiPiece } from './japanese-sudachi-words';
import { KeptSplits, type KeptPart } from './kept-splits';
import type { BookSplitter } from './split-ahead';
import { ownBuffer, PreparedAnalyser, readyForBook, SleepingWorker, startAnalyserWorker, type PiecesBackend, type PreparedOptions, type Segment, type StartedWorker } from './prepared';

/** Of the progress bar: the download, then starting the worker; the rest is splitting the shown book. */
const SHARES = { downloaded: 0.8, started: 0.9 };

let wordSegmenter: Intl.Segmenter | null = null;

/** The browser's guess at a Japanese text's words, used until the worker has split it. */
function browserWords(text: string): Segment[] {
  wordSegmenter ??= new Intl.Segmenter('ja', { granularity: 'word' });
  return [...wordSegmenter.segment(text)].map(({ index, segment }) => ({ index, segment }));
}

/** The worker sends the words themselves (ipadic.worker.ts). */
const OPTIONS: PreparedOptions<Token> = { name: 'IPADIC', version: IPADIC_SPLITS, tokens: (_text, words) => words.map((word) => ({ ...word })), segments: browserWords };

/** Japanese words from lindera with IPADIC running in a worker; see PreparedAnalyser. */
export class PreparedIpadic extends PreparedAnalyser<Token> {
  constructor(backend: PiecesBackend<Token>, refined: (texts: readonly string[]) => void) {
    super(backend, refined, OPTIONS);
  }
}

/** Start the worker, hand it the file, and resolve once lindera is built there. */
async function startWorker(wasm: Uint8Array): Promise<StartedWorker<Token>> {
  const worker = new Worker(new URL('./ipadic.worker.ts', import.meta.url), { type: 'module' });
  const message: IpadicBuildRequest = { type: 'build', wasm: ownBuffer(wasm) };
  return { worker, backend: await startAnalyserWorker<Token>(worker, { message, transfer: [message.wasm] }, 'IPADIC') };
}

function ipadicWorker(): SleepingWorker<Token> {
  const worker = new SleepingWorker(async (progress: (fraction: number) => void = () => {}) => startWorker(await download(wasmUrl, progress)));
  worker.what = { kind: 'pack', language: 'ja' };
  return worker;
}

/** The pack for a visit that only splits a long book (split-ahead.ts). */
export function ipadicSplitter(): BookSplitter<Token> {
  const kept = new KeptSplits<Token, SudachiPiece>('ja', IPADIC_SPLITS, undefined, { version: SUDACHI_SPLITS, use: () => {} });
  return { worker: ipadicWorker(), kept, options: OPTIONS, shares: SHARES };
}

/**
 * Download lindera with IPADIC, build it in a worker, split the shown book
 * there, and return the analyser; progress covers all three steps. The
 * worker ends when unused and starts again when needed (SleepingWorker).
 */
export async function loadJapanese(onProgress: (fraction: number) => void): Promise<LoadedAnalyser> {
  const worker = ipadicWorker();
  const analyser = new PreparedIpadic(worker, (texts) => analyserRefined.notify('ja', texts));
  const besideSudachi = async (parts: KeptPart<SudachiPiece>[]) =>
    readBesideOtherPack(parts.length > 0 ? otherReadingOf(parts, (await import('./japanese-sudachi-words')).sudachiTokens) : null, SUDACHI_SPLITS);
  const kept = new KeptSplits<Token, SudachiPiece>('ja', IPADIC_SPLITS, undefined, { version: SUDACHI_SPLITS, use: besideSudachi });
  return readyForBook(analyser, worker, kept, SHARES, onProgress);
}
