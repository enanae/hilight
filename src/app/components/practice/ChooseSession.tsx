import type { ComponentProps, JSX } from 'preact';
import type { LevelConfig } from '../../../levels/config';
import { progressOf, type PausedRun } from '../../../practice/paused';
import { dueParts, knownToday } from '../../../practice/schedule';
import { BUILT_IN_ID, removeSession } from '../../../practice/sessions';
import { sessionName } from '../../../practice/session-words';
import { sessionSize, sizeAfterTimeAway, type PracticeSize } from '../../../practice/settings';
import { shownForm } from '../../../vocab/shown-forms';
import { stripOf } from '../../chapter-strip';
import { formatCount } from '../../format';
import { languageName } from '../../state';
import { phraseIdOf, readinessOf, scopeOf, type PagesAhead } from '../../warm-up';
import { LevelMark } from '../LevelMark';
import { ListWords } from '../ListWords';
import { NothingSaved } from './NothingSaved';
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
export function ChooseSession({ lang, config, now, ahead, items, source, onSource, paused, onResume, getReady, onStart, onMake, onClose }: Props): JSX.Element {
  const { saved, allPhrases, withPhrases, practisedPhrases, phraseRecords, practisedLevels, lists, sessionOf, itemsOf, missedItems, recordOf, dueCountOf } = items;
  // The warm-up is offered only when the pages ahead have words to practise (GP1); else any of the reader's words.
  const warmUpOffered = ahead !== null && itemsOf('ahead').length > 0;
  const missedOffered = missedItems().length > 0;
  const ownGone = (source.startsWith('session:') && sessionOf(source.slice('session:'.length)) === null) || (source.startsWith('list:') && !lists.some((list) => `list:${list.id}` === source));
  const shownSource: Source = (source === 'ahead' && !warmUpOffered) || (source === 'missed' && !missedOffered) || ownGone ? 'any' : source;
  const shownItems = itemsOf(shownSource);
  useFirstCardAhead(shownItems, shownSource === 'ahead' ? ahead?.sectionIndex : undefined, getReady);
  if (saved.length + allPhrases.length === 0 && lists.every((list) => list.items.length === 0)) return <NothingSaved lang={lang} onClose={onClose} />;

  const knewToday = practisedPhrases.filter((p) => knownToday(phraseRecords[p.id], now())).length;
  const oldestDue = shownSource === 'any' ? oldestDueOf(shownItems) : null;
  // The size the start screen shows: a first round of 5 after time away, for Words due today (sizeAfterTimeAway).
  const startSize = (): PracticeSize => (shownSource === 'any' ? sizeAfterTimeAway(sessionSize.value, oldestDueOf(itemsOf(shownSource))) : sessionSize.value);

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

  // The first row is named for what it holds, whichever row is chosen.
  const anyItems = shownSource === 'any' ? shownItems : items.itemsOf('any');
  // Enter on the start screen presses Start: StartChoice's useEnterStarts (fix story S13).
  return (
    <StartChoice
      lang={lang}
      source={shownSource}
      onSource={onSource}
      ahead={warmUpOffered && ahead ? aheadSummary(ahead, config, now()) : null}
      missed={missedOffered}
      mixesPhrases={withPhrases && allPhrases.length > 0}
      phrases={{ saved: allPhrases.length, knewToday, reason: source === 'phrases' ? phrasesEmptyReason() : null }}
      available={shownItems.length}
      // Of them, the ones due (the rest never practised): said before Start, and what "All due" takes (R22 lucia-1).
      due={shownSource === 'any' ? dueCountOf(shownItems) : shownItems.length}
      onlyNew={anyItems.length > 0 && dueCountOf(anyItems) === 0}
      languageName={languageName(lang)}
      oldestDue={oldestDue}
      own={ownRows(lang, config, items)}
      onMake={practisedLevels.length > 0 ? onMake : undefined}
      onRemove={shownSource.startsWith('session:') && shownSource !== `session:${BUILT_IN_ID}` ? () => removeKept(shownSource.slice('session:'.length)) : null}
      onStart={() => onStart(shownSource, startSize())}
      paused={paused && { ...progressOf(paused), source: paused.source as Source }}
      onResume={() => paused && onResume(paused)}
    />
  );
}

/** The reader's own rows on the start screen (TP4): the built-in session with its first words, those they kept, then each list. */
function ownRows(lang: string, config: LevelConfig, { builtIn, kept, lists, itemsOf, levelOfWord }: PracticeItems): OwnRow[] {
  const rows: OwnRow[] = [];
  if (builtIn) {
    const first = itemsOf(`session:${BUILT_IN_ID}`).filter((item) => phraseIdOf(item) === null);
    rows.push({
      value: `session:${BUILT_IN_ID}`,
      label: <SessionName pieces={sessionName(builtIn.words, builtIn.first)} config={config} lang={lang} />,
      // Its first four words in their highlight, so the reader sees what it will give (TP5).
      detail:
        first.length > 0 ? (
          <span class="practice-source-samples book-lang" lang={lang} aria-hidden="true">
            {first.slice(0, 4).map((word) => (
              <LevelMark key={word} level={levelOfWord(word)}>
                {shownForm(lang, word)}
              </LevelMark>
            ))}
            {first.length > 4 && <span class="practice-source-more">…</span>}
          </span>
        ) : undefined,
    });
  }
  for (const one of kept) rows.push({ value: `session:${one.id}`, label: <SessionName pieces={sessionName(one.words, one.first)} config={config} lang={lang} /> });
  for (const list of lists) rows.push({ value: `list:${list.id}`, label: list.name, detail: <ListWords lang={lang} list={list} /> });
  return rows;
}

/** The warm-up choice on the start screen: the book, which pages, and what the reader knows there. */
function aheadSummary(ahead: PagesAhead, config: LevelConfig, now: number): ComponentProps<typeof StartChoice>['ahead'] {
  return { title: ahead.book.title, scope: scopeOf(ahead), readiness: readinessOf(ahead, config, now), strip: stripOf(ahead.book, ahead.sectionIndex) };
}
