import type { JSX } from 'preact';
import { titleOf } from '../../book-titles';
import type { LevelConfig } from '../../../levels/config';
import { progressOf, type PausedRun } from '../../../practice/paused';
import { dueParts, knownToday } from '../../../practice/schedule';
import { BUILT_IN_ID, removeSession } from '../../../practice/sessions';
import { sessionName } from '../../../practice/session-words';
import { sessionSize, sizeAfterTimeAway, sizeCells, type PracticeSize } from '../../../practice/settings';
import { formatCount } from '../../format';
import { languageName } from '../../state';
import { phraseIdOf, scopeOf, type PagesAhead } from '../../warm-up';
import { ListWords } from '../ListWords';
import { NothingSaved } from './NothingSaved';
import { RowWords } from './RowWords';
import { SessionName } from './SessionName';
import { StartChoice, type OwnRow, type Source } from './StartChoice';
import { useFirstCardAhead } from './use-first-card-ahead';
import type { SessionCards } from './use-session-cards';
import type { PracticeItems } from './use-practice-items';

interface Props {
  lang: string;
  config: LevelConfig;
  now: () => number;
  ahead: PagesAhead | null;
  items: PracticeItems;
  /** Whether today is done: this page is then behind "Choose words to practise", without the row of today's words. */
  done: boolean;
  /** The row the reader chose, here or the last time; another is shown when it has nothing to offer now. */
  source: Source;
  onSource(source: Source): void;
  /** A session left halfway, to go on with (R16 P1). */
  paused: PausedRun | null;
  onResume(paused: PausedRun): void;
  /** What the first card of the session chosen waits for is got ready before Start is pressed. */
  getReady: SessionCards['getReady'];
  onStart(source: Source, size: PracticeSize): void;
  /** Open the page to make a session on. */
  onMake(): void;
  onClose(): void;
}

/** What to practise: the start screen's rows with what each holds now, or, with nothing saved, how to begin. */
export function ChooseSession({ lang, config, now, ahead, items, done, source, onSource, paused, onResume, getReady, onStart, onMake, onClose }: Props): JSX.Element {
  const { saved, allPhrases, withPhrases, practisedPhrases, phraseRecords, practisedLevels, lists, sessionOf, itemsOf, missedItems, recordOf, dueCountOf } = items;
  // The warm-up is offered only when the pages ahead have words to practise (GP1); else any of the reader's words.
  const warmUp = itemsOf('ahead');
  const warmUpOffered = ahead !== null && warmUp.length > 0;
  const missed = missedItems();
  const ownGone = (source.startsWith('session:') && sessionOf(source.slice('session:'.length)) === null) || (source.startsWith('list:') && !lists.some((list) => `list:${list.id}` === source));
  const anyItems = itemsOf('any');
  // The first row is named for what it holds, whichever row is chosen.
  const onlyNew = anyItems.length > 0 && dueCountOf(anyItems) === 0;
  // Once today is done, the row of the words due today goes. Words never practised stay, for a reader who wants more.
  const dueRow = !done || onlyNew;
  const phrasesRow = !dueRow && itemsOf('phrases').length > 0;
  const gone = (source === 'ahead' && !warmUpOffered) || (source === 'missed' && missed.length === 0) || ownGone || (source === 'any' && !dueRow) || (source === 'phrases' && !dueRow && !phrasesRow);
  const shownSource = gone ? firstOffered() : source;
  const shownItems = itemsOf(shownSource);
  useFirstCardAhead(shownItems, shownSource === 'ahead' ? ahead?.sectionIndex : undefined, getReady);
  if (saved.length + allPhrases.length === 0 && lists.every((list) => list.items.length === 0)) return <NothingSaved lang={lang} onClose={onClose} />;

  const knewToday = practisedPhrases.filter((p) => knownToday(phraseRecords[p.id], now())).length;
  const oldestDue = shownSource === 'any' ? oldestDueOf(shownItems) : null;
  // The size the start screen shows: a first round of 5 after time away, for the words to practise today (sizeAfterTimeAway).
  const startSize = (): PracticeSize => (shownSource === 'any' ? sizeAfterTimeAway(sessionSize.value, oldestDueOf(itemsOf(shownSource))) : sessionSize.value);

  /** The row chosen when the reader's own choice is not there: the words due, or once today is done the first row with words. */
  function firstOffered(): Source {
    if (dueRow) return 'any';
    const others: Source[] = [...(warmUpOffered ? ['ahead' as const] : []), `session:${BUILT_IN_ID}`, 'missed', 'phrases'];
    return others.find((other) => itemsOf(other).length > 0) ?? 'any';
  }

  /** When the longest-waiting of the due items among `among` fell due. */
  function oldestDueOf(among: readonly string[]): number | null {
    let oldest: number | null = null;
    for (const item of dueParts(among, recordOf, now()).due) {
      const due = recordOf(item)!.due;
      if (oldest === null || due < oldest) oldest = due;
    }
    return oldest;
  }

  /** Why My phrases has nothing to practise (FS4): none saved, all known today, or none at a practised level. */
  function phrasesEmptyReason(): string {
    if (allPhrases.length === 0) return `You have no saved phrases in ${languageName(lang)} yet.`;
    if (knewToday > 0 && knewToday === practisedPhrases.length) return knewToday === 1 ? 'You knew your saved phrase today.' : `You knew all ${formatCount(knewToday)} of your saved phrases today.`;
    return 'Your saved phrases are at levels that are not practised.';
  }

  /** Take a kept session off the start screen (TP6); the start screen goes back to the words due. */
  function removeKept(id: string): void {
    removeSession(lang, id);
    onSource('any');
  }

  const warmUpWords = warmUp.slice(0, sizeCells(warmUp.length, sessionSize.value).count);
  const firstDue = dueRow ? firstWords(anyItems) : [];
  // The same words twice, one row under the other, looked like a mistake (simulated readers, 27 Dec 2026).
  const shownBefore = sameWords(firstDue, warmUp);
  // Enter on the start screen presses Start: StartChoice's useEnterStarts (fix story S13).
  return (
    <StartChoice
      lang={lang}
      source={shownSource}
      onSource={onSource}
      ahead={warmUpOffered && ahead ? { title: titleOf(ahead.book), scope: scopeOf(ahead), words: <RowWords lang={lang} items={warmUpWords} most={WARM_UP_SHOWN} /> } : null}
      afterDone={done}
      dueRow={dueRow}
      phrasesRow={phrasesRow}
      missed={missed.length > 0 ? <RowWords lang={lang} items={missed} most={FIRST_SHOWN} /> : null}
      mixesPhrases={withPhrases && allPhrases.length > 0}
      phrases={{ saved: allPhrases.length, knewToday, reason: source === 'phrases' ? phrasesEmptyReason() : null }}
      available={shownItems.length}
      // Of them, the ones due (the rest never practised): said before Start, and what "All due" takes (R22 lucia-1).
      due={shownSource === 'any' ? dueCountOf(shownItems) : shownItems.length}
      onlyNew={onlyNew}
      firstWords={firstDue.length > 0 && !shownBefore ? <RowWords lang={lang} items={firstDue} most={FIRST_SHOWN} /> : undefined}
      languageName={languageName(lang)}
      oldestDue={oldestDue}
      own={ownRows(lang, config, items, firstDue, done)}
      onMake={practisedLevels.length > 0 ? onMake : undefined}
      onRemove={shownSource.startsWith('session:') && shownSource !== `session:${BUILT_IN_ID}` ? () => removeKept(shownSource.slice('session:'.length)) : null}
      onStart={() => onStart(shownSource, startSize())}
      paused={paused && { ...progressOf(paused), source: paused.source as Source }}
      onResume={() => paused && onResume(paused)}
    />
  );
}

/** A row's first words are shown up to this many. */
const FIRST_SHOWN = 4;

/** The warm-up's row shows the words its button takes, up to this many: three lines on a phone, as many as readers found fine. */
const WARM_UP_SHOWN = 12;

/** The words a row begins with, one more than are shown when there are more. */
const firstWords = (items: readonly string[]): string[] => items.filter((item) => phraseIdOf(item) === null).slice(0, FIRST_SHOWN + 1);

/** Whether two rows show the same first words, in any order. */
const sameWords = (one: readonly string[], other: readonly string[]): boolean => [...one].slice(0, FIRST_SHOWN).sort().join('\n') === [...other].slice(0, FIRST_SHOWN).sort().join('\n');

/**
 * The reader's own rows on the start screen (TP4): the built-in session with its first words, those they kept, then each
 * list. `shownAbove`: the words the first row shows; the same ones twice looked like a mistake (simulated readers, 27 Dec 2026).
 * `onlyWithWords`: once today is done, the built-in session is left out when it has no words.
 */
function ownRows(lang: string, config: LevelConfig, { builtIn, kept, lists, itemsOf }: PracticeItems, shownAbove: readonly string[], onlyWithWords: boolean): OwnRow[] {
  const rows: OwnRow[] = [];
  const first = firstWords(itemsOf(`session:${BUILT_IN_ID}`));
  if (builtIn && (first.length > 0 || !onlyWithWords)) {
    rows.push({
      value: `session:${BUILT_IN_ID}`,
      label: <SessionName pieces={sessionName(builtIn.words, builtIn.first)} config={config} lang={lang} />,
      detail: first.length === 0 || sameWords(first, shownAbove) ? undefined : <RowWords lang={lang} items={first} most={FIRST_SHOWN} />,
    });
  }
  for (const one of kept) rows.push({ value: `session:${one.id}`, label: <SessionName pieces={sessionName(one.words, one.first)} config={config} lang={lang} /> });
  for (const list of lists) rows.push({ value: `list:${list.id}`, label: list.name, detail: <ListWords lang={lang} list={list} /> });
  return rows;
}
