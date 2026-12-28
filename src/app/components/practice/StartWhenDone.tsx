/**
 * Practice opened again once today is done (Ane, 28 Dec 2026): "Done for today" with tomorrow's words, Continue reading,
 * and "Practise 5 more" while there are words left. Everything else there is to practise is behind one button: beside
 * the rows and sizes of the ordinary start, simulated readers did not believe that they were done.
 */
import type { JSX } from 'preact';
import { continueReading } from '../../continue-reading';
import { formatCount } from '../../format';
import { afterToday } from '../../practice-today';
import { whileWorking } from '../../while-working';
import { DoneToday } from './DoneToday';
import { CHOOSE_WORDS } from './StartChoice';
import { useEnterStarts } from './use-enter-starts';
import { useFirstCardAhead } from './use-first-card-ahead';
import type { SessionCards } from './use-session-cards';

interface Props {
  lang: string;
  now: () => number;
  getReady: SessionCards['getReady'];
  onPractise(words: readonly string[]): void;
  /** Open the page with everything there is to practise. */
  onChoose(): void;
}

export function StartWhenDone({ lang, now, getReady, onPractise, onChoose }: Props): JSX.Element {
  const { tomorrow, more } = afterToday(lang, now());
  const goOn = continueReading();
  useFirstCardAhead(more, undefined, getReady);
  useEnterStarts(goOn !== null, () => goOn?.());
  return (
    <>
      <DoneToday lang={lang} tomorrow={tomorrow} />
      <div class="practice-own-actions">
        <button type="button" class="btn-secondary practice-make" onClick={onChoose}>
          {CHOOSE_WORDS}
        </button>
      </div>
      {(goOn || more.length > 0) && (
        <div class="practice-actions practice-start-actions">
          {goOn && (
            <button type="button" class="btn-primary practice-continue" onClick={whileWorking(goOn)}>
              Continue reading
            </button>
          )}
          {more.length > 0 && (
            <button type="button" class="btn-secondary practice-start" onClick={() => onPractise(more)}>
              Practise {formatCount(more.length)} more
            </button>
          )}
        </div>
      )}
    </>
  );
}
