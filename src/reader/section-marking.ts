/**
 * Wrapping the shown section's words in spans and drawing its saved phrases: the blocks on screen at once, the rest in
 * slices. Moved out of createReader as it was (23 Dec 2026); the reader keeps what follows from it: the words and parts
 * found once every word is marked, the counts, and the paint of levels.
 */
import type { TextRun } from '../text/blocks';
import { blockOf } from '../text/blocks';
import { chunkBlock, unwrapChunks, DRAWN_SELECTOR } from '../phrases/chunks';
import type { ChunkSource } from '../phrases/recognise';
import type { Vocabulary } from '../vocab/vocabulary';
import { freshBlock, holdsBlocks, markedRuns, markRun, wordRuns } from './highlighter';
import { runsNearScreen } from './screen-words';
import { sectionParts, type Part } from './parts';
import type { SectionView } from './section-view';
import { runSliced, type SliceOptions, type SlicedJob } from './slices';
import { markInSlices, type Marking } from './marking-left';
import { blocksHolding } from './blocks-holding';
import { runsHolding } from './split-again';
import { createSplitBehind, type ReadyBlock } from './split-behind';

/** How many blocks, from the first on screen, rechunk draws again at once: a phone screen holds a few paragraphs. */
const RECHUNK_AT_ONCE = 12;

/** How many blocks splitAgainWhere splits in one go, wherever they are: more go behind, but for those near the screen. */
const SPLIT_AT_ONCE = 12;

/** What marking puts around the book's text: word spans and drawn phrases. */
const WRAPPERS = `.hl-word, ${DRAWN_SELECTOR}`;

/** What the marking needs from the reader around it. */
export interface MarkingHost {
  /** The section shown now, or null. */
  shown(): { scroller: HTMLElement; view: SectionView } | null;
  language(): string;
  vocabulary: Pick<Vocabulary, 'level'>;
  chunks?: ChunkSource;
  vertical(): boolean;
  /** Whether the page is laid out (a hidden page is not). */
  laidOut(): boolean;
  /** Whether the shown section is long (section-size.ts). */
  long(): boolean;
  /** The contents entries inside the shown section, for its parts before its words are found. */
  entries(): Parameters<typeof sectionParts>[2];
  firstVisibleWord(): HTMLElement | null;
  slices?: Pick<SliceOptions, 'budgetMs' | 'yieldTo' | 'now'>;
  /** Done when every block of the shown section is in the layout. */
  puttingBack(): Promise<void>;
  /** Marking goes on in slices: `fraction` of the runs are marked, and `parts` are the section's parts by the contents. */
  started(fraction: number, parts: Part[]): void;
  progressed(fraction: number): void;
  /** Every word of the shown section is marked. */
  marked(): void;
  /** The blocks away from the screen are split again and ready: `commit` puts them on the page. */
  splitBehind(commit: () => void): void;
}

export interface SectionMarking {
  /** Wrap the shown section's words in spans; `again` splits the marked words again. */
  markWords(options?: { again?: boolean }): void;
  /** Split again only the blocks that hold one of `texts`; false when none does. */
  splitAgainWhere(texts: readonly string[]): boolean;
  /** Draw the saved phrases anew, only around `words` when given. */
  rechunk(words?: readonly string[]): void;
  /** Split again the blocks that hold one of `texts` once the section is marked (takeSplitLater). */
  splitLater(texts: readonly string[]): void;
  /** The texts left to split again, taken. */
  takeSplitLater(): string[];
  /** Drop the marking and the phrases being drawn, the spans found and the texts left to split again. */
  stop(): void;
  /** Finish the marking now, in one piece; true when there was marking left. The phrases are finished by finishChunks. */
  finish(): boolean;
  finishChunks(): void;
  /** A section of ordinary length, or one on a page not laid out, is marked at once. */
  marksAtOnce(): boolean;
  /** Whether the paragraph of `word` is still to be split again. */
  waits(word: Element): boolean;
  /** The word `step` goes to from `from` while paragraphs away from the screen are still to be split again: null when the way leads through one of them, or none is left. */
  beforeWaiting(from: Element, step: () => HTMLElement | null): HTMLElement | null;
  /** The splitting again of the blocks away from the screen, while it runs. */
  behindJob(): SlicedJob | null;
  /** Put the blocks still to be split again on the page now; whether there were any. */
  finishBehind(): boolean;
  /** The marking running now, or null. */
  job(): SlicedJob | null;
  /** What the running marking has left, while it runs (marking-left.ts). */
  left(): Marking | null;
  /** The shown section's word spans (every piece) by word, filled as they are made. */
  spansByWord(): Map<string, HTMLElement[]>;
}

export function createSectionMarking(host: MarkingHost): SectionMarking {
  const { vocabulary, chunks, slices } = host;
  /** The marking of the shown section's words that is still running. */
  let markJob: SlicedJob | null = null;
  /** What the marking job running now has left to mark (marking-left.ts). */
  let leftToMark: { job: SlicedJob; left: Marking } | null = null;
  /** The saved phrases being drawn again, block by block (rechunk). */
  let chunkJob: SlicedJob | null = null;
  /** The shown section's word spans (every piece) by word, filled as they are made (see markWords). */
  let spansByWord = new Map<string, HTMLElement[]>();
  /** Texts split otherwise while the section was being marked: their blocks are split again once it is (reader marked). */
  let splitAfterMarking: string[] = [];

  /**
   * Split again only the blocks of the shown, marked section that hold one of `texts` (a correction made or undone:
   * "Ginny Ahora" given back as Ginny and ahora). Splitting the whole section again for it froze the page for seconds
   * at a phone's speed (13 Dec 2026, the first opening after an update that gave names back).
   */
  function splitAgainWhere(texts: readonly string[]): boolean {
    const mounted = host.shown();
    if (!mounted) return false;
    const content = mounted.view.content;
    // Those of an earlier correction still to be split are taken along.
    const changed = [...new Set([...behind.drop(), ...texts])];
    const runs = runsHolding(markedRuns(content), changed);
    if (runs.length === 0) return false;
    const lang = host.language();
    const levelOf = (word: string) => vocabulary.level(lang, word);
    const patterns = chunks?.patterns(lang) ?? null;
    const blockOfRun = (run: TextRun) => blockOf(run.nodes[0]!.parentElement!, content);
    const prepare = (run: TextRun): ReadyBlock | null => {
      const fresh = freshBlock(run, content, WRAPPERS);
      if (!fresh) return null;
      const made: HTMLElement[] = [];
      markRun(fresh.run, lang, levelOf, (span) => made.push(span));
      if (patterns) chunkBlock(made, patterns);
      return {
        commit() {
          // A word marked since this was made ready has its new level.
          for (const span of made) {
            const level = String(levelOf(span.dataset.word ?? ''));
            if (span.dataset.level !== undefined && span.dataset.level !== level) span.dataset.level = level;
          }
          fresh.commit();
        },
      };
    };
    const [from, to] = runs.length <= SPLIT_AT_ONCE || !host.laidOut() ? [0, runs.length] : runsNearScreen({ scroller: mounted.scroller, content, vertical: host.vertical() }, runs);
    const far = [...runs.slice(to), ...runs.slice(0, from)];
    for (const run of runs.slice(from, to)) prepare(run)?.commit();
    findSpans(content);
    if (far.length > 0) {
      const blocks = far.map(blockOfRun);
      // A block with others inside it is changed on the page itself, so it waits for the end.
      behind.start(blocks, changed, (i) => (holdsBlocks(blocks[i]!) ? { commit: () => prepare(far[i]!)?.commit() } : prepare(far[i]!)));
    }
    return true;
  }

  /** Every word span of the section, by its word. */
  function findSpans(content: ParentNode): void {
    spansByWord = new Map();
    for (const span of content.querySelectorAll<HTMLElement>('.hl-word')) {
      const word = span.getAttribute('data-word') ?? '';
      const list = spansByWord.get(word);
      if (list) list.push(span);
      else spansByWord.set(word, [span]);
    }
  }

  /** The blocks away from the screen, split again and put on the page. */
  const behind = createSplitBehind({ slices, ended: () => host.splitBehind(() => void finishBehind()) });

  function finishBehind(): boolean {
    if (!behind.finish()) return false;
    const content = host.shown()?.view.content;
    if (content) findSpans(content);
    host.marked();
    return true;
  }

  function stop(): void {
    behind.drop();
    splitAfterMarking = [];
    markJob?.cancel();
    markJob = null;
    chunkJob?.cancel();
    chunkJob = null;
    spansByWord = new Map();
  }

  /**
   * Wrap the shown section's words in spans. The blocks of text on screen, and a screen's
   * worth before and after them, are marked at once, before the browser draws the section;
   * the others in slices after it, those after the screen first. A page that is not laid out,
   * and a section of ordinary length, is marked at once. The words and parts are found (divide) when all are marked.
   */
  function markWords({ again = false } = {}): void {
    const mounted = host.shown();
    if (!mounted) return;
    const content = mounted.view.content;
    // Split again (another analyser, the reader's corrections): each block's old marking is taken off just before it
    // is marked anew, the screen's blocks first, so no step goes through the whole section at once.
    const runs = again ? markedRuns(content) : wordRuns(content);
    const lang = host.language();
    const levelOf = (word: string) => vocabulary.level(lang, word);
    const index = spansByWord;
    const remember = (span: HTMLElement, word = span.dataset.word ?? '') => {
      const list = index.get(word);
      if (list) list.push(span);
      else index.set(word, [span]);
    };
    // Each block's saved phrases are drawn as soon as its words are marked, with the patterns of the moment.
    const markOne = (run: TextRun, onSpan: (span: HTMLElement) => void) => {
      const patterns = chunks?.patterns(lang) ?? null;
      if (!patterns) {
        markRun(run, lang, levelOf, onSpan);
        return;
      }
      const made: HTMLElement[] = [];
      markRun(run, lang, levelOf, (span) => {
        onSpan(span);
        made.push(span);
      });
      chunkBlock(made, patterns);
    };
    const mark = (run: TextRun) => {
      if (!again) return markOne(run, (span) => remember(span));
      const fresh = freshBlock(run, content, WRAPPERS);
      if (!fresh) return;
      const made: HTMLElement[] = [];
      markOne(fresh.run, (span) => made.push(span));
      // A block split as before stays on the page: its own spans are the ones to remember.
      const kept = fresh.commit();
      for (const span of made) remember(kept?.get(span) ?? span);
    };
    // Split again, even a section of ordinary length goes in slices: it is on the page already, and the reader reading.
    const [from, near] = again && host.laidOut() ? runsNearScreen({ scroller: mounted.scroller, content, vertical: host.vertical() }, runs) : runsOnScreen(runs);
    // Runs in held blocks have no place on the page yet: they are marked with the rest.
    const to = Math.min(near, firstHeld(runs));
    for (let i = from; i < to; i++) mark(runs[i]!);
    const rest = [...runs.slice(to), ...runs.slice(0, from)];
    if (rest.length === 0) {
      host.marked();
      return;
    }
    const total = runs.length;
    // Until every word is found there are no counts, and the label is the section's when it is one part.
    const parts = sectionParts(content, [], host.entries());
    host.started((to - from) / total, parts);
    const { job, left } = markInSlices(rest, { afterScreen: runs.length - to, again, onePart: parts.length <= 1 }, mark, {
      ...slices,
      onProgress: (done) => {
        if (markJob === job) host.progressed((to - from + done) / total);
      },
    });
    markJob = job;
    leftToMark = { job, left };
    void job.done.then(async (completed) => {
      // Counted once the whole section is laid out: the pages left are measured on it.
      await host.puttingBack();
      if (markJob !== job) return;
      markJob = null;
      if (completed) host.marked();
    });
  }

  function finish(): boolean {
    const job = markJob;
    if (!job) return false;
    const view = host.shown()?.view;
    while (view?.putBack(Infinity));
    markJob = null;
    job.finish();
    return true;
  }

  /** The index of the first run inside a held block (they all come after the shown ones), or runs.length. */
  function firstHeld(runs: TextRun[]): number {
    const view = host.shown()?.view;
    if (!view?.holds(runs[runs.length - 1]?.nodes[0])) return runs.length;
    let low = 0;
    let high = runs.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (view.holds(runs[middle]!.nodes[0])) high = middle;
      else low = middle + 1;
    }
    return low;
  }

  /** A section of ordinary length, or one on a page not laid out, is marked at once: finding what is on screen would cost a layout of its own. */
  function marksAtOnce(): boolean {
    return !host.laidOut() || !host.long();
  }

  /** The runs to mark before the section is drawn, as a range [from, to): those on screen and a screen's worth either side. */
  function runsOnScreen(runs: TextRun[]): [number, number] {
    const mounted = host.shown();
    if (!mounted || marksAtOnce()) return [0, runs.length];
    return runsNearScreen({ scroller: mounted.scroller, content: mounted.view.content, vertical: host.vertical() }, runs);
  }

  /**
   * Draw the saved phrases of the shown section anew (they or the dictionary
   * forms changed), block by block: each block's chunks are taken away and its
   * marked words matched again. The blocks on screen go first, at once; the
   * rest in slices, so that a long chapter never holds the page (12 Dec: half a
   * second at a phone's speed, each time the app opened and the table of forms
   * arrived). Words still to be marked are matched when they are. A block done
   * twice comes out the same, so marking beside it does no harm.
   */
  function rechunk(words?: readonly string[]): void {
    const mounted = host.shown();
    if (!mounted || !chunks) return;
    const { content } = mounted.view;
    // Blocks made ready with the phrases of before are put on the page first, to be drawn with the others.
    finishBehind();
    const patterns = chunks.patterns(host.language());
    if (!patterns && content.querySelector(DRAWN_SELECTOR) === null) return;
    // Forms of some words arrived: only the blocks holding them can match differently (blocksHolding).
    const only = words && !chunkJob ? blocksHolding(words, spansByWord, content, host.firstVisibleWord()) : null;
    chunkJob?.cancel();
    chunkJob = null;
    let shownFirst = only ?? [];
    if (!only) {
      const blocks: Element[] = [];
      let firstOnScreen = 0;
      const onScreen = host.firstVisibleWord();
      for (const span of content.querySelectorAll<HTMLElement>('.hl-word')) {
        const own = blockOf(span, content);
        if (own !== blocks[blocks.length - 1]) blocks.push(own);
        if (span === onScreen) firstOnScreen = blocks.length - 1;
      }
      shownFirst = [...blocks.slice(firstOnScreen), ...blocks.slice(0, firstOnScreen)];
    }
    const redraw = (block: Element) => {
      if (!block.isConnected) return;
      if (block.querySelector(DRAWN_SELECTOR)) unwrapChunks(block);
      if (!patterns) return;
      const pieces = [...block.querySelectorAll<HTMLElement>('.hl-word')].filter((span) => blockOf(span, content) === block);
      if (pieces.length > 1) chunkBlock(pieces, patterns);
    };
    const atOnce = Math.min(shownFirst.length, RECHUNK_AT_ONCE);
    for (let i = 0; i < atOnce; i++) redraw(shownFirst[i]!);
    const rest = shownFirst.slice(atOnce);
    if (rest.length === 0) return;
    const job = runSliced(rest.length, (i) => redraw(rest[i]!), slices);
    chunkJob = job;
    void job.done.then(() => {
      if (chunkJob === job) chunkJob = null;
    });
  }

  return {
    markWords,
    splitAgainWhere,
    rechunk,
    splitLater: (texts) => void splitAfterMarking.push(...texts),
    takeSplitLater: () => splitAfterMarking.splice(0),
    stop,
    waits: (word) => behind.waitsBetween(word, word),
    beforeWaiting(from, step) {
      const to = behind.job() ? step() : null;
      return to && !behind.waitsBetween(from, to) ? to : null;
    },
    behindJob: () => behind.job(),
    finishBehind,
    finish,
    finishChunks: () => chunkJob?.finish(),
    marksAtOnce,
    job: () => markJob,
    left: () => (leftToMark?.job === markJob && markJob?.running ? leftToMark.left : null),
    spansByWord: () => spansByWord,
  };
}
