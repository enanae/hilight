/**
 * What happens around the marking of the shown section's words (section-marking.ts): when it is done the words are
 * counted, a caller that needs every word has it finished at once, and one that can wait is told when it is done.
 */
import { batch } from '@preact/signals-core';
import type { LevelPainter } from './level-paint';
import { PUT_BACK_CHARS, type LongLayout } from './long-layout';
import { stepWhileMarking } from './marking-left';
import type { OpenSection } from './open-section';
import type { PagePlace } from './page-place';
import { createSectionMarking, type MarkingHost } from './section-marking';
import type { SectionWordIndex } from './section-word-index';
import type { ShownPart } from './shown-part';
import type { StopRule } from './word-stops';

interface Page extends Pick<MarkingHost, 'vocabulary' | 'chunks' | 'slices' | 'splitBehind'> {
  open: OpenSection;
  index: Pick<SectionWordIndex, 'stopBeside'>;
  place: Pick<PagePlace, 'laidOut' | 'firstVisibleWord'>;
  part: ShownPart;
  painter: LevelPainter;
  long: LongLayout;
}

export type MarkedWords = ReturnType<typeof createMarkedWords>;

export function createMarkedWords({ open, index, place, part, painter, long, ...options }: Page) {
  const marker = createSectionMarking({
    ...options,
    open,
    laidOut: place.laidOut,
    firstVisibleWord: place.firstVisibleWord,
    puttingBack: long.puttingBack,
    started: (fraction, parts) =>
      batch(() => {
        open.marking.value = true;
        open.markProgress.value = fraction;
        part.marking(parts);
      }),
    marked,
  });

  /** Split again only the blocks of the shown, marked section that hold one of `texts` (section-marking.ts). */
  function splitAgainWhere(texts: readonly string[]): void {
    if (!marker.splitAgainWhere(texts)) return;
    open.lastUsedWord = null;
    marked();
    part.countWords();
  }

  /** Drop the marking and the repaint in progress, and what was found from the spans. */
  function stop(): void {
    marker.stop();
    painter.cancel();
    part.forget();
    batch(() => {
      open.marking.value = false;
      open.markProgress.value = 1;
    });
  }

  /** Every word of the shown section is marked: find its words and parts, and count them. */
  function marked(): void {
    batch(() => {
      open.marking.value = false;
      open.markProgress.value = 1;
      part.divide();
    });
    // Its words are wrapped now, so a paragraph laid out from here on is laid out once.
    void long.layOutRest(open.latestMove());
    const later = marker.takeSplitLater();
    if (later.length > 0) splitAgainWhere(later);
  }

  /** Finish the marking and the repaint now, in one piece, for a caller that needs every word. */
  function settle(): void {
    if (marker.finish()) marked();
    marker.finishBehind();
    if (painter.finish()) part.countWords();
    marker.finishChunks();
  }

  /** The word beside one while the section is still being marked (word-steps.ts). */
  function besideWhileMarking(from: HTMLElement, dir: 1 | -1, rule: StopRule): HTMLElement | null | undefined {
    // Walked to on the page, marking only the blocks between (marking-left.ts).
    const left = marker.left();
    const view = left ? open.screen?.view : undefined;
    const walked = view && left && stepWhileMarking(left, view.content, from, dir, rule, (node) => view.holds(node), () => view.putBack(PUT_BACK_CHARS));
    if (walked !== undefined) return walked;
    const near = marker.beforeWaiting(from, () => {
      if (painter.finish()) part.countWords();
      return index.stopBeside(from, dir, rule);
    });
    return near ?? undefined;
  }

  /** Resolves when the shown section is marked and painted. */
  async function whenMarked(): Promise<void> {
    const running = () => open.markJob ?? marker.behindJob() ?? painter.job;
    for (let job = running(); job; job = running()) {
      await job.done;
      // A finished marking job is dropped once the held blocks are back (see markWords).
      await long.puttingBack();
    }
  }

  return { marker, splitAgainWhere, stop, marked, settle, besideWhileMarking, whenMarked };
}
