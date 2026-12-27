/**
 * What happens around the marking of the shown section's words (section-marking.ts): when it is done the words are
 * counted, a caller that needs every word has it finished at once, and one that can wait is told when it is done.
 */
import { batch, type Signal } from '@preact/signals-core';
import type { LevelPainter } from './level-paint';
import { PUT_BACK_CHARS, type LongLayout } from './long-layout';
import { stepWhileMarking } from './marking-left';
import type { OpenSection } from './open-section';
import type { SectionMarking } from './section-marking';
import type { ShownPart } from './shown-part';
import type { StopRule } from './word-stops';

/** The marking, the painting and the layout ask for one another, so each is given as a function, read once it is there. */
interface Page {
  open: OpenSection;
  marking: Signal<boolean>;
  markProgress: Signal<number>;
  marker(): SectionMarking;
  painter(): LevelPainter;
  part(): ShownPart;
  long(): LongLayout;
  /** Forget where the arrows start: the spans they pointed at are gone. */
  forgetSteps(): void;
  stopBeside(from: HTMLElement, dir: 1 | -1, rule: StopRule): HTMLElement | null;
}

export function createMarkedWords({ open, marking, markProgress, marker, painter, part, long, forgetSteps, stopBeside }: Page) {
  /** Split again only the blocks of the shown, marked section that hold one of `texts` (section-marking.ts). */
  function splitAgainWhere(texts: readonly string[]): void {
    if (!marker().splitAgainWhere(texts)) return;
    forgetSteps();
    marked();
    part().countWords();
  }

  /** Drop the marking and the repaint in progress, and what was found from the spans. */
  function stop(): void {
    marker().stop();
    painter().cancel();
    part().forget();
    batch(() => {
      marking.value = false;
      markProgress.value = 1;
    });
  }

  /** Every word of the shown section is marked: find its words and parts, and count them. */
  function marked(): void {
    batch(() => {
      marking.value = false;
      markProgress.value = 1;
      part().divide();
    });
    // Its words are wrapped now, so a paragraph laid out from here on is laid out once.
    void long().layOutRest(open.latestMove());
    const later = marker().takeSplitLater();
    if (later.length > 0) splitAgainWhere(later);
  }

  /** Finish the marking and the repaint now, in one piece, for a caller that needs every word. */
  function settle(): void {
    if (marker().finish()) marked();
    marker().finishBehind();
    if (painter().finish()) part().countWords();
    marker().finishChunks();
  }

  /** The word beside one while the section is still being marked (word-steps.ts). */
  function besideWhileMarking(from: HTMLElement, dir: 1 | -1, rule: StopRule): HTMLElement | null | undefined {
    // Walked to on the page, marking only the blocks between (marking-left.ts).
    const left = marker().left();
    const view = left ? open.screen?.view : undefined;
    const walked = view && left && stepWhileMarking(left, view.content, from, dir, rule, (node) => view.holds(node), () => view.putBack(PUT_BACK_CHARS));
    if (walked !== undefined) return walked;
    const near = marker().beforeWaiting(from, () => {
      if (painter().finish()) part().countWords();
      return stopBeside(from, dir, rule);
    });
    return near ?? undefined;
  }

  /** Resolves when the shown section is marked and painted. */
  async function whenMarked(): Promise<void> {
    const running = () => marker().job() ?? marker().behindJob() ?? painter().job;
    for (let job = running(); job; job = running()) {
      await job.done;
      // A finished marking job is dropped once the held blocks are back (see markWords).
      await long().puttingBack();
    }
  }

  return { splitAgainWhere, stop, marked, settle, besideWhileMarking, whenMarked };
}
