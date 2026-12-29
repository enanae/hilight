/**
 * The start of a session from the menu (stories P2 and P6, R21 D): what to practise, as a pick-one list of rows with a
 * tick on the chosen one: a warm-up for the next pages of the open book, the words to practise today, and the words the
 * reader often misses. Each shows its words, and the warm-up the very ones its button takes: until 27 Dec 2026 it drew how
 * much of the pages is known, and 6 of 12 simulated readers took "0%" for their own score. Once today is done, Practice
 * opens on another page (StartWhenDone.tsx), and this one is behind a button there. Then how many, 5, 12, 20 or "All due", the same row for every source; and a start button that names the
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
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { pickSize, sessionSize, sizePickedAt, sizeAfterTimeAway, sizeCells, type PracticeSize } from '../../../practice/settings';
import { firstChoice } from '../../focus';
import { formatCount, startLabel } from '../../format';
import { ReasonLine } from '../ReasonLine';
import { PracticeSentence } from '../settings/PracticePage';
import { holdUnderFinger } from '../../keep-under-finger';
import { FrameSlot } from '../frame/FrameSlot';
import { useEnterStarts } from './use-enter-starts';

/** The button to the page where the reader says which words, in which order and how many (TP6), and that page's name. */
export const CHOOSE_WORDS = 'Choose words to practise';

export type Source = 'ahead' | 'any' | 'missed' | 'phrases' | `session:${string}` | `list:${string}`;

/** One of the reader's own rows under the thin line (TP4): a session (built in or kept) or one of their lists. */
export interface OwnRow {
  value: Source;
  label: ComponentChildren;
  detail?: ComponentChildren;
}

/** That button: "Choose words" before Close on a phone, else on the page with its whole name. */
export function ChooseWords({ onPress }: { onPress(): void }): JSX.Element {
  const button = (words: string) => (
    <button type="button" class="btn btn-secondary practice-make" aria-label={CHOOSE_WORDS} onClick={onPress}>
      {words}
    </button>
  );
  return (
    <FrameSlot name="last-start" inPlace={button(CHOOSE_WORDS)}>
      {button('Choose words')}
    </FrameSlot>
  );
}

interface Props {
  lang: string;
  source: Source;
  onSource(source: Source): void;
  /** The pages ahead in the open book, and the words the warm-up takes; null when they have nothing to practise. */
  ahead: { title: string; scope: string; words: ComponentChildren } | null;
  /** Whether this is the page behind "Choose words to practise", once today is done. */
  afterDone?: boolean;
  /** Whether the words due today have a row, and, when they have none, whether the saved phrases have one of their own. */
  dueRow?: boolean;
  phrasesRow?: boolean;
  /** The first of the words the reader often misses (R21 D); null with none, and the row is not offered. */
  missed: ComponentChildren | null;
  /**
   * How many phrases the language has saved, how many of them the reader knew today (not practised again today), and
   * why My phrases has nothing to practise, when chosen and empty.
   */
  phrases: { saved: number; knewToday?: number; reason: string | null };
  /** Whether the first choice mixes saved phrases in with the words (phrases practised, and some saved). */
  mixesPhrases?: boolean;
  /** How many items the chosen source has now. */
  available: number;
  /** How many of them are due, for the words to practise today (the rest were never practised); all of them for the other sources. */
  due?: number;
  /** Whether none of the words are due and all were never practised: the first row then says so (a returning simulated reader, 25 Dec 2026). */
  onlyNew?: boolean;
  /** The first words of that row. */
  firstWords?: ComponentChildren;
  /** The language's name, said in the due line, so a reader of two languages sees which one this is (R22 hana-4). */
  languageName?: string;
  /** When the longest-waiting due word fell due: said when that was weeks ago, after time away (R22 hana-4). */
  oldestDue?: number | null;
  /** The reader's own rows under the thin line: the sessions, the built-in one first, then each list (TP4). */
  own?: readonly OwnRow[];
  /** Choose words to practise (TP6): opens its page. */
  onMake?(): void;
  /** Take the chosen session off the start screen; null when the chosen row is not a kept session. */
  onRemove?: (() => void) | null;
  onStart(): void;
  /** A session left halfway, to go on with (R16 P1): how many of its items were answered, out of how many. */
  paused?: { done: number; total: number; source: Source } | null;
  onResume?(): void;
}

export function StartChoice({ source, onSource, ahead, missed, phrases, mixesPhrases = false, available, due = available, onlyNew = false, firstWords, afterDone = false, dueRow = true, phrasesRow = false, languageName = '', oldestDue = null, own = [], onMake, onRemove = null, onStart, paused = null, onResume }: Props): JSX.Element {
  const any = source === 'any' || source === 'phrases';
  const unit = source === 'phrases' ? 'phrases' : source === 'any' && mixesPhrases ? 'words and phrases' : 'words';
  const verb = source === 'ahead' ? 'Warm up' : 'Start';
  const [settingsOpen, setSettingsOpen] = useState(false);
  // After time away, the words to practise today start on a round of 5 (sizeAfterTimeAway); read the signal so a pick redraws.
  void sizePickedAt.value;
  const size = source === 'any' ? sizeAfterTimeAway(sessionSize.value, oldestDue) : sessionSize.value;
  const hasRows = ahead !== null || dueRow || phrasesRow || missed !== null || own.length > 0;
  useEnterStarts(available > 0, onStart);
  const chosen = any && dueRow ? 'any' : source;
  // The warm-up is read a moment after Practice opens and is then the choice: the ring goes with it, since Enter starts it.
  useLayoutEffect(() => {
    const row = document.activeElement?.closest('.practice-sources');
    if (row) firstChoice(row)?.focus({ preventScroll: true });
  }, [chosen]);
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
      {hasRows && <PickOne
        label="What to practise"
        column
        class="practice-sources"
        value={chosen}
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
                      {ahead.words}
                    </>
                  ),
                },
              ]
            : []),
          // With phrases practised, the phrases due come too (B2 leftover: phrases were counted as "words").
          ...(dueRow ? [{ value: 'any' as const, class: 'practice-source', labelClass: 'practice-source-name', label: anyName(onlyNew, mixesPhrases), detail: firstWords }] : []),
          ...(phrasesRow ? [{ value: 'phrases' as const, class: 'practice-source', labelClass: 'practice-source-name', label: 'Phrases' }] : []),
          ...(missed
            ? [
                {
                  value: 'missed' as const,
                  class: 'practice-source',
                  labelClass: 'practice-source-name',
                  label: 'Words you often miss',
                  detail: missed,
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
      />}
      {(onMake || onRemove) && (
        <div class="practice-own-actions">
          {onMake && !afterDone && <ChooseWords onPress={onMake} />}
          {onMake && afterDone && (
            <button type="button" class="btn-secondary practice-make" onClick={onMake}>
              Choose a level or a list
            </button>
          )}
          {onRemove && (
            <button type="button" class="btn-secondary practice-remove" onClick={onRemove}>
              Remove this session
            </button>
          )}
        </div>
      )}
      {any && dueRow && (available > 0 || phrases.saved > 0) && (
        <PickOne
          label="Session"
          class="practice-type one-line-names"
          value={source}
          onChange={onSource}
          // Plain names under "Words to practise today", not a second name for the vocabulary (R18 Q8).
          options={[
            // Named for what it holds: with phrases practised, the words due bring the phrases due too (B1, C-034).
            { value: 'any', label: mixesPhrases ? 'Words and phrases' : 'Words' },
            { value: 'phrases', label: 'Phrases' },
          ]}
        />
      )}
      {source === 'phrases' && phrases.saved > 0 && available > 0 && <p class="practice-note">{phrasesText(phrases.saved, available, languageName, phrases.knewToday ?? 0)}</p>}
      {available > 0 && <SizeRow unit={unit} available={available} due={due} size={size} which={source !== 'any' ? 'chosen' : onlyNew ? 'new' : 'today'} />}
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
        <div class="practice-actions practice-start-actions">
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

/** The first row's name: the words to practise today, or, with none due, the words never practised. */
function anyName(onlyNew: boolean, withPhrases: boolean): string {
  return `${withPhrases ? 'Words and phrases' : 'Words'} ${onlyNew ? 'not practised yet' : 'to practise today'}`;
}

/** How many words? 5, 12, 20 or All due, the numbers as large as the words waiting greyed out (GP2). */
function SizeRow({ unit, available, due, size, which }: { unit: Unit; available: number; due: number; size: PracticeSize; which: Waiting }): JSX.Element {
  const { cells, chosen } = sizeCells(available, size, due);
  const row = useRef<HTMLDivElement>(null);
  /** More of the warm-up's words, or fewer, above this row: it stays under the finger. */
  function pick(n: PracticeSize): void {
    const page = row.current?.closest<HTMLElement>('.modal-body');
    if (row.current && page) holdUnderFinger(row.current, page);
    pickSize(n);
  }
  return (
    <div ref={row} class="practice-size">
      <p class="practice-size-label" id="practice-size-label">
        How many {unit}?
      </p>
      <PickOne<PracticeSize>
        labelledBy="practice-size-label"
        value={chosen}
        onChange={pick}
        options={cells.map((cell) => ({ value: cell.size, label: cell.size === 'all' ? 'All' : cell.size, disabled: cell.dimmed }))}
      />
      {/* Why some numbers are greyed out (R23 margit-9: "5, 12, 20" were taken for missing, with no reason given). */}
      {/* For phrases, the line above the row already says how many can be practised, and why (nina-12). */}
      {unit !== 'phrases' && cells.some((cell) => cell.size !== 'all' && cell.dimmed) && <p class="practice-size-note">{fewerThan(available, unit, which)}</p>}
    </div>
  );
}

/**
 * Which words the sizes count, for the line under them: those due with the day's new ones (new-words.ts), when more may
 * come on another day; those never practised, with none due; or all of a row the reader chose.
 */
type Waiting = 'today' | 'new' | 'chosen';
const WAITING: Readonly<Record<Waiting, string>> = { today: 'to practise today', new: 'that you have not practised yet', chosen: 'to practise' };

/**
 * Why the larger numbers are greyed out: "There are only 4 words to practise today." With none due it says that the words
 * are those not practised yet: "There are only 2 words to practise" was untrue while Vocabulary offered to practise nine
 * (heuristic walkthrough, 28 Dec 2026).
 */
export function fewerThan(available: number, unit: Unit, which: Waiting = 'chosen'): string {
  const noun = available !== 1 ? unit : unit === 'words and phrases' ? 'word or phrase' : unit.slice(0, -1);
  return `There ${available === 1 ? 'is' : 'are'} only ${formatCount(available)} ${noun} ${WAITING[which]}.`;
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
 * Where the warm-up's pages are, after the book's title (story GT1): the next chapter's name ("Capítulo III"), or the
 * pages of the chapter being read that it takes, "next 3 pages" (scopeOf in warm-up.ts: the reader's pages the span
 * fills, as Contents counts them).
 */
function whereAhead(scope: string): string {
  if (scope.startsWith('in ')) return scope.slice(3);
  return scope.replace(/^on the /u, '');
}
