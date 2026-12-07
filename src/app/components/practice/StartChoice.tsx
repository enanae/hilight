/**
 * The start of a session from the menu (stories P2 and P6): two large
 * choices, a warm-up for the next pages of the open book (with how much of
 * them the reader knows, in words) and any of the reader's words; how many words, 6, 12
 * or 20; and a start button that names the session with the number it will
 * give: the size chosen, or fewer when fewer are waiting, and no number when
 * there is nothing (story M8). No separate count of words due is shown (design rule 2). "My phrases", the saved
 * phrases alone, is reached from "Any of my words" and says how many there
 * are, or why it has nothing (fix story FS4). "Practice settings" folds out
 * the practice choices of Settings' Study page here (pattern B8), so the
 * reader never leaves the session being set up.
 */
import { Icon } from '../Icon';
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Readiness } from '../../../practice/ahead';
import { SESSION_SIZES, sessionSize } from '../../../practice/settings';
import { formatCount, startLabel } from '../../format';
import { languageName, levels } from '../../state';
import { ReasonLine } from './ReasonLine';
import { PracticeSentence } from '../settings/StudyPage';
import { knownLevelThere } from '../../warm-up';
import { knownThere } from '../../../practice/ahead';
import { withMiddleLine } from '../../known-words';
import { offPath } from '../../level-order';
import { percentOf, percentText } from '../../percent';

export type Source = 'ahead' | 'any' | 'phrases';

interface Props {
  lang: string;
  source: Source;
  onSource(source: Source): void;
  /** The pages ahead in the open book, and how much of them the reader knows; null without a book (or at its end). */
  ahead: { title: string; scope: string; readiness: Readiness; emptyReason: 'none saved' | 'practised' } | null;
  /** How many phrases the language has saved, and why My phrases has nothing to practise, when chosen and empty. */
  phrases: { saved: number; reason: string | null };
  /** How many items the chosen source has now (only whether there are any is said). */
  available: number;
  onStart(): void;
}

export function StartChoice({ lang, source, onSource, ahead, phrases, available, onStart }: Props): JSX.Element {
  const size = sessionSize.value;
  const any = source === 'any' || source === 'phrases';
  const unit = source === 'phrases' ? 'phrases' : 'words';
  const verb = source === 'ahead' ? 'Warm up' : 'Start';
  const [settingsOpen, setSettingsOpen] = useState(false);
  useEnterStarts(available > 0, onStart);
  return (
    <>
      <div class="joined-row joined-column practice-sources" role="group" aria-label="What to practise">
        {ahead && (
          <button type="button" class="practice-source" aria-pressed={source === 'ahead'} onClick={() => onSource('ahead')}>
            <span class="practice-source-name cell-label">Warm up for the next pages</span>
            <span class="practice-source-detail">
              {ahead.title}. {readinessSentence(ahead.scope, percentText(knownLevelThere(ahead.readiness)))}
              {percentOf(knownThere(ahead.readiness)) !== percentOf(knownLevelThere(ahead.readiness)) &&
                withMiddleLine(levels.value, offPath.value, percentText(knownThere(ahead.readiness))) !== null &&
                ` ${withMiddleLine(levels.value, offPath.value, percentText(knownThere(ahead.readiness)))}`}
            </span>
          </button>
        )}
        <button type="button" class="practice-source" aria-pressed={any} onClick={() => onSource('any')}>
          <span class="practice-source-name cell-label">Any of my {languageName(lang)} words</span>
          <span class="practice-source-detail">The ones that have waited longest, from every book.</span>
        </button>
      </div>
      {any && (
        <div class="joined-row practice-type" role="group" aria-label="Session">
          {(
            [
              // Plain names under "Any of my … words", not a second name for the vocabulary (R18 Q8).
              ['any', 'Words'],
              ['phrases', 'Phrases'],
            ] as const
          ).map(([value, label]) => (
            <button type="button" key={value} class={source === value ? 'active' : undefined} aria-pressed={source === value} onClick={() => onSource(value)}>
              <span class="cell-label">{label}</span>
            </button>
          ))}
        </div>
      )}
      {source === 'phrases' && phrases.saved > 0 && available > 0 && (
        <p class="practice-note">{phrases.saved === 1 ? 'You have 1 saved phrase.' : `You have ${formatCount(phrases.saved)} saved phrases.`}</p>
      )}
      <div class="practice-size">
        <p class="practice-size-label" id="practice-size-label">
          How many {unit}?
        </p>
        <div class="joined-row" role="group" aria-labelledby="practice-size-label">
          {SESSION_SIZES.map((n) => (
            <button type="button" key={n} class={size === n ? 'active' : undefined} aria-pressed={size === n} onClick={() => (sessionSize.value = n)}>
              <span class="cell-label">{n}</span>
            </button>
          ))}
        </div>
      </div>
      {available > 0 && available < size && (
        // Why the start button names fewer than the size picked (R17: five of twelve readers were puzzled), without a
        // separate count of what is due (design rule 2).
        <p class="practice-note" role="status">
          This one is shorter: not as many {unit} need practice now.
        </p>
      )}
      {available === 0 && source === 'ahead' && ahead && (
        <button type="button" class="btn-secondary practice-any" onClick={() => onSource('any')}>
          Practise any of my {languageName(lang)} words
        </button>
      )}
      <button type="button" class="btn-secondary practice-settings-link" aria-expanded={settingsOpen} aria-controls="practice-settings" onClick={() => setSettingsOpen(!settingsOpen)}>
        Practice settings
        <Icon name="chevron-down" size={16} />
      </button>
      {settingsOpen && (
        <div id="practice-settings" class="practice-settings">
          <PracticeSentence />
        </div>
      )}
      <ReasonLine reason={available === 0 ? emptyReason(source, ahead?.emptyReason ?? null, phrases.reason) : null} />
      <div class="practice-actions">
        <button type="button" class="btn-primary practice-start" disabled={available === 0} onClick={onStart}>
          {startLabel(verb, Math.min(size, available), unit)}
        </button>
      </div>
    </>
  );
}

/**
 * Why Start is greyed out (story RT3, round B S4), in one short line that agrees with the choice above it: the
 * warm-up's pages, My phrases, or any of the reader's words.
 */
function emptyReason(source: Source, warmUp: 'none saved' | 'practised' | null, phrases: string | null): string {
  if (source === 'phrases') return phrases ?? 'No phrases to practise right now.';
  if (source === 'ahead' && warmUp === 'none saved') return 'None of your saved words are on those pages yet.';
  if (source === 'ahead') return 'You have practised every saved word on those pages lately.';
  return 'Nothing to practise right now.';
}

/**
 * Enter on the start screen presses Start, also while the focus is still on the close button where the dialog put
 * it (fix story S13). Once Tab has moved the focus, the focused control keeps its own Enter.
 */
function useEnterStarts(canStart: boolean, onStart: () => void): void {
  const tabbed = useRef(false);
  useEffect(() => {
    if (!canStart) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Tab') tabbed.current = true;
      if (event.key !== 'Enter' || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      const target = event.target as Element | null;
      if (target?.closest('input, select, textarea')) return;
      if (tabbed.current && target?.closest('button, a')) return;
      event.preventDefault();
      onStart();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  });
}

/**
 * "Capítulo III: you know 64% of its text." (story PG2), from the warm-up's scope ("in Capítulo III", or "on the next
 * pages", which says "The next pages: you know 64% of their text.").
 */
export function readinessSentence(scope: string, percent: string): string {
  if (scope.startsWith('in ')) return `${scope.slice(3).replace(/[.:;,]+$/u, '')}: you know ${percent} of its text.`;
  return `The next pages: you know ${percent} of their text.`;
}
