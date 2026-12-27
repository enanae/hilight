/**
 * A correction to a word that is all over a chapter (Ignore on "de", its Undo, a split) reaches hundreds of paragraphs.
 * Those on screen are split again at once, and the others here: each is made ready off the page, a few milliseconds at
 * a time, and all are put on the page together at the end, so that the page never holds some of each. Splitting them
 * all in the press held a laptop slowed four times for 0.65 s before anything showed (25 Dec 2026).
 */
import { runSliced, type SlicedJob, type SliceOptions } from './slices';

/** A paragraph made ready off the page. */
export interface ReadyBlock {
  /** Put it on the page, with the levels its words have by then. */
  commit(): void;
}

export interface SplitBehind {
  /** Make `blocks` ready with `prepare`, then put them on the page. `texts`: what was corrected. */
  start(blocks: readonly Element[], texts: readonly string[], prepare: (index: number) => ReadyBlock | null): void;
  /** Drop what is under way; the texts it was about, for a new start. */
  drop(): string[];
  /** Put everything on the page now; whether there was anything left. */
  finish(): boolean;
  /** Whether a paragraph from `from` to `to`, theirs included, is still to be split again. */
  waitsBetween(from: Element, to: Element): boolean;
  job(): SlicedJob | null;
}

interface UnderWay {
  job: SlicedJob;
  blocks: readonly Element[];
  texts: readonly string[];
  ready: (ReadyBlock | null)[];
}

export function createSplitBehind(options: { slices?: SliceOptions | undefined; /** Everything is made ready: called once the page is to change. */ ended(): void }): SplitBehind {
  let underWay: UnderWay | null = null;

  function finish(): boolean {
    const all = underWay;
    if (!all) return false;
    all.job.finish();
    underWay = null;
    for (const block of all.ready) block?.commit();
    return true;
  }

  return {
    start(blocks, texts, prepare) {
      const ready: UnderWay['ready'] = [];
      const job = runSliced(blocks.length, (i) => void ready.push(prepare(i)), options.slices);
      underWay = { job, blocks, texts, ready };
      void job.done.then((completed) => {
        if (completed && underWay?.job === job) options.ended();
      });
    },
    drop() {
      const texts = underWay?.texts ?? [];
      underWay?.job.cancel();
      underWay = null;
      return [...texts];
    },
    finish,
    waitsBetween(from, to) {
      if (!underWay) return false;
      const [first, last] = comesAfter(from, to) ? [to, from] : [from, to];
      return underWay.blocks.some((block) => block.contains(from) || block.contains(to) || (comesAfter(block, first) && comesAfter(last, block)));
    },
    job: () => underWay?.job ?? null,
  };
}

const comesAfter = (a: Node, b: Node): boolean => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_PRECEDING) !== 0;
