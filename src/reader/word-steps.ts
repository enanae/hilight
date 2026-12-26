/**
 * Stepping from word to word in the shown section, and on into the section beside it: where the arrows start, and where
 * each step lands (which words are stopped at: word-stops.ts; the app's side of it: src/app/word-mode.ts).
 */
import type { createSectionWordIndex } from './section-word-index';
import { wordOnAdjacentLine, type StopRule } from './word-stops';

type WordIndex = ReturnType<typeof createSectionWordIndex>;

/** The word a step lands on, and whether it is on screen. */
interface Stop {
  span: HTMLElement;
  onScreen: boolean;
}

interface Options extends Pick<WordIndex, 'stopFrom' | 'partAround' | 'stopAround' | 'stopBeside' | 'stopFromWord'> {
  /** Whether a section is shown. */
  shown: () => boolean;
  /** The shown section's marked words, in document order. */
  words: () => HTMLElement[];
  /** How many parts the shown section has (parts.ts). */
  partCount: () => number;
  vertical: () => boolean;
  onScreen: (span: HTMLElement) => boolean;
  firstVisibleWord: (spans: HTMLElement[]) => HTMLElement | null;
  /** Finish the marking, so that every word of the section can be stopped at. */
  settle: () => void;
  /**
   * The word beside `from` while the section is still being marked: found on the page or among the words marked so far.
   * Undefined when it cannot be told without the rest; null at the part's end.
   */
  besideWhileMarking: (from: HTMLElement, dir: 1 | -1, rule: StopRule) => HTMLElement | null | undefined;
  /** Read on into the next (1) or previous (-1) section with a word to stop at; whether one is shown. */
  readOnToStop: (dir: 1 | -1, rule: StopRule) => Promise<boolean>;
}

export function createWordSteps(options: Options) {
  const { shown, words, onScreen, settle, stopFrom, partAround, stopAround, stopBeside, stopFromWord } = options;
  /** The word last tapped, or last open in the word panel (startAt): where the word-by-word mode starts. */
  let lastUsed: HTMLElement | null = null;

  const stop = (span: HTMLElement | null): Stop | null => (span ? { span, onScreen: onScreen(span) } : null);

  return {
    startAt(span: HTMLElement): void {
      lastUsed = span;
    },
    /** The words were drawn again, or went: the word last used is none of them. */
    forget(): void {
      lastUsed = null;
    },

    first(rule: StopRule): Stop | null {
      if (!shown()) return null;
      // The mode walks every word of the part: the marking is finished first.
      settle();
      const used = lastUsed?.isConnected && onScreen(lastUsed) ? stopFromWord(lastUsed, rule) : null;
      return stop(used && onScreen(used) ? used : stopFromWord(options.firstVisibleWord(words()), rule));
    },

    beside(from: HTMLElement, dir: 1 | -1, rule: StopRule): Stop | null {
      const early = options.besideWhileMarking(from, dir, rule);
      if (early !== undefined) return stop(early);
      settle();
      return stop(stopBeside(from, dir, rule));
    },

    onLine(from: HTMLElement, dir: 1 | -1, rule: StopRule, column: HTMLElement): Stop | null {
      settle();
      const around = stopAround(from);
      return stop(around && wordOnAdjacentLine(words(), around, dir, options.vertical(), rule, column));
    },

    async cross(from: HTMLElement, dir: 1 | -1, rule: StopRule): Promise<{ span: HTMLElement; label: string | null } | null> {
      settle();
      const around = partAround(from);
      if (!around) return null;
      const inSection = stopFrom(around.part + dir, dir, rule);
      if (inSection) return inSection;
      // On to the next section that has a stop; none: nothing is shown, and the mode stays on its word.
      if (!(await options.readOnToStop(dir, rule)) || !shown()) return null;
      settle();
      return stopFrom(dir === 1 ? 0 : options.partCount() - 1, dir, rule);
    },
  };
}
