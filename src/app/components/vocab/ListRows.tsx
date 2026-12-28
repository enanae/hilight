import type { JSX } from 'preact';
import type { SavedPhrase } from '../../../phrases/store';
import { formatCount } from '../../format';
import { PlacedMessage } from '../PlacedMessage';
import { DayList } from './DayList';
import { emptyMessage, EmptyPlace, phraseEmpty } from './empty-list';
import { IgnoredWords } from './IgnoredWords';
import type { ListPosition } from './list-position';
import { MissingFilter } from './MissingFilter';
import { PanelTapHint } from './PanelTapHint';
import { PhraseList } from './PhraseList';
import type { Scan } from './use-book-scan';
import { ALL_ROWS } from './use-choosing';
import type { useDayStacks } from './use-day-stacks';
import type { ListChoices } from './use-list-choices';
import type { useListScroll } from './use-list-scroll';
import type { ListedRows } from './use-listed-rows';
import type { PhraseListing } from './use-saved-phrases';
import { WordList, type RowProps } from './WordList';

interface Props {
  lang: string;
  bookMode: boolean;
  scan: Scan | null;
  choices: ListChoices;
  listed: ListedRows;
  phrases: PhraseListing;
  position: ListPosition;
  scroll: ReturnType<typeof useListScroll>;
  days: ReturnType<typeof useDayStacks>;
  rowProps: RowProps;
  phraseForm(row: SavedPhrase): string;
  /** The phrase pointed at, by its id. */
  shownPhrase: string | null;
  onOpenPhrase(row: SavedPhrase): void;
  onMore(): void;
  /** Changes what is listed, from its first page. */
  refilter(change: () => void): void;
}

/** The list: the saved phrases, or the words in the order chosen, or why there are none. */
export function ListRows(props: Props): JSX.Element | null {
  const { choices, phrases, refilter } = props;
  if (choices.showingIgnored) return <IgnoredWords key={props.lang} lang={props.lang} search={choices.search} />;
  if (props.listed.pageOnly) return null;
  return (
    <>
      <PlacedMessage place="vocab-row" itemKey={ALL_ROWS} class="vb-row-message vb-all-message" />
      {choices.showingPhrases && (phrases.missingCount > 0 || phrases.missingOnly) && (
        <MissingFilter count={phrases.missingCount} on={phrases.missingOnly !== null} onPick={(on) => refilter(() => phrases.showMissing(on))} />
      )}
      {choices.showingPhrases ? <PhraseRows {...props} /> : <WordRows {...props} />}
    </>
  );
}

function PhraseRows({ lang, bookMode, choices, phrases, phraseForm, shownPhrase, onOpenPhrase }: Props): JSX.Element {
  const missingView = phrases.missingOnly !== null;
  if (phrases.visible.length === 0) {
    return <div class="vb-empty" dir="ltr">{missingView && !phrases.query ? 'Every phrase has a definition.' : phraseEmpty(phrases.saved.length, choices.filter, phrases.query, bookMode)}</div>;
  }
  return <PhraseList phrases={phrases.visible} formOf={phraseForm} language={lang} onOpen={onOpenPhrase} shown={shownPhrase} missingView={missingView} />;
}

function WordRows(props: Props): JSX.Element | null {
  const { listed, position, scroll, days, rowProps, onMore } = props;
  const { view, groups } = listed;
  const { from, limit } = position;
  if (groups.length === 0) return listed.stillSearching ? null : <NoWords {...props} />;
  const lead = view.lead.length;
  return (
    <>
      {/* A click or tap on a row's word marks it, as in the book, while the › opens the row (promise B-036). */}
      <PanelTapHint />
      {lead > 0 && <LeadRows {...props} />}
      {from > lead && (
        <button ref={scroll.showEarlier} type="button" class="btn btn-secondary vb-show-more vb-show-earlier" onClick={scroll.earlier}>
          Show earlier words
        </button>
      )}
      {view.days ? (
        <DayList days={view.days} from={Math.max(0, from - lead)} limit={limit - lead} rowProps={rowProps} dayLine={days.dayLine} atOnce={days.atOnce} />
      ) : (
        <WordList groups={groups.slice(Math.max(lead, from), limit)} {...rowProps} />
      )}
      {groups.length > limit && (
        <button ref={scroll.showMore} type="button" class="btn btn-secondary vb-show-more" dir="ltr" onClick={onMore}>
          Show more ({formatCount(groups.length - limit)} remaining)
        </button>
      )}
    </>
  );
}

/** Words spelled like the search, above those found in its sentences or by a note (R21). */
function LeadRows({ choices, listed, position, rowProps }: Props): JSX.Element {
  const { lead, rows } = listed.view;
  const words = <WordList groups={lead.slice(0, position.limit)} {...rowProps} />;
  if (lead.length === rows.length) return words;
  const search = choices.search.trim();
  return (
    <section class="vt-day vt-found" aria-label={`Words that match “${search}”`}>
      <h3 class="vt-day-head">
        <span class="vt-day-name" dir="ltr">
          Words that match “<bdi>{search}</bdi>”
        </span>
        <span class="vt-day-count">{formatCount(lead.length)}</span>
      </h3>
      {words}
    </section>
  );
}

function NoWords({ bookMode, scan, choices, listed, refilter }: Props): JSX.Element {
  const { filter, setFilter, markedFilter, notesOnly } = choices;
  const { view, words, query } = listed;
  if (view.unmarked > 0) {
    // Nothing marked in this book yet: its words wait behind the underlined "Aa" of the level row (GV1).
    return <div class="vb-empty vt-none-marked" dir="ltr"><EmptyPlace text="You have not marked any words in this book yet." hasBook /></div>;
  }
  return (
    <div class="vb-empty" dir="ltr">
      {emptyMessage(bookMode, scan, words.length, filter, query, bookMode, filter !== 'all' || markedFilter !== null || notesOnly)}
      {/* A search or a level that finds nothing there may find words at the others (round finding; design check,
          17 Dec: a level with no words had no way on): one press widens it. */}
      {filter !== 'all' && words.length > 0 && (
        <button type="button" class="btn btn-secondary vb-search-all" onClick={() => refilter(() => setFilter('all'))}>
          Show all levels
        </button>
      )}
    </div>
  );
}
