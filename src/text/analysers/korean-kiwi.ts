/**
 * Korean words from Kiwi (Korean Intelligent Word Identifier), the larger and
 * more accurate of the two Korean analysers (see index.ts).
 *
 * Kiwi cuts the text into morphemes, each with its dictionary form and tag:
 * 물었습니다 is 묻/VV-I + 었/EP + 습니다/EF, so it knows 물었다 is "asked"
 * (묻다) and not "bit" (물다). A reader sees one word between spaces, so the
 * morphemes join into one token again, as in the lindera adapter (korean.ts):
 * morphemes with no gap between them are one word, and only punctuation and
 * symbols (tags starting with S, other than SL for Latin letters, SH for
 * Hanja and SN for digits, and Kiwi's W_ tags for addresses and emoji) break
 * it. A run with no letter in it is not a word.
 *
 * The word's dictionary form comes from the same rules as the lindera
 * adapter's (koreanLemma in korean.ts), read from Kiwi's morphemes:
 *
 * - The tag's irregular-conjugation mark is dropped (VV-I is VV): Kiwi already
 *   gives the stem in its dictionary spelling (묻, 아름답).
 * - Nouns, roots, Latin and Hanja written together are one compound, saved
 *   whole and listing its parts for looking up when the whole has no entry:
 *   금도끼를 → 금도끼 (금 + 도끼). Kiwi, unlike ko-dic, does not chop names it
 *   does not know into fragments, so none of the lindera adapter's repairs
 *   for that are needed.
 * - Hanja printed after a Hangul word as a gloss (출창出窓을) is left out of the
 *   dictionary form, as in the lindera adapter.
 * - Kiwi's marks for a normalised final consonant (Z_ tags) carry no meaning
 *   and are passed over.
 * - Kiwi cuts finer than a dictionary's headwords in a few regular ways, so
 *   those pieces join again: number words (열 + 여덟 → 열여덟, 열 + 두 →
 *   열두), a counting noun after a noun (주인 + 놈 → 주인놈), a doubled
 *   adverb (가끔 + 가끔 → 가끔가끔), an adverb before 하다, 되다 or 나다
 *   (못하다, 잘나다, 두근두근하다; not 안, which negates the verb after it),
 *   아니 before 하다 (아니하다), and a noun before 없이 (두말없이).
 */
import type { Analyser, Token } from '../tokenizer';
import { normalizeWord } from '../tokenizer';
import { download } from './download';
import { analyserBookText, analyserRefined, type LoadedAnalyser } from './index';
import type { KiwiWorkerReply, KiwiWorkerRequest } from './kiwi.worker';
import { koreanLemma, type Morpheme } from './korean';
import { KIWI_DOWNLOAD_SHARE, KIWI_WASM, kiwiModelFiles, type KiwiFile } from './kiwi-urls';

/** What the adapter reads of one of Kiwi's morphemes; positions are in UTF-16 code units, like JavaScript's. */
export interface KiwiMorpheme {
  str: string;
  tag: string;
  position: number;
  length: number;
}

/** Tags of nouns that join into one compound when written together. */
const COMPOUNDING = new Set(['NNG', 'NNP', 'NNB', 'NR', 'XR', 'SL', 'SH', 'UNKNOWN']);
/** One-syllable verb stems that make one dictionary verb with the adverb before them. */
const ADVERB_VERBS = new Set(['하', '되', '나']);
const VERB_STEMS = new Set(['VV', 'VX', 'XSV']);
/** Tags a part needs to be offered for looking up on its own. */
const PART_TAGS = new Set(['NNG', 'NNP', 'XR']);
const HANJA_ONLY = /^\p{Script=Han}+$/u;
const HANGUL = /\p{Script=Hangul}/u;

/** The tag without Kiwi's marks for irregular (-I) and regular (-R) conjugation; UN, an unknown morpheme, as the lindera adapter names it. */
function plainTag(tag: string): string {
  const plain = tag.replace(/-[A-Z]$/, '');
  return plain === 'UN' ? 'UNKNOWN' : plain;
}

/** Punctuation, symbols, and Kiwi's addresses, emoji and the like: none is part of a word. */
function breaksWord(morpheme: KiwiMorpheme): boolean {
  const tag = plainTag(morpheme.tag);
  if (tag.startsWith('W_')) return true;
  return tag.startsWith('S') && tag !== 'SL' && tag !== 'SH' && tag !== 'SN';
}

/** The word's morphemes as the lemma rules read them: Z_ marks dropped, a Hanja gloss after Hangul dropped. */
function readable(morphemes: readonly KiwiMorpheme[]): Morpheme[] {
  const plain = morphemes.map((m) => ({ surface: m.str, tag: plainTag(m.tag) })).filter((m) => !m.tag.startsWith('Z'));
  const firstHangul = plain.findIndex((m) => HANGUL.test(m.surface));
  if (firstHangul < 0) return plain;
  return plain.filter((m, i) => i <= firstHangul || !(m.tag === 'SH' && HANJA_ONLY.test(m.surface)));
}

/** Join what Kiwi cut finer than a dictionary's headword (see the list at the top of this file), other than noun compounds. */
function joinHeadwords(morphemes: readonly Morpheme[]): Morpheme[] {
  const out: Morpheme[] = [];
  for (const morpheme of morphemes) {
    const last = out[out.length - 1];
    if (last && last.tag === 'MAG' && morpheme.tag === 'MAG' && morpheme.surface !== '없이') {
      out[out.length - 1] = { surface: last.surface + morpheme.surface, tag: 'MAG' };
    } else if (
      last &&
      VERB_STEMS.has(morpheme.tag) &&
      ADVERB_VERBS.has(morpheme.surface) &&
      ((last.tag === 'MAG' && last.surface !== '안') || (last.tag === 'IC' && last.surface === '아니' && morpheme.surface === '하'))
    ) {
      out[out.length - 1] = { surface: last.surface + morpheme.surface, tag: 'VV' };
    } else if (last && last.tag === 'NR' && morpheme.tag === 'MM') {
      out[out.length - 1] = { surface: last.surface + morpheme.surface, tag: 'NR' };
    } else {
      out.push(morpheme);
    }
  }
  return out;
}

/**
 * The morphemes with each run of compounding nouns joined into one noun, and
 * the parts of the first such run when it had more than one.
 */
function joinCompounds(morphemes: readonly Morpheme[]): { joined: Morpheme[]; parts?: string[] } {
  const joined: Morpheme[] = [];
  let parts: string[] | undefined;
  let run: Morpheme[] = [];
  const flush = () => {
    if (run.length === 0) return;
    if (run.length > 1 && parts === undefined && run.every((m) => PART_TAGS.has(m.tag))) parts = run.map((m) => normalizeWord(m.surface, 'ko'));
    joined.push({ surface: run.map((m) => m.surface).join(''), tag: run.length > 1 ? 'NNG' : run[0]!.tag });
    run = [];
  };
  for (const [i, morpheme] of morphemes.entries()) {
    const next = morphemes[i + 1];
    // A suffix between two nouns is inside the compound (저작 + 자 + 표시); one at the end is not (사람들 is 사람).
    const insideCompound = morpheme.tag === 'XSN' && run.length > 0 && next !== undefined && COMPOUNDING.has(next.tag);
    if (COMPOUNDING.has(morpheme.tag) || insideCompound) {
      run.push(morpheme);
    } else if (morpheme.tag === 'MAG' && morpheme.surface === '없이' && run.length > 0) {
      run.push(morpheme);
      // A determiner just before belongs to it too (두 + 말 + 없이 → 두말없이).
      const before = joined[joined.length - 1]?.tag === 'MM' ? joined.pop()!.surface : '';
      const surface = before + run.map((m) => m.surface).join('');
      run = [];
      joined.push({ surface, tag: 'MAG' });
    } else {
      flush();
      joined.push(morpheme);
    }
  }
  flush();
  return parts ? { joined, parts } : { joined };
}

function runToken(text: string, morphemes: readonly KiwiMorpheme[]): Token {
  if (!/\p{L}/u.test(text)) return { text, isWord: false };
  const { joined, parts } = joinCompounds(joinHeadwords(readable(morphemes)));
  const lemma = koreanLemma(joined) ?? text;
  const token: Token = { text, isWord: true, lemma: normalizeWord(lemma, 'ko') };
  // Parts only for a word saved as the compound itself, not one that goes on with 하다 or 되다.
  if (parts && normalizeWord(parts.join(''), 'ko') === token.lemma) token.parts = parts;
  return token;
}

/**
 * Turn Kiwi's morphemes for a text into tokens that cover the text exactly,
 * one word per run of touching morphemes (see the rule at the top of this
 * file). Text that no morpheme covers becomes non-word tokens.
 */
export function kiwiTokens(text: string, morphemes: readonly KiwiMorpheme[]): Token[] {
  const tokens: Token[] = [];
  let position = 0;
  let run: KiwiMorpheme[] = [];
  let runStart = 0;
  let runEnd = 0;
  const gap = (end: number) => {
    if (end > position) tokens.push({ text: text.slice(position, end), isWord: false });
    position = Math.max(position, end);
  };
  const flushRun = () => {
    if (run.length === 0) return;
    gap(runStart);
    tokens.push(runToken(text.slice(runStart, runEnd), run));
    position = runEnd;
    run = [];
  };
  const sorted = [...morphemes].sort((a, b) => a.position - b.position);
  for (const morpheme of sorted) {
    const start = morpheme.position;
    const end = morpheme.position + morpheme.length;
    if (start < position || end > text.length) continue;
    if (breaksWord(morpheme)) {
      flushRun();
      continue;
    }
    // Kiwi's morphemes can overlap (주 + ᆷ세 both start at 줌), so a run goes on while the next starts within it.
    if (run.length > 0 && start <= runEnd) {
      run.push(morpheme);
      runEnd = Math.max(runEnd, end);
      continue;
    }
    flushRun();
    run = [morpheme];
    runStart = start;
    runEnd = end;
  }
  flushRun();
  gap(text.length);
  return tokens;
}

/** What the adapter needs of a built Kiwi. */
export interface KiwiTokenizer {
  tokenize(text: string): KiwiMorpheme[];
}

export function kiwiAnalyser(kiwi: KiwiTokenizer): Analyser {
  return {
    tokenize(text) {
      return kiwiTokens(text, kiwi.tokenize(text));
    },
  };
}

/** What the worker-backed analyser needs of Kiwi: the morphemes of several texts at once, worked out elsewhere. */
export interface KiwiBackend {
  analyse(texts: string[]): Promise<KiwiMorpheme[][]>;
}

/** How many texts go to the worker in one message, so that progress can be told while a book is prepared. */
const BATCH = 40;
/** At most this many texts' tokens are kept; the oldest go first. */
const MAX_TEXTS = 60_000;
/** A run of letters, digits and marks: what the page splits a text it has not had back from Kiwi yet into. */
const RUN = /[\p{L}\p{N}\p{M}]+/gu;
/** How long after the last answer from Kiwi the page is told its words were refined. */
const REFINE_DELAY_MS = 300;

/**
 * Korean words from Kiwi running in a worker (kiwi.worker.ts). The page asks
 * for words synchronously, so this keeps the words of every text Kiwi has
 * split: the shown book is split whole before the analyser is put in use
 * (prepare). A text not split yet, such as a sentence saved from another
 * book, gets each run of letters with the dictionary form Kiwi gave the same
 * printed word elsewhere, or none; it goes to Kiwi, and once Kiwi answers,
 * `refined` is called so the page splits again.
 */
export class PreparedKiwi implements Analyser {
  private readonly texts = new Map<string, Token[]>();
  private readonly words = new Map<string, Token>();
  private readonly waiting = new Set<string>();
  private flushing = false;
  private refineTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly backend: KiwiBackend,
    private readonly refined: () => void,
  ) {}

  tokenize(text: string): Token[] {
    const known = this.texts.get(text);
    if (known) return known;
    // Nothing for Kiwi in a text with no letter: spaces between paragraphs, numbers.
    if (/\p{L}/u.test(text)) this.ask(text);
    return this.fromWords(text);
  }

  /** Have Kiwi split these texts, reporting the fraction done; texts already split are skipped. */
  async prepare(texts: readonly string[], onProgress?: (fraction: number) => void): Promise<void> {
    const todo = [...new Set(texts)].filter((text) => !this.texts.has(text) && /\p{L}/u.test(text));
    for (let i = 0; i < todo.length; i += BATCH) {
      const batch = todo.slice(i, i + BATCH);
      const results = await this.backend.analyse(batch);
      batch.forEach((text, j) => this.store(text, results[j] ?? []));
      onProgress?.(Math.min(1, (i + batch.length) / todo.length));
    }
    onProgress?.(1);
  }

  private store(text: string, morphemes: readonly KiwiMorpheme[]): void {
    const tokens = kiwiTokens(text, morphemes);
    if (this.texts.size >= MAX_TEXTS) this.texts.delete(this.texts.keys().next().value!);
    this.texts.set(text, tokens);
    for (const token of tokens) if (token.isWord && !this.words.has(token.text)) this.words.set(token.text, token);
  }

  /** The text split at runs of letters, each with what Kiwi gave the same printed word before (see the class comment). */
  private fromWords(text: string): Token[] {
    const tokens: Token[] = [];
    let position = 0;
    for (const match of text.matchAll(RUN)) {
      if (match.index > position) tokens.push({ text: text.slice(position, match.index), isWord: false });
      const run = match[0];
      tokens.push(this.words.get(run) ?? { text: run, isWord: /\p{L}/u.test(run) });
      position = match.index + run.length;
    }
    if (position < text.length) tokens.push({ text: text.slice(position), isWord: false });
    return tokens;
  }

  private ask(text: string): void {
    this.waiting.add(text);
    if (this.flushing) return;
    this.flushing = true;
    setTimeout(() => void this.flush(), 0);
  }

  private async flush(): Promise<void> {
    const batch = [...this.waiting];
    this.waiting.clear();
    try {
      await this.prepare(batch);
    } catch (error) {
      console.error('[hilight] Kiwi could not split a text:', error);
    }
    this.flushing = false;
    if (this.waiting.size > 0) {
      this.flushing = true;
      setTimeout(() => void this.flush(), 0);
      return;
    }
    if (this.refineTimer !== null) clearTimeout(this.refineTimer);
    this.refineTimer = setTimeout(() => {
      this.refineTimer = null;
      this.refined();
    }, REFINE_DELAY_MS);
  }

  /** Stop telling the page about refined words (the analyser is no longer in use). */
  stop(): void {
    if (this.refineTimer !== null) clearTimeout(this.refineTimer);
    this.refineTimer = null;
  }
}

/**
 * Download every file, reporting the fraction of all their bytes; 1 is
 * reported once, when the last file is in memory.
 */
async function downloadAll(files: KiwiFile[], onProgress: (fraction: number) => void): Promise<Uint8Array[]> {
  const total = files.reduce((sum, file) => sum + file.bytes, 0);
  const got = new Map<string, number>();
  let reported = 0;
  const report = () => {
    const done = [...got.values()].reduce((sum, bytes) => sum + bytes, 0);
    const fraction = Math.min(done / total, 0.999);
    // Each percent once: a report per chunk of each of nine files kept the page busy re-drawing.
    if (fraction - reported < 0.01) return;
    reported = fraction;
    onProgress(fraction);
  };
  const bytes = await Promise.all(
    files.map((file) =>
      download(file.url, (fraction) => {
        got.set(file.url, fraction * file.bytes);
        report();
      }),
    ),
  );
  onProgress(1);
  return bytes;
}

/** The bytes as an ArrayBuffer of their own, which can be handed to the worker without a copy. */
function ownBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength ? (bytes.buffer as ArrayBuffer) : (bytes.slice().buffer as ArrayBuffer);
}

/** Share of the progress bar each step takes: downloading, starting Kiwi, then splitting the shown book. */
const DOWNLOAD_SHARE = KIWI_DOWNLOAD_SHARE;
const START_SHARE = 0.1;

/** Start the worker, hand it the files, and resolve once Kiwi is built there. */
function startWorker(wasm: Uint8Array, model: KiwiFile[], modelBytes: Uint8Array[]): Promise<{ worker: Worker; backend: KiwiBackend }> {
  const worker = new Worker(new URL('./kiwi.worker.ts', import.meta.url), { type: 'module' });
  const waiting = new Map<number, { resolve(results: KiwiMorpheme[][]): void; reject(error: Error): void }>();
  let nextId = 0;
  const backend: KiwiBackend = {
    analyse: (texts) =>
      new Promise((resolve, reject) => {
        const id = nextId++;
        waiting.set(id, { resolve, reject });
        worker.postMessage({ type: 'analyse', id, texts } satisfies KiwiWorkerRequest);
      }),
  };
  return new Promise((resolve, reject) => {
    const fail = (error: Error) => {
      reject(error);
      for (const { reject: rejectOne } of waiting.values()) rejectOne(error);
      waiting.clear();
    };
    worker.onerror = (event) => fail(new Error(event.message || 'Kiwi stopped'));
    worker.onmessage = ({ data }: MessageEvent<KiwiWorkerReply>) => {
      if (data.type === 'built') resolve({ worker, backend });
      else if (data.type === 'failed') fail(new Error(data.message));
      else {
        waiting.get(data.id)?.resolve(data.results);
        waiting.delete(data.id);
      }
    };
    const files = Object.fromEntries(model.map((file, i) => [file.name, ownBuffer(modelBytes[i]!)]));
    const wasmBuffer = ownBuffer(wasm);
    worker.postMessage({ type: 'build', wasm: wasmBuffer, files } satisfies KiwiWorkerRequest, [wasmBuffer, ...Object.values(files)]);
  });
}

/**
 * Download Kiwi and its model, build it in a worker, split the shown book
 * there, and return the analyser; progress covers all three steps.
 */
export async function loadKiwi(onProgress: (fraction: number) => void): Promise<LoadedAnalyser> {
  const model = kiwiModelFiles();
  const [wasm, ...modelBytes] = await downloadAll([KIWI_WASM, ...model], (fraction) => onProgress(fraction * DOWNLOAD_SHARE));
  const { worker, backend } = await startWorker(wasm!, model, modelBytes);
  onProgress(DOWNLOAD_SHARE + START_SHARE);
  const analyser = new PreparedKiwi(backend, () => analyserRefined.notify('ko'));
  try {
    const texts = await analyserBookText.blocks().catch(() => []);
    await analyser.prepare(texts, (fraction) => onProgress(DOWNLOAD_SHARE + START_SHARE + fraction * (1 - DOWNLOAD_SHARE - START_SHARE)));
  } catch (error) {
    worker.terminate();
    throw error;
  }
  return {
    analyser,
    prepare: (texts) => analyser.prepare(texts),
    // Ending the worker gives its memory back, unlike WebAssembly in the page.
    release: () => {
      analyser.stop();
      worker.terminate();
    },
  };
}
