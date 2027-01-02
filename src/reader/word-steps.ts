/**
 * Stepping from word to word in the shown section, and on into the section beside it: where the arrows start, and where
 * each step lands (which words are stopped at: word-stops.ts; the app's side of it: src/app/word-mode.ts).
 */
import type { MarkedWords } from './marked-words';
import type { OpenSection } from './open-section';
import type { PagePlace } from './page-place';
import type { SectionMoves } from './section-moves';
import type { SectionSearch } from './section-search';
import type { SectionWordIndex } from './section-word-index';
import { wordOnAdjacentLine, type StopRule } from './word-stops';

/** The word the steps start from, and whether any part of it is on screen. */
interface Stop {
  span: HTMLElement;
  onScreen: boolean;
}

interface Options {
  open: OpenSection;
  index: SectionWordIndex;
  place: Pick<PagePlace, 'onScreen' | 'firstMarkedWord'>;
  words: Pick<MarkedWords, 'settle' | 'besideWhileMarking'>;
  search: Pick<SectionSearch, 'withStop'>;
  moves: Pick<SectionMoves, 'show'>;
}

export function createWordSteps({ open, index, place, words, search, moves }: Options) {
  const { stopFrom, partAround, stopAround, stopBeside, stopFromWord } = index;
  const { onScreen } = place;
  const { settle } = words;

  /** Read on into the next (1) or previous (-1) section with a word to stop at; whether one is shown. */
  const readOnToStop = (dir: 1 | -1, rule: StopRule): Promise<boolean> =>
    open.readOn(() => moves.show(search.withStop(open.sectionIndex.value + dir, dir, rule), dir === 1 ? 'top' : 'bottom'));

  return {
    first(rule: StopRule): Stop | null {
      if (!open.screen) return null;
      // The mode walks every word of the part: the marking is finished first.
      settle();
      const { lastUsedWord: lastUsed } = open;
      const used = lastUsed?.isConnected && onScreen(lastUsed) ? stopFromWord(lastUsed, rule) : null;
      const span = used && onScreen(used) ? used : stopFromWord(place.firstMarkedWord(), rule);
      return span && { span, onScreen: onScreen(span) };
    },

    beside(from: HTMLElement, dir: 1 | -1, rule: StopRule): HTMLElement | null {
      const early = words.besideWhileMarking(from, dir, rule);
      if (early !== undefined) return early;
      settle();
      return stopBeside(from, dir, rule);
    },

    onLine(from: HTMLElement, dir: 1 | -1, rule: StopRule, column: HTMLElement): HTMLElement | null {
      settle();
      const around = stopAround(from);
      return around && wordOnAdjacentLine(open.words.spans, around, dir, open.vertical.value, rule, column);
    },

    async cross(from: HTMLElement, dir: 1 | -1, rule: StopRule): Promise<{ span: HTMLElement; label: string | null } | null> {
      settle();
      const around = partAround(from);
      if (!around) return null;
      const inSection = stopFrom(around.part + dir, dir, rule);
      if (inSection) return inSection;
      // On to the next section that has a stop; none: nothing is shown, and the mode stays on its word.
      if (!(await readOnToStop(dir, rule)) || !open.screen) return null;
      settle();
      return stopFrom(dir === 1 ? 0 : open.words.parts.length - 1, dir, rule);
    },
  };
}
