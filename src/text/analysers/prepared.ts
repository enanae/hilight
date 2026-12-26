/**
 * What the analysers that run in a worker of their own share (Kiwi for
 * Korean, Sudachi for Japanese): the page asks for words synchronously, so
 * the words of every text the worker has split are kept, the shown book is
 * split whole before the analyser is put in use (prepare), and a text not
 * split yet is asked for and answered from words seen before meanwhile.
 *
 * The worker's side of the conversation: it gets one build message of its
 * own kind, then { type: 'analyse', id, texts }; it answers { type: 'built' }
 * or { type: 'failed', message }, and { type: 'analysed', id, results } with
 * the pieces of each text in order.
 *
 * The worker ends when it has not been asked anything for a while
 * (SleepingWorker), because its memory is large (Kiwi's is about 650 MB, a
 * page of 1 GB in all, and an iPhone closes such a page: the screen goes
 * white and the page starts over, Ane, 14 Dec 2026). While it is ended, the
 * page answers what it can from what the worker split before: a sentence of a
 * split paragraph, a word seen before, a dictionary form of the book's words
 * (split ahead, prepareDictionaryForms). Only a text with a word never seen
 * starts the worker again.
 *
 * What the worker split for a book is kept on the device (kept-splits.ts), so
 * that the book opens again without the worker: its kept pieces are made into
 * words as the page asks for them, the rest a little at a time in the
 * background, and the worker starts only for a text never split before
 * (Ane, 15 Dec 2026: the language pack loaded at every launch of the app).
 */
import { isAside } from './aside';
import { endTurn, packProgressed, packsHeld, someoneWaits, takeTurn, type BigWorker, type BigWorkerKind } from '../../big-workers';
import type { Analyser, Token } from '../tokenizer';
import { textHash } from '../text-hash';
import { analyserBookText, type LoadedAnalyser } from './index';
import { everySlice } from './every-slice';
import { isWhole, type KeptBook, type KeptPart, type KeptSplits, type ReadPart } from './kept-splits';
import { tokensBetween } from './tokens-between';
import { heavyWorkWaits, untilHeavyWorkMayGoOn } from '../../out-of-sight';
import { whileItMoves } from '../../while-it-moves';

/** A request to the worker to split texts. */
export interface AnalyseRequest {
  type: 'analyse';
  id: number;
  texts: string[];
}

/** What the worker answers. */
export type WorkerReply<Piece> = { type: 'built' } | { type: 'failed'; message: string } | { type: 'analysed'; id: number; results: Piece[][] };

/** The pieces of several texts at once, worked out in the worker. */
export interface PiecesBackend<Piece> {
  analyse(texts: string[]): Promise<Piece[][]>;
  /** False while the worker is ended to give its memory back (see SleepingWorker); a backend without it is always running. */
  readonly running?: boolean;
  /**
   * True while the worker may not start (the visit after HiLight closed unexpectedly, crash-guard.ts): the page then
   * gets what was kept on the device and its guesses, and nothing is asked of the worker.
   */
  readonly heldBack?: boolean;
}

/** A place in a text where the page may find a word before the worker has split the text: its start and its text. */
export interface Segment {
  index: number;
  segment: string;
}

/** How a worker-backed analyser turns pieces into words, and splits a text it has not had back yet. */
export interface PreparedOptions<Piece> {
  /** The analyser's name, for the console. */
  name: string;
  /** The analyser with its version and the form of its pieces ("kiwi-0.21.0-1"), as its splits are kept under (kept-splits.ts). */
  version: string;
  tokens(text: string, pieces: readonly Piece[]): Token[];
  /** The text's likely words, each looked up among the words seen before. */
  segments(text: string): Iterable<Segment>;
  /**
   * What only texts prepared together (a book) show, before any of them becomes words (Korean names,
   * korean-names.ts): `observe` is given each batch's pieces as the worker answers, `settle` is called once all are
   * in, and returns what it learnt that a text split before may hold, so that those texts are split again.
   */
  /** Keep each text's pieces as well as its words, so that the words can be made again (PreparedAnalyser.remake). */
  remakeable?: boolean;
  /**
   * A text's pieces as the page keeps them, given each time pieces come from the worker or from the device: where a
   * piece holds much that is the same each time its word is met (a Chinese word's dictionary entry), one object for all.
   */
  share?(pieces: readonly Piece[]): Piece[];
  book?: {
    observe(texts: readonly string[], pieces: readonly (readonly Piece[])[]): void;
    settle(): readonly string[];
    /** What was learnt so far, to keep with the book's splits, and to take back when they are read again. */
    kept(): unknown;
    restore(kept: unknown): void;
  };
}

/** How many texts go to the worker in one message, so that progress can be told while a book is prepared. */
export const BATCH = 40;
/**
 * A long split is kept on the device in parts of this many texts as it goes, so that a page closed in the middle (an
 * iPhone out of memory while a long Korean book was first split) carries on from there when the book is opened again,
 * instead of starting over and running out of memory the same way again (red team, 22 Dec 2026).
 */
export const PART_TEXTS = 1_000;
/**
 * How long the worker may take over one step, in seconds: a batch of texts, or a part of its start. Well past the
 * longest seen (15 s, the start of the Korean pack in the iPhone simulator); a worker silent for longer has stopped, and
 * is ended so that a new one can start and the other big workers get their turn.
 */
const ANSWER_SECONDS = 45;
/** At most this many texts' tokens are kept besides the shown book's blocks; the oldest go first. */
const MAX_TEXTS = 60_000;
/** How long after the last answer from the worker the page is told its words were refined. */
const REFINE_DELAY_MS = 300;

/**
 * Words from an analyser running in a worker. A text not split yet gets
 * each of its likely words (options.segments) with the dictionary form the
 * analyser gave the same printed word elsewhere, or none; it goes to the
 * worker, and once the worker answers, `refined` is called so the page splits
 * again.
 */
export class PreparedAnalyser<Piece> implements Analyser {
  private readonly texts = new Map<string, Token[]>();
  /** The parts kept of a book whose first split was cut short, read for its names once the split goes on (restore). */
  private interrupted: readonly ReadPart<Piece>[] = [];
  /**
   * The shown book's blocks, whose words are kept whatever else is split (holdBook), and the other texts, oldest first,
   * which go when there are more than MAX_TEXTS. Ane, 20 Dec 2026: with 100,000 saved words in Korean, splitting them
   * pushed the book's own blocks out; asked for again, each changed block started a new read of the whole book.
   */
  private bookTexts = new Set<string>();
  private readonly others = new Set<string>();
  /** The texts whose pieces are here or on the device (restore), not made into words yet, and how to get their pieces. */
  private readonly unread = new Map<string, () => Piece[]>();
  private reading: Promise<void> | null = null;
  /** Texts given the words made so far while the kept pieces were being read (guessWhileReading), with what they got. */
  private readonly guessedWhileReading = new Map<string, Token[]>();
  /** The texts split as dictionary forms (prepareDictionaryForms) rather than as the book's own. */
  private readonly formTexts = new Set<string>();
  /** Where what the worker splits is kept for the book shown. */
  private keptBook: KeptBook<Piece> | null = null;
  private readonly words = new Map<string, Token>();
  /** Each text's pieces, when the words may be made again (options.remakeable). */
  private readonly pieces = new Map<string, readonly Piece[]>();
  private readonly waiting = new Set<string>();
  /**
   * The texts at the worker now, each with the work that brings its split, so that no text is sent twice: the read of
   * a second book in one visit asked for each paragraph the book's own split was already bringing (23 Dec 2026).
   */
  private readonly atWorker = new Map<string, Promise<void>>();
  /** What the page was given for each text that is not split yet, until it is (checkGuesses). */
  private readonly guessed = new Map<string, Token[]>();
  /** Texts the worker split otherwise than the page was given, not yet told. */
  private readonly changed = new Set<string>();
  private flushing = false;
  private refineTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly backend: PiecesBackend<Piece>,
    private readonly refined: (texts: readonly string[]) => void,
    private readonly options: PreparedOptions<Piece>,
  ) {}

  tokenize(text: string): Token[] {
    const known = this.split(text) ?? this.fromCollapsed(text);
    if (known) return known;
    if (isAside()) return this.fromWords(text);
    // A part of a split text, and every word seen before, are found only among words already made: first those of
    // the kept texts that hold it (a sentence of a paragraph), then, only if that was not enough, all of them.
    this.readKeptHolding(text);
    const asleep = this.backend.running === false;
    const part = asleep ? this.fromSplitText(text) : undefined;
    if (part) return part;
    // Every word seen before is known only once all the kept pieces are made into words: done a little at a time, so
    // that the page stays free. All at once, it froze a reopened Chinese book for a second on a slower phone (red team,
    // 22 Dec 2026). Meanwhile the page gets the words made so far, and the text is split again once all are made.
    if (this.unread.size > 0) return this.guessWhileReading(text);
    // Nothing for the analyser in a text with no letter: spaces between paragraphs, numbers.
    const guess = this.fromWords(text);
    // A worker that was ended is started again only for a word it never split (a start takes seconds and its memory).
    if (!/\p{L}/u.test(text)) return guess;
    this.guessed.set(text, guess);
    if (!(asleep && this.allSeen(guess)) && !this.backend.heldBack && !this.comesFromWorker(text)) this.ask(text);
    return guess;
  }

  key(): string {
    const learnt = this.options.book?.kept();
    return learnt === undefined ? this.options.version : `${this.options.version} ${textHash(JSON.stringify(learnt))}`;
  }

  isSettled(text: string): boolean {
    return this.isSplit(text) || this.isSplit(collapseSpace(text)) || !/\p{L}/u.test(text);
  }

  /**
   * Have the worker split the dictionary forms of the words it has split, which the page looks up as texts of their
   * own (the word panel, a word's page), so that reading on needs no worker once the book is split.
   */
  async prepareDictionaryForms(signal?: AbortSignal): Promise<void> {
    await this.readKeptInSlices();
    const forms = new Set<string>();
    // Not the forms of dictionary forms: kept with the book, they started the worker at every launch.
    for (const [text, tokens] of this.texts) {
      if (this.formTexts.has(text)) continue;
      for (const token of tokens) if (token.isWord && token.lemma && !this.isSplit(token.lemma)) forms.add(token.lemma);
    }
    await this.prepare([...forms], undefined, 'all', signal);
  }

  /**
   * Keep a part of the book's split on the device. Only a part written there counts as getting further (packProgressed,
   * crash-guard.ts): one lost with the page would be split again, so a visit after it is no further on.
   */
  private keep(part: KeptPart<Piece>, book: KeptBook<Piece> | null): void {
    void book?.add(part).then((kept) => {
      if (kept && part.texts.length > 0) packProgressed();
    });
  }

  /** Take back pieces kept on the device for a book (kept-splits.ts), and what was learnt from it; made into words when asked for. */
  restore(parts: readonly ReadPart<Piece>[]): void {
    // A first split that was cut short kept only parts of the book. What the book's texts showed of its names counts
    // with the texts split next, so that the names found are the same as if the book had been split in one go.
    this.interrupted = parts.length > 0 && parts.every((part) => part.partial) ? parts : [];
    for (const part of parts) {
      if (part.book !== undefined) this.options.book?.restore(part.book);
      if (part.forms) part.texts.forEach((text) => this.formTexts.add(text));
      part.texts.forEach((text, i) => {
        if (!this.texts.has(text)) this.unread.set(text, () => this.shared(part.piecesOf(i)));
      });
    }
    void this.checkGuesses();
  }

  /** Keep the words of these blocks of the book shown, however many other texts are split; those of the book before may go. */
  holdBook(texts: readonly string[]): void {
    for (const text of this.bookTexts) {
      this.guessed.delete(text);
      if (this.texts.has(text)) this.others.add(text);
    }
    this.bookTexts = new Set(texts);
    for (const text of this.bookTexts) this.others.delete(text);
  }

  /** Keep what the worker splits from now on with this book. */
  keepIn(book: KeptBook<Piece> | null): void {
    this.keptBook = book;
  }

  /** The texts, of these, that the worker has not split: those with a letter, neither made into words nor kept. */
  unsplit(texts: readonly string[]): string[] {
    return [...new Set(texts)].filter((text) => !this.isSplit(text) && /\p{L}/u.test(text));
  }

  private isSplit(text: string): boolean {
    return this.texts.has(text) || this.unread.has(text);
  }

  /** The words of a text split before: made already, or made now from its kept pieces. */
  private split(text: string): Token[] | undefined {
    const made = this.texts.get(text);
    if (made) return made;
    const piecesOf = this.unread.get(text);
    if (!piecesOf) return undefined;
    this.unread.delete(text);
    this.store(text, piecesOf());
    return this.texts.get(text);
  }

  /** Make the kept pieces of the texts that hold this one into words now. */
  private readKeptHolding(text: string): void {
    if (this.unread.size === 0) return;
    const collapsed = collapseSpace(text);
    if (collapsed.length < 2) return;
    for (const whole of [...this.unread.keys()]) if (whole.includes(collapsed)) this.split(whole);
  }

  /**
   * The words made so far, for a text that needs every word seen before: once the kept pieces are all made into words,
   * the text is asked for again (the worker starts only for a word never seen) and the page is told where the words
   * differ.
   */
  private guessWhileReading(text: string): Token[] {
    const guess = this.fromWords(text);
    if (!/\p{L}/u.test(text) || this.guessedWhileReading.has(text)) return guess;
    this.guessedWhileReading.set(text, guess);
    if (this.guessedWhileReading.size === 1) void this.readKeptInSlices().then(() => this.askAgainAfterReading());
    return guess;
  }

  /** The texts guessed while the kept pieces were read: asked for again a little at a time, and the page told where they differ. */
  private async askAgainAfterReading(): Promise<void> {
    const guessed = [...this.guessedWhileReading];
    this.guessedWhileReading.clear();
    const pause = everySlice();
    for (const [text, guess] of guessed) {
      if (!sameTokens(this.tokenize(text), guess)) this.changed.add(text);
      await pause();
    }
    this.tellOfChanges();
  }

  /** Make the kept pieces into words a little at a time, so that the page stays free to answer. */
  readKeptInSlices(): Promise<void> {
    return (this.reading ??= this.readKept());
  }

  private async readKept(): Promise<void> {
    // So that `reading` holds this before it ends, also with nothing to read. Until 23 Dec 2026 such a read stayed there
    // as done for good: pieces that came later were never read, and a text waiting for them asked again without end,
    // in a tab that grew past 3 GB.
    await Promise.resolve();
    try {
      const pause = everySlice();
      while (this.unread.size > 0) {
        this.split(this.unread.keys().next().value!);
        await pause();
      }
    } finally {
      this.reading = null;
    }
  }

  /**
   * Have the worker split these texts, reporting the fraction done; texts already split are skipped, and those at the
   * worker already are waited for. `forms`: they are dictionary forms, some or all of the book's (KeptPart.forms).
   * `signal`: the book was closed; what is split by then is kept, and the rest is split when it is next opened.
   */
  async prepare(texts: readonly string[], onProgress?: (fraction: number) => void, forms: KeptPart<Piece>['forms'] | false = false, signal?: AbortSignal): Promise<void> {
    // Nothing is asked of a worker held back: what was kept stays, and the rest waits for the pack to be turned back on.
    if (this.backend.heldBack) return;
    const unsplit = this.unsplit(texts);
    const underWay = new Set(unsplit.flatMap((text) => this.atWorker.get(text) ?? []));
    const todo = unsplit.filter((text) => !this.atWorker.has(text));
    const work = this.splitAtWorker(todo, onProgress, forms, signal).finally(() => todo.forEach((text) => this.atWorker.delete(text)));
    for (const text of todo) this.atWorker.set(text, work);
    await Promise.all([work, ...underWay]);
    // The work under way may have been for a book closed meanwhile, and ended without the texts it had not come to.
    if (underWay.size > 0 && !signal?.aborted && this.unsplit(texts).length > 0) return this.prepare(texts, onProgress, forms, signal);
    void this.checkGuesses();
  }

  private async splitAtWorker(
    todo: readonly string[],
    onProgress: ((fraction: number) => void) | undefined,
    forms: KeptPart<Piece>['forms'] | false,
    signal: AbortSignal | undefined,
  ): Promise<void> {
    if (todo.length > 0 && !forms) {
      for (const part of this.interrupted) this.options.book?.observe(part.texts, part.texts.map((_, i) => part.piecesOf(i)));
      this.interrupted = [];
    }
    // Kept with the book shown when the split began, whichever is shown by its end.
    const book = this.keptBook;
    const pieces: Piece[][] = [];
    let kept = 0;
    const keepPart = () => {
      this.keep({ texts: todo.slice(kept, pieces.length), pieces: pieces.slice(kept), partial: true, ...(forms && { forms: true as const }) }, book);
      kept = pieces.length;
    };
    for (let i = 0; i < todo.length; i += BATCH) {
      if (signal?.aborted) {
        keepPart();
        // What this part showed of the book's names is not counted with the next book's.
        this.forgetTextsWith(this.options.book?.settle() ?? []);
        this.takeIn(todo.slice(0, pieces.length), pieces);
        return;
      }
      const batch = todo.slice(i, i + BATCH);
      const results = await this.backend.analyse(batch);
      batch.forEach((_, j) => pieces.push(this.shared(results[j] ?? [])));
      this.options.book?.observe(batch, pieces.slice(i));
      onProgress?.(Math.min(1, (i + batch.length) / todo.length));
      if (pieces.length - kept >= PART_TEXTS && i + BATCH < todo.length) keepPart();
    }
    this.forgetTextsWith(this.options.book?.settle() ?? []);
    this.takeIn(todo, pieces);
    if (forms) todo.forEach((text) => this.formTexts.add(text));
    onProgress?.(1);
    // The rest, with what the whole book showed of its names: the book is whole on the device once this is kept.
    this.keep({ texts: todo.slice(kept), pieces: pieces.slice(kept), book: this.options.book?.kept(), ...(forms && { forms }) }, book);
  }

  /**
   * Take in what the worker answered. A few texts become words at once. A book's do as each is asked for, and the rest
   * a little at a time, as pieces kept on the device do: all at once, a Chinese book of a million characters held the
   * page still for 3 seconds on a fast computer, four times that on a phone (23 Dec 2026).
   */
  private takeIn(texts: readonly string[], pieces: readonly Piece[][]): void {
    if (texts.length <= BATCH) {
      texts.forEach((text, i) => this.store(text, pieces[i]!));
      return;
    }
    texts.forEach((text, i) => this.unread.set(text, () => pieces[i]!));
    void this.readKeptInSlices();
  }

  /** Whether the worker is splitting this text now, or the paragraph it is the page's own spacing of. */
  private comesFromWorker(text: string): boolean {
    return this.atWorker.has(text) || this.atWorker.has(collapseSpace(text));
  }

  /**
   * Tell the page which of the texts it was given a guess for turned out otherwise, now that they are split. The page
   * splits again only those: a word looked up in the panel, the same as before, split the whole chapter again at each
   * Next word (Ane, 14 Dec 2026).
   */
  private async checkGuesses(): Promise<void> {
    const pause = everySlice();
    for (const [text, guess] of [...this.guessed]) {
      const answer = this.split(text) ?? this.fromCollapsed(text);
      if (!answer) continue;
      this.guessed.delete(text);
      if (!sameTokens(answer, guess)) this.changed.add(text);
      await pause();
    }
    this.tellOfChanges();
  }

  /**
   * The words of a text that was split with its white space collapsed: the
   * book's blocks are (blockTexts), the page's runs of text are not (a line
   * break inside a paragraph, an indent).
   */
  private fromCollapsed(text: string): Token[] | undefined {
    const collapsed = collapseSpace(text);
    if (collapsed === text) return undefined;
    const tokens = this.split(collapsed);
    return tokens && spreadOver(text, collapsed, tokens);
  }

  /**
   * The words of a part of a text the worker split (a sentence of a paragraph), when it begins and ends between
   * words; its own white space may be collapsed, as fromCollapsed allows.
   */
  private fromSplitText(text: string): Token[] | undefined {
    const collapsed = collapseSpace(text);
    if (collapsed.length < 2) return undefined;
    for (const [whole, tokens] of this.texts) {
      for (let at = whole.indexOf(collapsed); at >= 0; at = whole.indexOf(collapsed, at + 1)) {
        const part = tokensBetween(tokens, at, at + collapsed.length);
        if (part) return collapsed === text ? part : spreadOver(text, collapsed, part);
      }
    }
    return undefined;
  }

  /** Whether every word of the text was split by the worker before, as the same printed word. */
  private allSeen(tokens: readonly Token[]): boolean {
    return tokens.every((token) => !token.isWord || this.words.get(token.text) === token);
  }

  /**
   * Forget the texts that hold any of these words, and tell the page, so they are split again; the words of other
   * texts are kept.
   */
  private forgetTextsWith(words: readonly string[]): void {
    if (words.length === 0) return;
    const forgotten = [...this.texts.keys()].filter((text) => words.some((word) => text.includes(word)));
    for (const text of forgotten) this.forget(text);
    for (const [printed, token] of [...this.words]) if (words.some((word) => printed.includes(word) || token.lemma?.includes(word))) this.words.delete(printed);
    if (forgotten.length > 0) this.refined(forgotten);
  }

  /** Make every text's words again from its pieces, as each is next asked for (options.remakeable). */
  remake(): void {
    for (const [text, pieces] of this.pieces) if (!this.unread.has(text)) this.unread.set(text, () => [...pieces]);
    this.texts.clear();
    this.others.clear();
    this.words.clear();
  }

  private shared(pieces: Piece[]): Piece[] {
    return this.options.share?.(pieces) ?? pieces;
  }

  private forget(text: string): void {
    this.texts.delete(text);
    this.others.delete(text);
    this.pieces.delete(text);
  }

  private store(text: string, pieces: readonly Piece[]): void {
    const tokens = this.options.tokens(text, pieces);
    if (!this.texts.has(text) && !this.bookTexts.has(text)) {
      while (this.others.size >= MAX_TEXTS) this.forget(this.others.values().next().value!);
      this.others.add(text);
    }
    if (this.options.remakeable) this.pieces.set(text, pieces);
    this.texts.set(text, tokens);
    for (const token of tokens) if (token.isWord && !this.words.has(token.text)) this.words.set(token.text, token);
  }

  /** The text split into its likely words, each with what the analyser gave the same printed word before (see the class comment). */
  private fromWords(text: string): Token[] {
    const tokens: Token[] = [];
    let position = 0;
    for (const { index, segment } of this.options.segments(text)) {
      if (index < position || !/[\p{L}\p{N}]/u.test(segment)) continue;
      if (index > position) tokens.push({ text: text.slice(position, index), isWord: false });
      tokens.push(this.words.get(segment) ?? { text: segment, isWord: /\p{L}/u.test(segment) });
      position = index + segment.length;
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
    // Not the texts a book's split is bringing by now: a word tapped meanwhile would wait for the whole book.
    const batch = [...this.waiting].filter((text) => !this.comesFromWorker(text));
    this.waiting.clear();
    try {
      await this.prepare(batch);
    } catch (error) {
      console.error(`[hilight] ${this.options.name} could not split a text:`, error);
      for (const text of batch) this.guessed.delete(text);
    }
    this.flushing = this.waiting.size > 0;
    if (this.flushing) setTimeout(() => void this.flush(), 0);
  }

  /** Tell the page of the texts whose words changed, once no more have come for a moment. */
  private tellOfChanges(): void {
    if (this.changed.size === 0) return;
    if (this.refineTimer !== null) clearTimeout(this.refineTimer);
    this.refineTimer = setTimeout(() => {
      this.refineTimer = null;
      const texts = [...this.changed];
      this.changed.clear();
      this.refined(texts);
    }, REFINE_DELAY_MS);
  }

  /** Stop telling the page about refined words (the analyser is no longer in use). */
  stop(): void {
    if (this.refineTimer !== null) clearTimeout(this.refineTimer);
    this.refineTimer = null;
  }
}

/** Whether the page was given these very words: the same pieces with the same dictionary forms and readings. */
function sameTokens(answer: readonly Token[], guess: readonly Token[] | undefined): boolean {
  if (!guess || guess.length !== answer.length) return false;
  return answer.every((token, i) => JSON.stringify(token) === JSON.stringify(guess[i]));
}

/** The text with each run of white space as one space, trimmed, as blockTexts gives a book's blocks. */
const collapseSpace = (text: string) => text.replace(/\s+/g, ' ').trim();

/**
 * The tokens of `collapsed` (collapseSpace of `original`) made to cover
 * `original` instead: a word has no white space, so it stays as it is; a gap
 * takes the white space the collapsing took out, and so do the start and the
 * end.
 */
function spreadOver(original: string, collapsed: string, tokens: readonly Token[]): Token[] {
  // Where each character of `collapsed` starts in `original`, and after them where the last one ends.
  const starts: number[] = [];
  let at = original.search(/\S/);
  if (at < 0) at = original.length;
  for (const character of collapsed) {
    for (let unit = 0; unit < character.length; unit++) starts.push(at + unit);
    if (character === ' ') while (at < original.length && /\s/.test(original[at]!)) at++;
    else at += character.length;
  }
  starts.push(at);
  const out: Token[] = [];
  const gap = (text: string) => text && out.push({ text, isWord: false });
  gap(original.slice(0, starts[0]));
  let position = 0;
  for (const token of tokens) {
    const text = original.slice(starts[position], starts[position + token.text.length]);
    out.push(text === token.text ? token : { ...token, text });
    position += token.text.length;
  }
  gap(original.slice(starts[collapsed.length]));
  return out;
}

/**
 * Hand the worker its build message (its buffers transferred, not copied),
 * and resolve once it says it is built, with the backend that asks it to
 * split texts. A worker that fails or stops rejects this and every request
 * still waiting; one that fails to build is ended.
 */
export function startAnalyserWorker<Piece>(worker: Worker, build: { message: unknown; transfer: Transferable[] }, name: string): Promise<PiecesBackend<Piece>> {
  const waiting = new Map<number, { resolve(results: Piece[][]): void; reject(error: Error): void }>();
  let nextId = 0;
  const backend: PiecesBackend<Piece> = {
    analyse: (texts) =>
      new Promise((resolve, reject) => {
        const id = nextId++;
        waiting.set(id, { resolve, reject });
        worker.postMessage({ type: 'analyse', id, texts } satisfies AnalyseRequest);
      }),
  };
  return new Promise((resolve, reject) => {
    let built = false;
    const fail = (error: Error) => {
      if (!built) worker.terminate();
      reject(error);
      for (const { reject: rejectOne } of waiting.values()) rejectOne(error);
      waiting.clear();
    };
    worker.onerror = (event) => fail(new Error(event.message || `${name} stopped`));
    worker.onmessage = ({ data }: MessageEvent<WorkerReply<Piece>>) => {
      if (data.type === 'built') {
        built = true;
        resolve(backend);
      }
      else if (data.type === 'failed') fail(new Error(data.message));
      else {
        waiting.get(data.id)?.resolve(data.results);
        waiting.delete(data.id);
      }
    };
    worker.postMessage(build.message, build.transfer);
  });
}

/** The bytes as an ArrayBuffer of their own, which can be handed to a worker without a copy. */
export function ownBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength ? (bytes.buffer as ArrayBuffer) : (bytes.slice().buffer as ArrayBuffer);
}

/** How long a worker may go unasked before it is ended, which gives its memory back (see SleepingWorker). */
export const SLEEP_AFTER_MS = 20_000;

/** What a request to a worker comes to when the worker was ended with the page out of sight. */
const PUT_AWAY = Symbol('put away');

/** A worker that splits texts, as startAnalyserWorker gives it. */
export interface StartedWorker<Piece> {
  worker: Worker;
  backend: PiecesBackend<Piece>;
}

/**
 * An analyser's worker that is ended once it has not been asked anything for
 * `sleepAfterMs`, and started again (`start`, from the stored files) at the
 * next request. WebAssembly memory cannot shrink: ending the worker is the one
 * way to give it back. The page holding Kiwi's 650 MB the whole time it was
 * open was closed by the iPhone mid-read (Ane, 14 Dec 2026). Without `first`,
 * it starts asleep: a book whose splits were kept opens without it.
 *
 * Out of sight, it is ended as soon as it is idle. On a phone or tablet it is ended then even in the middle of a book: the
 * texts it was at are asked for again once the reader sees the page, and the split goes on from there.
 */
export class SleepingWorker<Piece> implements PiecesBackend<Piece>, BigWorker {
  /** The language pack it runs, for crash-guard.ts (set by the pack's loader). */
  what?: BigWorkerKind;
  private current: Promise<StartedWorker<Piece>> | null;
  private asking = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private stopped = false;
  /** Whether the worker has started: until then its files may still be downloading, which goes on out of sight. */
  private started: boolean;
  /** How many times the worker was ended at work because the page went out of sight: another tab may have gone on since. */
  timesPutAway = 0;
  /** Tells each request the worker is at that it was put away, and is to be made again (putAway). */
  private readonly atWork = new Set<() => void>();
  /** Counts ends, so that a start that waited for the turn while the worker was ended gives the turn back. */
  private ends = 0;

  constructor(
    private readonly start: (onProgress?: (fraction: number) => void) => Promise<StartedWorker<Piece>>,
    first: StartedWorker<Piece> | null = null,
    private readonly sleepAfterMs: number = SLEEP_AFTER_MS,
  ) {
    this.current = first ? Promise.resolve(first) : null;
    this.started = first !== null;
    this.sleepLater();
  }

  /** Start the worker now if it is not running, telling how far the start has got; rejects when it fails to start. */
  async wake(onProgress?: (fraction: number) => void): Promise<void> {
    await untilHeavyWorkMayGoOn();
    if (this.stopped) throw new Error('The analyser was released');
    this.cancelSleep();
    const started = (this.current ??= this.startMakingRoom(onProgress));
    try {
      await started;
    } catch (error) {
      if (this.current === started) this.end();
      throw error;
    } finally {
      this.afterAnswer();
    }
  }

  get running(): boolean {
    return this.current !== null;
  }

  /** A language pack's worker that is not running stays ended while packs are held back (holdBackPacks). */
  get heldBack(): boolean {
    return this.what?.kind === 'pack' && this.current === null && packsHeld();
  }

  async analyse(texts: string[]): Promise<Piece[][]> {
    for (;;) {
      await untilHeavyWorkMayGoOn();
      const answer = await this.ask(texts);
      if (answer !== PUT_AWAY) return answer;
    }
  }

  private async ask(texts: string[]): Promise<Piece[][] | typeof PUT_AWAY> {
    if (this.stopped) throw new Error('The analyser was released');
    this.asking++;
    let tellPutAway = () => {};
    const putAway = new Promise<typeof PUT_AWAY>((resolve) => (tellPutAway = () => resolve(PUT_AWAY)));
    this.atWork.add(tellPutAway);
    this.cancelSleep();
    try {
      const started = (this.current ??= this.startMakingRoom());
      try {
        const { backend } = await started;
        // Out of sight since it was asked to start: ended below, and asked again later.
        if (heavyWorkWaits()) return PUT_AWAY;
        return await Promise.race([putAway, whileItMoves(ANSWER_SECONDS, () => backend.analyse(texts))]);
      } catch (error) {
        // A worker that failed or stopped is started afresh at the next request.
        if (this.current === started) this.end();
        throw error;
      }
    } finally {
      this.atWork.delete(tellPutAway);
      this.asking--;
      this.afterAnswer();
    }
  }

  /** End the worker for good (the analyser is no longer in use). */
  stop(): void {
    this.stopped = true;
    this.cancelSleep();
    this.end();
  }

  sleepNow(): void {
    if (this.asking > 0) return;
    this.cancelSleep();
    this.end();
  }

  putAway(): void {
    if (!this.started) return;
    if (!heavyWorkWaits()) return this.sleepNow();
    this.cancelSleep();
    if (this.atWork.size > 0) this.timesPutAway++;
    for (const tellPutAway of this.atWork) tellPutAway();
    this.end();
  }

  /** Start the worker once it holds the turn among the big workers: a built-in voice has ended (big-workers.ts). */
  private async startMakingRoom(onProgress?: (fraction: number) => void): Promise<StartedWorker<Piece>> {
    const ends = this.ends;
    await takeTurn(this);
    if (ends !== this.ends) {
      endTurn(this);
      throw new Error('The analyser was put to sleep before it started');
    }
    const worker = await whileItMoves(ANSWER_SECONDS, (moved) =>
      this.start((fraction) => {
        moved();
        onProgress?.(fraction);
      }),
    );
    if (ends === this.ends) this.started = true;
    return worker;
  }

  /** Once an answer is given: end at once if another big worker waits for the turn, or heavy work waits, else after a while unasked. */
  private afterAnswer(): void {
    if (this.asking === 0 && (someoneWaits() || heavyWorkWaits()) && this.current !== null) {
      this.cancelSleep();
      this.end();
    } else this.sleepLater();
  }

  private sleepLater(): void {
    if (this.asking > 0 || this.stopped || this.current === null) return;
    this.cancelSleep();
    this.timer = setTimeout(() => {
      this.timer = null;
      if (this.asking === 0) this.end();
    }, this.sleepAfterMs);
  }

  private cancelSleep(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }

  private end(): void {
    this.ends++;
    const ending = this.current;
    this.current = null;
    this.started = false;
    void ending?.then(
      ({ worker }) => worker.terminate(),
      () => undefined,
    );
    endTurn(this);
  }
}

/** The shares of an analyser's load progress: up to `downloaded` the download, up to `started` starting the worker, then splitting the book. */
export interface LoadShares {
  downloaded: number;
  started: number;
}

/** What was learnt from a book (Korean names), without its texts. */
const learntOnly = <Piece>(parts: readonly ReadPart<Piece>[]): ReadPart<Piece>[] =>
  parts.flatMap((part) => (part.book === undefined ? [] : [{ texts: [], piecesOf: () => [], book: part.book }]));

/**
 * Ready the analyser for the shown book and return it: take back what was kept of the book's splits, and only when
 * some of the book was never split, start the worker (download and build, its progress up to `shares.started`) and
 * split the rest (up to 1). Then split the dictionary forms of its words in the background. The worker ends if that
 * fails, when the load is given up, and when the analyser is released.
 */
export async function readyForBook<Piece>(
  analyser: PreparedAnalyser<Piece>,
  worker: SleepingWorker<Piece>,
  kept: KeptSplits<Piece> | null,
  shares: LoadShares,
  onProgress: (fraction: number) => void,
  givenUp?: AbortSignal,
): Promise<LoadedAnalyser> {
  givenUp?.addEventListener('abort', () => worker.stop(), { once: true });
  /** What the book in use is called, once every split of it is kept (LoadedAnalyser.holdsWhole). */
  let whole: string | null = null;
  let book: KeptBook<Piece> | null = null;
  const use = (opened: KeptBook<Piece> | null): void => {
    book = opened;
    if (opened) analyser.restore(opened.parts);
    analyser.keepIn(opened);
  };
  /** Every split of `opened` is kept. The book in use may be another by now: its dictionary forms are split in the background. */
  const callWhole = (opened: KeptBook<Piece> | null, name: string | null): void => {
    if (book === opened) whole = name;
    if (name !== null) void opened?.keptWholeAs(name);
  };
  /** The books taken up by name in this visit, without their parts: gone back to, one is not read from the device again. */
  const takenUp = new Map<string, { texts: string[]; book: KeptBook<Piece> }>();
  /** Use the book kept whole under this name, without reading its text; false when there is none. */
  const openNamed = async (name: string | null): Promise<boolean> => {
    if (name !== null && whole === name) return true;
    if (name === null) return false;
    const before = takenUp.get(name);
    if (before && analyser.unsplit(before.texts).length === 0) {
      analyser.holdBook(before.texts);
      use(before.book);
    } else {
      const named = await kept?.openNamed(name).catch(() => null);
      if (!named) return false;
      const texts = named.parts.flatMap((part) => (part.forms ? [] : part.texts));
      analyser.holdBook(texts);
      use(named);
      takenUp.set(name, { texts, book: { ...named, parts: learntOnly(named.parts) } });
    }
    whole = name;
    return true;
  };
  /** Take back what was kept of the book; whether its dictionary forms are among it and nothing of it is left to split. */
  const openBook = async (texts: readonly string[], naming: () => string | null): Promise<boolean> => {
    whole = null;
    analyser.holdBook(texts);
    use(kept ? await kept.open(texts) : null);
    const complete = book !== null && isWhole(book.parts) && analyser.unsplit(texts).length === 0;
    if (complete) callWhole(book, naming());
    return complete;
  };
  const dictionaryForms = async (naming: () => string | null, signal?: AbortSignal): Promise<void> => {
    const opened = book;
    try {
      await analyser.prepareDictionaryForms(signal);
      if (!signal?.aborted) callWhole(opened, naming());
    } catch (error) {
      console.error('[hilight] could not split dictionary forms:', error);
    }
  };
  const naming = analyserBookText.naming();
  let complete: boolean;
  try {
    complete = await openNamed(naming());
    if (!complete) {
      const texts = await analyserBookText.blocks().catch(() => []);
      complete = await openBook(texts, naming);
      // Held back (the visit after HiLight closed unexpectedly): the book's kept splits only, until the reader turns the
      // pack back on, when `prepare` carries on from them.
      if (analyser.unsplit(texts).length > 0 && !worker.heldBack) {
        await worker.wake((fraction) => onProgress(fraction * shares.downloaded));
        onProgress(shares.started);
        await analyser.prepare(texts, (fraction) => onProgress(shares.started + fraction * (1 - shares.started)));
      }
    }
  } catch (error) {
    worker.stop();
    throw error;
  }
  onProgress(1);
  // Finding which forms are missing makes the whole book's kept pieces into words, 5 seconds of a phone's work for a
  // very long book: not done when they were all kept with it (22 Dec 2026).
  if (!complete && !worker.heldBack) void dictionaryForms(naming);
  return {
    analyser,
    prepare: async (texts, signal) => {
      const shown = analyserBookText.naming();
      const known = await openBook(texts, shown);
      if (worker.heldBack || signal?.aborted) return;
      await analyser.prepare(texts, undefined, false, signal);
      if (!known && !signal?.aborted) void dictionaryForms(shown, signal);
    },
    prepareWords: (words) => analyser.prepare(words, undefined, true),
    holdsWhole: (name) => whole === name,
    openNamed,
    release: () => {
      analyser.stop();
      worker.stop();
    },
  };
}
