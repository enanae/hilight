/**
 * The start of a session from the menu (stories P2 and P6, R21 D): what to practise, as a pick-one list of rows with a
 * tick on the chosen one: the words due today (most overdue first), a warm-up for the next pages of the open book
 * (with how much of them the reader knows, drawn), and the words the reader often misses (drawn as three missed dots,
 * not said); then how many, 5, 12, 20 or "All due", the same row for every source; and a start button that names the
 * session with the number it will give (story M8), and no button when there is nothing: the line above it says why
 * (a greyed Start added nothing, edge paths, rare 6). The warm-up is offered only when those pages have words to
 * practise (guidelines round GP1), and the often-missed words only when there are some. Numbers as large as the
 * words waiting are greyed out, so the row agrees with the button (GP2); with nothing to practise, the rows that
 * choose words are not shown. The cell says "All due", not "All 34" (design rule 2); how many are due, and how many
 * were never practised, is said in a line above the row (R22 lucia-1), and "All due" takes only the due ones. "My phrases", the saved phrases alone, is reached from the words due
 * and says how many there are, or why it has nothing (fix story FS4). "Practice settings" folds out the practice
 * choices of Settings' Practice page here (pattern B8), so the reader never leaves the session being set up.
 */
import { Icon } from '../Icon';
import { PickOne } from '../PickOne';
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Readiness } from '../../../practice/ahead';
import { AWAY_MS, pickSize, sessionSize, sizePickedAt, sizeAfterTimeAway, sizeCells, type PracticeSize } from '../../../practice/settings';
import { formatCount, startLabel } from '../../format';
import { ReasonLine } from '../ReasonLine';
import { PracticeSentence } from '../settings/PracticePage';
import { KnownShareBar } from './KnownShareBar';
import type { Strip } from '../../chapter-strip';
import { PracticeDot } from './PracticeDot';

export type Source = 'ahead' | 'any' | 'missed' | 'phrases' | `session:${string}` | `list:${string}`;

/** One of the reader's own rows under the thin line (TP4): a session (built in or kept) or one of their lists. */
export interface OwnRow {
  value: Source;
  label: ComponentChildren;
  detail?: ComponentChildren;
}

interface Props {
  lang: string;
  source: Source;
  onSource(source: Source): void;
  /** The pages ahead in the open book, and how much of them the reader knows; null when they have nothing to practise. */
  ahead: { title: string; scope: string; readiness: Readiness; strip?: Strip | null } | null;
  /** Whether the reader has words they often miss (R21 D): the row is offered only then. */
  missed: boolean;
  /**
   * How many phrases the language has saved, how many of them the reader knew today (not practised again today), and
   * why My phrases has nothing to practise, when chosen and empty.
   */
  phrases: { saved: number; knewToday?: number; reason: string | null };
  /** Whether the first choice mixes saved phrases in with the words (phrases practised, and some saved). */
  mixesPhrases?: boolean;
  /** How many items the chosen source has now. */
  available: number;
  /** How many of them are due, for Words due today (the rest were never practised); all of them for the other sources. */
  due?: number;
  /** Whether none of the words are due and all were never practised: the first row then says so (a returning simulated reader, 25 Dec 2026). */
  onlyNew?: boolean;
  /** The language's name, said in the due line, so a reader of two languages sees which one this is (R22 hana-4). */
  languageName?: string;
  /** When the longest-waiting due word fell due: said when that was weeks ago, after time away (R22 hana-4). */
  oldestDue?: number | null;
  /** The reader's own rows under the thin line: the sessions, the built-in one first, then each list (TP4). */
  own?: readonly OwnRow[];
  /** Make a session (TP6): opens its page. */
  onMake?(): void;
  /** Take the chosen session off the start screen; null when the chosen row is not a kept session. */
  onRemove?: (() => void) | null;
  onStart(): void;
  /** A session left halfway, to go on with (R16 P1): how many of its items were answered, out of how many. */
  paused?: { done: number; total: number; source: Source } | null;
  onResume?(): void;
}

export function StartChoice({ source, onSource, ahead, missed, phrases, mixesPhrases = false, available, due = available, onlyNew = false, languageName = '', oldestDue = null, own = [], onMake, onRemove = null, onStart, paused = null, onResume }: Props): JSX.Element {
  const any = source === 'any' || source === 'phrases';
  const unit = source === 'phrases' ? 'phrases' : source === 'any' && mixesPhrases ? 'words and phrases' : 'words';
  const verb = source === 'ahead' ? 'Warm up' : 'Start';
  const [settingsOpen, setSettingsOpen] = useState(false);
  // After time away, Words due today starts on a round of 5 (sizeAfterTimeAway); read the signal so a pick redraws.
  void sizePickedAt.value;
  const size = source === 'any' ? sizeAfterTimeAway(sessionSize.value, oldestDue) : sessionSize.value;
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
        value={any ? 'any' : source}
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
                      {/* A long title gives way, never the pages: they agree with the bottom bar and Contents (R21 walkthrough 2). */}
                      <span class="practice-source-where">
                        <span class="practice-source-title">{ahead.title}</span>
                        <span class="practice-source-pages"> · {whereAhead(ahead.scope)}</span>
                      </span>
                      <KnownShareBar readiness={ahead.readiness} strip={ahead.strip ?? null} />
                    </>
                  ),
                },
              ]
            : []),
          {
            value: 'any' as const,
            class: 'practice-source',
            labelClass: 'practice-source-name',
            // With phrases practised, the phrases due come too (B2 leftover: phrases were counted as "words").
            label: anyName(onlyNew, mixesPhrases),
            detail: (
              <>
                <span class="practice-source-detail">{onlyNew ? 'No words are due today.' : 'Most overdue first'}</span>
              </>
            ),
          },
          ...(missed
            ? [
                {
                  value: 'missed' as const,
                  class: 'practice-source',
                  labelClass: 'practice-source-name',
                  label: 'Words you often miss',
                  // Three missed dots, as a session draws a miss, in place of a sentence (R21 D, M1).
                  detail: (
                    <>
                      <span class="practice-source-dots" aria-hidden="true">
                        <PracticeDot state="missed" />
                        <PracticeDot state="missed" />
                        <PracticeDot state="missed" />
                      </span>
                    </>
                  ),
                },
              ]
            : []),
          // The reader's own sessions and lists, under a thin line (TP4).
          ...own.map((row, i) => ({
            value: row.value,
            class: i === 0 ? 'practice-source practice-source-own practice-source-own-first' : 'practice-source practice-source-own',
            labelClass: 'practice-source-name',
            label: row.label,
            detail: row.detail,
          })),
        ]}
      />
      {(onMake || onRemove) && (
        <div class="practice-own-actions">
          {onMake && (
            <button type="button" class="btn-secondary practice-make" onClick={onMake}>
              + Make a session
            </button>
          )}
          {onRemove && (
            <button type="button" class="btn-secondary practice-remove" onClick={onRemove}>
              Remove this session
            </button>
          )}
        </div>
      )}
      {any && (available > 0 || phrases.saved > 0) && (
        <PickOne
          label="Session"
          class="practice-type one-line-names"
          value={source}
          onChange={onSource}
          // Plain names under "Words due today", not a second name for the vocabulary (R18 Q8).
          options={[
            // Named for what it holds: with phrases practised, the words due bring the phrases due too (B1, C-034).
            { value: 'any', label: mixesPhrases ? 'Words and phrases' : 'Words' },
            { value: 'phrases', label: 'Phrases' },
          ]}
        />
      )}
      {source === 'phrases' && phrases.saved > 0 && available > 0 && <p class="practice-note">{phrasesText(phrases.saved, available, languageName, phrases.knewToday ?? 0)}</p>}
      {available > 0 && <SizeRow unit={unit} available={available} due={due} size={size} />}
      <button type="button" class="btn-secondary practice-settings-link" aria-expanded={settingsOpen} aria-controls="practice-settings" onClick={() => setSettingsOpen(!settingsOpen)}>
        Practice settings
        <Icon name="chevron-down" size={16} />
      </button>
      {settingsOpen && (
        <div id="practice-settings" class="practice-settings">
          <PracticeSentence />
        </div>
      )}
      <ReasonLine reason={available === 0 ? emptyReason(source, phrases.reason) : null} />
      {available > 0 && (
        <div class="practice-actions">
          <button type="button" class="btn-primary practice-start" onClick={onStart}>
            {startLabel(verb, sizeCells(available, size, due).count, unit)}
          </button>
        </div>
      )}
    </>
  );
}

/** What a session holds, as the size row names it. */
type Unit = 'words' | 'phrases' | 'words and phrases';

/** The first row's name: the words due today, or, with none due, the words never practised. */
function anyName(onlyNew: boolean, withPhrases: boolean): string {
  if (onlyNew) return withPhrases ? 'New words and phrases to practise' : 'New words to practise';
  return withPhrases ? 'Words due today, with phrases' : 'Words due today';
}

/** How many words? 5, 12, 20 or All due, the numbers as large as the words waiting greyed out (GP2). */
function SizeRow({ unit, available, due, size }: { unit: Unit; available: number; due: number; size: PracticeSize }): JSX.Element {
  const { cells, chosen } = sizeCells(available, size, due);
  return (
    <div class="practice-size">
      <p class="practice-size-label" id="practice-size-label">
        How many {unit}?
      </p>
      <PickOne<PracticeSize>
        labelledBy="practice-size-label"
        value={chosen}
        onChange={(n) => pickSize(n)}
        options={cells.map((cell) => ({ value: cell.size, label: cell.size === 'all' ? 'All' : cell.size, disabled: cell.dimmed }))}
      />
      {/* Why some numbers are greyed out (R23 margit-9: "5, 12, 20" were taken for missing, with no reason given). */}
      {/* For phrases, the line above the row already says how many can be practised, and why (nina-12). */}
      {unit !== 'phrases' && cells.some((cell) => cell.size !== 'all' && cell.dimmed) && <p class="practice-size-note">{fewerThan(available, unit)}</p>}
    </div>
  );
}

/** Why the larger numbers are greyed out: "There are only 4 words to practise." */
export function fewerThan(available: number, unit: Unit): string {
  const noun = available !== 1 ? unit : unit === 'words and phrases' ? 'word or phrase' : unit.slice(0, -1);
  return `There ${available === 1 ? 'is' : 'are'} only ${formatCount(available)} ${noun} to practise.`;
}

/**
 * How many words are due, said before Start (R22 lucia-1, graham-4, hana-4: "All due" said nothing until it was
 * pressed, and then counted the words never practised too): "101 words are due. There are also 450 words you have not practised yet."
 */
export function dueText(due: number, fresh: number, language = '', oldestDue: number | null = null, now = Date.now()): string {
  // The language named with the words ("240 Norwegian words are due"): Practice looks the same in every language (R22 hana-4).
  const kind = language ? `${language} ` : '';
  const words = (n: number) => `${formatCount(n)} ${kind}${n === 1 ? 'word' : 'words'}`;
  const dueLine = due === 0 ? `No ${kind}words are due.` : `${words(due)} ${due === 1 ? 'is' : 'are'} due.${waitedSince(due, oldestDue, now)}`;
  if (fresh === 0) return dueLine;
  return `${dueLine} There ${fresh === 1 ? 'is' : 'are'}${due === 0 ? '' : ' also'} ${words(fresh)} you have not practised yet.`;
}

/**
 * The line over My phrases' sizes (R23 nina-12): the language named, as the words' line names it, and when fewer can
 * be practised than are saved, how many and why, so that the sizes greyed out above as many have a reason in view.
 * "7 of your 16 saved French phrases can be practised now. 8 are at levels that are not practised, and you knew 1 today."
 */
export function phrasesText(saved: number, available: number, language = '', knewToday = 0): string {
  const kind = language ? `${language} ` : '';
  if (available >= saved) return saved === 1 ? `You have 1 saved ${kind}phrase.` : `You have ${formatCount(saved)} saved ${kind}phrases.`;
  const head = `${formatCount(available)} of your ${formatCount(saved)} saved ${kind}phrases can be practised now.`;
  const known = Math.min(knewToday, saved - available);
  const aside = saved - available - known;
  const atLevels = aside === 0 ? '' : `${formatCount(aside)} ${aside === 1 ? 'is at a level that is' : 'are at levels that are'} not practised`;
  const today = known === 0 ? '' : `you knew ${formatCount(known)} today`;
  const why = [atLevels, today].filter(Boolean).join(', and ');
  return why ? `${head} ${why[0]!.toUpperCase()}${why.slice(1)}.` : head;
}

/** How long a word has been due, after time away: two weeks or more ("Some have been due since 12 September."). */
function waitedSince(due: number, oldestDue: number | null, now: number): string {
  if (oldestDue === null || now - oldestDue < AWAY_MS) return '';
  const date = new Date(oldestDue);
  const day = date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(date.getFullYear() === new Date(now).getFullYear() ? {} : { year: 'numeric' }) });
  return ` ${due === 1 ? 'It has' : 'Some have'} been due since ${day}.`;
}

/**
 * Why there is no Start (story RT3, round B S4), in one short line that agrees with the choice above it: My phrases,
 * or any of the reader's words. A warm-up with nothing to practise is not offered at all (GP1).
 */
function emptyReason(source: Source, phrases: string | null): string {
  if (source === 'phrases') return phrases ?? 'No phrases to practise right now.';
  if (source === 'missed') return 'No words you often miss right now.';
  if (source.startsWith('list:')) return 'No words on this list to practise right now.';
  if (source.startsWith('session:')) return 'No words for this session right now.';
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
 * pages of the chapter being read that it takes, "next 3 pages" (scopeOf in warm-up.ts: the reader's pages the span
 * fills, as Contents counts them).
 */
function whereAhead(scope: string): string {
  if (scope.startsWith('in ')) return scope.slice(3);
  return scope.replace(/^on the /u, '');
}
