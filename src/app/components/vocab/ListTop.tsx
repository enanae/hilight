import type { ComponentChildren, JSX, RefObject } from 'preact';
import type { LevelConfig } from '../../../levels/config';
import type { ListOrder } from '../../../vocab/list-view';
import { deleteList, renameList } from '../../../vocab/word-lists';
import { ActionMenu, type MenuAction } from '../ActionMenu';
import { Icon } from '../Icon';
import { ListEditLine } from './ListFilter';
import { ListNotices } from './ListNotices';
import { levelTotal } from './LevelTotal';
import { MARKED_SAID } from './marked-filter';
import { searchedOrFiltered } from './search-hint';
import { PractiseRow } from './PractiseRow';
import { ChooseBar } from './TopBars';
import type { Choosing } from './use-choosing';
import type { ListChoices } from './use-list-choices';
import type { ListedRows } from './use-listed-rows';
import type { PhraseListing } from './use-saved-phrases';
import { PLACE_NAMES } from '../../place-names';

/** The orders offered: Most frequent only with a book open (VT3, VT12); phrases are not counted in a book. */
const ORDER_NAMES: Record<ListOrder, string> = { recent: 'Recent', frequent: 'Most frequent', az: 'A to Z' };

interface TitleRowProps {
  /** A page lies over the list. */
  covered: boolean;
  menuActions: readonly MenuAction[];
  /** Where Search and ⋯ fade in once the search has scrolled away; null where the search stays in sight. */
  shortcuts: RefObject<HTMLSpanElement | null> | null;
  onGoToSearch(): void;
  /** Words / Phrases, where they stand beside the title. */
  kindRow: ComponentChildren;
}

/** The title row. It stands above the list, not in it, so that the list's scroll bar begins under it. */
export function ListTitleRow({ covered, menuActions, shortcuts, onGoToSearch, kindRow }: TitleRowProps): JSX.Element {
  return (
    <div class="vocab-header frame-head vt-bar">
      <h2 id="vocab-panel-title" class={'panel-title frame-title'} tabIndex={-1}>
        {PLACE_NAMES.vocabulary}
      </h2>
      {/* Once the search field has scrolled under the title row, Search (and Choose) fade in where room was kept. */}
      {shortcuts && (
        <span ref={shortcuts} class="vt-shortcuts" style={{ opacity: 0, visibility: 'hidden' }} inert={covered}>
          <ActionMenu name="More" actions={menuActions} class="vt-fold-more" />
          <button
            type="button"
            class="btn btn-secondary btn-small vt-search-shortcut"
            aria-label="Search"
            title="Search"
            onClick={onGoToSearch}
          >
            <Icon name="search" size={18} />
          </button>
        </span>
      )}
      {kindRow}
    </div>
  );
}

interface Props {
  lang: string;
  config: LevelConfig;
  bookMode: boolean;
  choices: ListChoices;
  listed: ListedRows;
  phrases: PhraseListing;
  choosing: Choosing;
  /** A page lies over the list. */
  covered: boolean;
  /** The search and the share line, where they stand at the top. */
  searchRow: ComponentChildren;
  shareLine: ComponentChildren;
  /** "Reading through the book…", where the share line does not say it. */
  reading: string;
  /** Changes what is listed, from its first page. */
  refilter(change: () => void): void;
}

/** The bar under the title row (search, share line, order), or the choose bar; wherever it sits above the list it scrolls with it. */
export function ListTop({ lang, config, bookMode, choices, listed, phrases, choosing, covered, searchRow, shareLine, reading, refilter }: Props): JSX.Element {
  const { showingPhrases, setKind, search, filter, setFilter, order, setOrder, jumping, markedFilter, setMarkedFilter, notesOnly, setNotesOnly, shownList, setListShown, listEdit, setListEdit, everyBook, setEveryBook } = choices;
  const { closing, view, groups, wordCount } = listed;
  const { chosen, setChosen, reviewing } = choosing;
  const chooseAll = () => setChosen(new Set(groups.map((group) => group.key)));
  const orders: ListOrder[] = bookMode && !showingPhrases ? ['recent', 'frequent', 'az'] : ['recent', 'az'];
  const practiseRow = <PractiseRow lang={lang} config={config} choices={choices} closing={closing} words={groups} phrases={phrases.visible} />;
  return (
    <>
      {chosen && (
        <ChooseBar
          count={chosen.size}
          reviewing={reviewing}
          covered={covered}
          onSelectAll={chooseAll}
          onCancel={() => setChosen(null)}
        />
      )}
      <div class="vt-top vt-bar" inert={covered} hidden={chosen !== null}>
        {searchRow}
        {/* On a phone held sideways the share stands here, and under it the button would be out of sight. */}
        {shareLine && practiseRow}
        {shareLine}
        {/* While A to Z goes where the search says, the order stays in sight, so the list reads as whole, not filtered. */}
        {(!search || jumping) && (
          <div class="joined-row icon-cells one-line-names vt-orders" role="group" aria-label="Order">
            {orders.map((value) => (
              <button key={value} type="button" aria-pressed={order === value} onClick={() => order !== value && refilter(() => setOrder(value))}>
                {ORDER_NAMES[value]}
              </button>
            ))}
          </div>
        )}
        {!shareLine && practiseRow}
        <ListNotices
          config={config}
          lang={lang}
          what={showingPhrases ? 'phrases' : 'words'}
          shown={groups.length}
          markedSaid={markedFilter === null ? null : MARKED_SAID[markedFilter]}
          notesOnly={notesOnly}
          level={filter === 'all' ? null : filter}
          levelCount={() => (filter === 'all' ? 0 : showingPhrases ? levelTotal(config, phrases.saved, filter) : (wordCount.byLevel.get(filter) ?? 0))}
          // With a book open and nothing typed, the list under the total is this book's words at the level: said apart.
          inBook={bookMode && !showingPhrases && !searchedOrFiltered(choices) && filter !== 'all' ? (view.counts.get(filter) ?? 0) : null}
          // A to Z going to the word (jumping) lists every word: nothing "matches", so nothing is said about matches.
          phrasesFound={jumping ? 0 : phrases.found}
          search={jumping ? '' : search}
          bySentence={view.bySentence}
          frequentFromHere={order === 'frequent'}
          reading={reading}
          onMoveAll={groups.length > 0 && chosen === null ? chooseAll : null}
          onShowAllMarked={() => refilter(() => setMarkedFilter(null))}
          onShowAllNotes={() => refilter(() => setNotesOnly(false))}
          listName={showingPhrases ? null : (shownList?.name ?? null)}
          onShowAllList={() => refilter(() => (setListShown(null), setListEdit(null)))}
          everyBook={everyBook}
          onEveryBook={(every) => refilter(() => setEveryBook(every))}
          onShowAllLevels={() => refilter(() => setFilter('all'))}
          onShowPhrases={() => refilter(() => setKind('phrases'))}
        />
        {shownList && listEdit && !showingPhrases && (
          <ListEditLine
            key={`${shownList.id}-${listEdit}`}
            list={shownList}
            edit={listEdit}
            onRename={(name) => (renameList(lang, shownList.id, name), setListEdit(null))}
            onDelete={() => refilter(() => (deleteList(lang, shownList.id), setListShown(null), setListEdit(null)))}
            onCancel={() => setListEdit(null)}
          />
        )}
      </div>
    </>
  );
}
