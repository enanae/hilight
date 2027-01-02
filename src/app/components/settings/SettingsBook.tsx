/**
 * Settings (shared parts SP2, SP3): four tabs in the bottom band, Reading, Practice, Edits and Data, each a page of
 * grouped rows on cards. A row that opens a page (Page and text, Opening a word, what leaves the device) goes one
 * step in: the tabs give way to "‹ Settings | Close", and Escape or the phone's back come out again. A sideways swipe
 * on a tab's page turns to the next or previous tab, except on the book card, a level's handle, a field or an open
 * menu. On a computer with a book open it is the column beside the book.
 */
import { titleOf as bookTitle } from '../../book-titles';
import type { JSX } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { INNER_PAGES, isTab, takeSettingsPlace, turnedTab, type InnerPage, type SettingsPage, type SettingsTab } from '../../settings-book';
import { deviceNoun } from '../../../device-kind';
import { backOutOfSettings, closeSettings } from '../../state';
import { reader } from '../../book-reader';
import { LevelRing } from '../LevelRing';
import { Modal } from '../Modal';
import { PlaceTabs, type PlaceTab } from '../PlaceTabs';
import { BackupOptionsPage, MovePage, RecentChangesPage, RestorePage } from './BackupPages';
import { DataPage } from './DataPage';
import { FixPage } from './FixPage';
import { KeptFilesPage } from './KeptFilesPage';
import { MarkingPage } from './MarkingPage';
import { PrivacyPage } from './PrivacyPage';
import { OpeningPage } from './OpeningPage';
import { PracticePage } from './PracticePage';
import { ReadingPage } from './ReadingPage';
import { DeleteEverythingPage, ResetPage, resetWordsTitle, ResetWordsPage } from './ResetPages';
import { StoragePage } from './StoragePage';
import { TryOnPage } from './TryOnPage';
import { listenForTurns, type Way } from '../../../swipe-to-turn';
import { PLACE_NAMES } from '../../place-names';

const TABS: readonly PlaceTab<SettingsTab>[] = [
  { id: 'reading', label: 'Reading', icon: 'tab-reading' },
  { id: 'practice', label: PLACE_NAMES.practice, icon: 'practice' },
  { id: 'edits', label: 'Language', icon: 'language' },
  { id: 'data', label: 'Data', icon: 'storage' },
];

/** The title of each inner page; the tabs' pages are all "Settings". */
const INNER_TITLES: Record<InnerPage, () => string> = {
  text: () => 'Page and text',
  opening: () => 'Opening a word',
  marking: () => 'Marking words',
  levels: () => 'Levels and how they look',
  move: () => 'Move to another device',
  restore: () => 'Restore from backup',
  'backup-options': () => 'Backup options',
  storage: () => `Storage on this ${deviceNoun()}`,
  'kept-files': () => 'HiLight and your words',
  privacy: () => 'Privacy',
  changes: () => 'Undo recent changes',
  reset: () => 'Reset or delete',
  'reset-words': resetWordsTitle,
  'delete-everything': () => 'Delete everything',
};

const titleOf = (page: SettingsPage): string => (isTab(page) ? PLACE_NAMES.settings : INNER_TITLES[page]());

/** The pages about the whole of HiLight on this device, where "For all books" would say nothing. */
const ABOUT_DEVICE = new Set<SettingsPage>(['data', 'move', 'restore', 'backup-options', 'storage', 'kept-files', 'changes', 'reset', 'reset-words', 'delete-everything']);

/** Whether `inner` is opened from `outer`. */
const isInside = (inner: SettingsPage, outer: SettingsPage): boolean => !isTab(inner) && INNER_PAGES[inner] === outer;

/** Where a sideways swipe is the element's own (a slide on the book card, a drag, typing). */
const OWN_SWIPES = '.book-card, .level-handle, input, textarea, select, .ink-menu, .level-ring';

export function SettingsBook(): JSX.Element {
  const [place, setPlace] = useState<{ page: SettingsPage; turn: 1 | -1 | 0 }>(() => ({ page: takeSettingsPlace().page, turn: 0 }));
  const body = useRef<HTMLDivElement>(null);
  const page = place.page;
  // Where each page was left, for coming back to it from one step in.
  const leftAt = useRef(new Map<SettingsPage, number>()).current;

  function go(to: SettingsPage): void {
    const turn = isTab(to) && isTab(page) ? (Math.sign(TABS.findIndex((t) => t.id === to) - TABS.findIndex((t) => t.id === page)) as 1 | -1 | 0) : 0;
    if (isInside(to, page)) leftAt.set(page, body.current?.scrollTop ?? 0);
    else if (!isInside(page, to)) leftAt.delete(to);
    setPlace({ page: to, turn });
  }

  // Each page opens at its top, so the tab just pressed stays under the finger; the way back leads to where it was left.
  useLayoutEffect(() => {
    body.current?.scrollTo?.({ top: leftAt.get(page) ?? 0 });
    leftAt.delete(page);
  }, [page]);
  // A page that goes left brings the next one, as a finger turns a page.
  const turnedTo = (way: Way) => (isTab(page) ? turnedTab(page, way === 'left' ? 1 : -1) : null);
  const swiped = useRef({ turnedTo, go });
  swiped.current = { turnedTo, go };
  useLayoutEffect(() => {
    const element = body.current;
    return element
      ? listenForTurns(element, {
          page: () => element.querySelector<HTMLElement>(':scope > .book-page'),
          canTurn: (way) => swiped.current.turnedTo(way) !== null,
          turn(way) {
            const to = swiped.current.turnedTo(way);
            if (to) swiped.current.go(to);
          },
          far: 60,
          // Twice as far sideways as up or down, so that a scroll is never a turn.
          lean: 1 / 2,
          ownSwipes: OWN_SWIPES,
        })
      : undefined;
  }, []);

  return (
    <Modal
      title={titleOf(page)}
      // Data holds "Forget this book's words" and Language holds "This book is in…" and choices kept per language, so
      // "For all books" would promise the wrong scope on either (findings 20-7; B1 promise F-003). Language names the
      // book it is about. The row keeps room for the line on every tab, so the title never moves (design check F4).
      subtitle={page === 'edits' ? reader.book.value ? bookTitle(reader.book.value) : undefined : ABOUT_DEVICE.has(page) ? undefined : 'For all books'}
      class="settings-book"
      place="settings"
      // An inner page is one step in: "‹ Settings" goes back to its tab (round E, CF3), or to the page it was opened from.
      back={isTab(page) ? null : { label: titleOf(INNER_PAGES[page]), onBack: () => go(INNER_PAGES[page]) }}
      bodyRef={body}
      onClose={closeSettings}
      onBackOut={backOutOfSettings}
      footer={isTab(page) ? <PlaceTabs tabs={TABS} chosen={page} onPick={go} label="Settings pages" class="book-tabs" /> : null}
    >
      <div key={page} class={'book-page' + (place.turn === 1 ? ' turn-from-end' : place.turn === -1 ? ' turn-from-start' : '')} data-page={page}>
        {page === 'reading' && <ReadingPage onGo={go} />}
        {page === 'text' && <TryOnPage tab="page" />}
        {page === 'opening' && <OpeningPage />}
        {page === 'marking' && <MarkingPage />}
        {page === 'levels' && <TryOnPage tab="marks" />}
        {page === 'practice' && <PracticePage />}
        {page === 'edits' && <FixPage />}
        {page === 'data' && <DataPage onGo={go} />}
        {page === 'move' && <MovePage />}
        {page === 'restore' && <RestorePage />}
        {page === 'backup-options' && <BackupOptionsPage />}
        {page === 'storage' && <StoragePage onGo={go} />}
        {page === 'kept-files' && <KeptFilesPage />}
        {page === 'privacy' && <PrivacyPage />}
        {page === 'changes' && <RecentChangesPage />}
        {page === 'reset' && <ResetPage onGo={go} />}
        {page === 'reset-words' && <ResetWordsPage onGo={go} />}
        {page === 'delete-everything' && <DeleteEverythingPage onGo={go} />}
      </div>
      <LevelRing />
    </Modal>
  );
}
