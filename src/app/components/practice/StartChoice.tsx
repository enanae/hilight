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
import { PickOne } from '../PickOne';
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Readiness } from '../../../practice/ahead';
import { SESSION_SIZES, sessionSize } from '../../../practice/settings';
import { formatCount, startLabel } from '../../format';
import { languageName } from '../../state';
import { ReasonLine } from './ReasonLine';
import { PracticeSentence } from '../settings/StudyPage';
import { KnownShareBar } from './KnownShareBar';
import { chapterPlace } from '../../chapter-place';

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
  /** A session left halfway, to go on with (R16 P1): how many of its items were answered, out of how many. */
  paused?: { done: number; total: number; source: Source } | null;
  onResume?(): void;
}

export function StartChoice({ lang, source, onSource, ahead, phrases, available, onStart, paused = null, onResume }: Props): JSX.Element {
  const size = sessionSize.value;
  const any = source === 'any' || source === 'phrases';
  const unit = source === 'phrases' ? 'phrases' : 'words';
  const verb = source === 'ahead' ? 'Warm up' : 'Start';
  const [settingsOpen, setSettingsOpen] = useState(false);
  useEnterStarts(available > 0, onStart);
  return (
    <>
      {paused && (
        // A button, not a choice in the row below: it takes the reader into the session (pick-one rows never do).
        <button type="button" class="btn-secondary practice-resume" onClick={onResume}>
          <span class="practice-resume-name">Go on where you stopped</span>
          <span class="practice-resume-detail">
            {formatCount(paused.done)} of {formatCount(paused.total)} {paused.source === 'phrases' ? 'phrases' : 'words'} done
          </span>
        </button>
      )}
      <PickOne
        label="What to practise"
        column
        class="practice-sources"
        value={any ? 'any' : 'ahead'}
        onChange={onSource}
        options={[
          ...(ahead
            ? [
                {
                  value: 'ahead' as const,
                  class: 'practice-source',
                  labelClass: 'practice-source-name',
                  label: 'Warm up for the next pages',
                  detail: (
                    <>
                      <span class="practice-source-where">
                        {ahead.title} · {whereAhead(ahead.scope)}
                      </span>
                      <KnownShareBar readiness={ahead.readiness} />
                    </>
                  ),
                },
              ]
            : []),
          {
            value: 'any' as const,
            class: 'practice-source',
            labelClass: 'practice-source-name',
            label: <>Any of my {languageName(lang)} words</>,
            detail: <span class="practice-source-detail">Most overdue first</span>,
          },
        ]}
      />
      {any && (
        <PickOne
          label="Session"
          class="practice-type"
          value={source}
          onChange={onSource}
          // Plain names under "Any of my … words", not a second name for the vocabulary (R18 Q8).
          options={[
            { value: 'any', label: 'Words' },
            { value: 'phrases', label: 'Phrases' },
          ]}
        />
      )}
      {source === 'phrases' && phrases.saved > 0 && available > 0 && (
        <p class="practice-note">{phrases.saved === 1 ? 'You have 1 saved phrase.' : `You have ${formatCount(phrases.saved)} saved phrases.`}</p>
      )}
      <div class="practice-size">
        <p class="practice-size-label" id="practice-size-label">
          How many {unit}?
        </p>
        <PickOne labelledBy="practice-size-label" value={size} onChange={(n) => (sessionSize.value = n)} options={SESSION_SIZES.map((n) => ({ value: n, label: n }))} />
      </div>
      {available > 0 && available < size && (
        // Why the start button names fewer than the size picked (R17: five of twelve readers were puzzled), without a
        // separate count of what is due (design rule 2).
        <p class="practice-note" role="status">
          This session is shorter because fewer {unit} are due now.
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
 * Where the warm-up's pages are, after the book's title (story GT1): the next chapter's name ("Capítulo III"), or the
 * rest of the chapter being read as "next 3 pages", counted as Contents counts them.
 */
function whereAhead(scope: string): string {
  if (scope.startsWith('in ')) return scope.slice(3);
  const left = Math.round(chapterPlace().facts?.pagesLeft ?? 0);
  return left > 1 ? `next ${formatCount(left)} pages` : left === 1 ? 'next page' : 'next pages';
}
