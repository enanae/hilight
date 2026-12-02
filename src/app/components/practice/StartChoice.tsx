/**
 * The start of a session from the menu (stories P2 and P6): two large
 * choices, a warm-up for the next pages of the open book (with how much of
 * them the reader knows) and any of the reader's words; how many words, 6, 12
 * or 20; and a start button that names the session. No count of words due or
 * waiting is shown anywhere (design rule 2). "Words in phrases", today's
 * separate session, is reached from "Any of my words".
 */
import type { JSX } from 'preact';
import type { Readiness } from '../../../practice/ahead';
import { SESSION_SIZES, sessionSize } from '../../../practice/settings';
import { languageName, openPracticeSettings } from '../../state';
import { ReadinessBar } from './ReadinessBar';

export type Source = 'ahead' | 'any' | 'in-phrases';

interface Props {
  lang: string;
  source: Source;
  onSource(source: Source): void;
  /** The pages ahead in the open book, and how much of them the reader knows; null without a book (or at its end). */
  ahead: { title: string; place: string; readiness: Readiness } | null;
  /** The language has saved phrases to make "Words in phrases" cards from. */
  inPhrases: boolean;
  /** How many items the chosen source has now (only whether there are any is said). */
  available: number;
  onStart(): void;
}

export function StartChoice({ lang, source, onSource, ahead, inPhrases, available, onStart }: Props): JSX.Element {
  const size = sessionSize.value;
  const any = source === 'any' || source === 'in-phrases';
  const verb = source === 'ahead' ? 'Warm up' : 'Start';
  return (
    <>
      <div class="practice-sources" role="group" aria-label="What to practise">
        {ahead && (
          <button type="button" class="practice-source" aria-pressed={source === 'ahead'} onClick={() => onSource('ahead')}>
            <span class="practice-source-name">Warm up for the next pages</span>
            <span class="practice-source-detail">
              {ahead.title}, {ahead.place}.
            </span>
            <ReadinessBar readiness={ahead.readiness} />
          </button>
        )}
        <button type="button" class="practice-source" aria-pressed={any} onClick={() => onSource('any')}>
          <span class="practice-source-name">Any of my {languageName(lang)} words</span>
          <span class="practice-source-detail">The ones that have waited longest.</span>
        </button>
      </div>
      {any && inPhrases && (
        <div class="segmented practice-type" role="group" aria-label="Session">
          {(
            [
              ['any', 'Saved words'],
              ['in-phrases', 'Words in phrases'],
            ] as const
          ).map(([value, label]) => (
            <button type="button" key={value} class={source === value ? 'active' : undefined} aria-pressed={source === value} onClick={() => onSource(value)}>
              {label}
            </button>
          ))}
        </div>
      )}
      <div class="practice-size">
        <p class="practice-size-label" id="practice-size-label">
          How many words?
        </p>
        <div class="segmented" role="group" aria-labelledby="practice-size-label">
          {SESSION_SIZES.map((n) => (
            <button type="button" key={n} class={size === n ? 'active' : undefined} aria-pressed={size === n} onClick={() => (sessionSize.value = n)}>
              {n}
            </button>
          ))}
        </div>
      </div>
      {available === 0 && (
        <p class="practice-note" role="status">
          {source === 'ahead' ? 'You know every saved word on those pages for now.' : 'Nothing to practise right now.'}
        </p>
      )}
      <div class="practice-actions">
        <button type="button" class="btn-secondary practice-settings-link" onClick={openPracticeSettings}>
          Practice settings
        </button>
        <button type="button" class="btn-primary practice-start" disabled={available === 0} onClick={onStart}>
          {verb} with {size} words
        </button>
      </div>
    </>
  );
}
