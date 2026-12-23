/**
 * Settings (shared parts SP2, SP3): four tabs in the bottom band, Reading, Study, Edits and Data, each a page of
 * grouped rows on cards. A row that opens a page (Text, Levels and how they look, what leaves the device) goes one
 * step in: the tabs give way to "‹ Settings | Close", and Escape or the phone's back come out again. A sideways swipe
 * on a tab's page turns to the next or previous tab, except on the book card, a level's handle, a field or an open
 * menu. On a computer with a book open it is the column beside the book.
 */
import type { JSX } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { isTab, tabOf, takeSettingsPlace, turnedTab, type SettingsPage, type SettingsTab } from '../../settings-book';
import { backOutOfSettings, closeSettings } from '../../state';
import { reader } from '../../book-reader';
import { LevelRing } from '../LevelRing';
import { Modal } from '../Modal';
import { PlaceTabs, type PlaceTab } from '../PlaceTabs';
import { DataPage, PrivacyPage } from './DataPage';
import { FixPage } from './FixPage';
import { ReadingPage } from './ReadingPage';
import { StudyPage } from './StudyPage';
import { TryOnPage } from './TryOnPage';
import { useSwipeToTurn } from './use-swipe-to-turn';

const TABS: readonly PlaceTab<SettingsTab>[] = [
  { id: 'reading', label: 'Reading', icon: 'tab-reading' },
  { id: 'study', label: 'Study', icon: 'tab-study' },
  { id: 'edits', label: 'Language', icon: 'language' },
  { id: 'data', label: 'Data', icon: 'copies' },
];

/** The title of each inner page; the tabs' pages are all "Settings". */
const INNER_TITLES = { text: 'Text', levels: 'Levels and how they look', privacy: 'Privacy' } as const;

export function SettingsBook(): JSX.Element {
  const [place, setPlace] = useState<{ page: SettingsPage; turn: 1 | -1 | 0 }>(() => ({ page: takeSettingsPlace().page, turn: 0 }));
  const body = useRef<HTMLDivElement>(null);
  const page = place.page;
  const tab = tabOf(page);

  function go(to: SettingsPage): void {
    const turn = isTab(to) && isTab(page) ? (Math.sign(TABS.findIndex((t) => t.id === to) - TABS.findIndex((t) => t.id === page)) as 1 | -1 | 0) : 0;
    setPlace({ page: to, turn });
  }

  // Each page opens at its top, so the tab just pressed stays under the finger.
  useLayoutEffect(() => body.current?.scrollTo?.({ top: 0 }), [page]);
  const turnedTo = (by: 1 | -1) => (isTab(page) ? turnedTab(page, by) : null);
  useSwipeToTurn(
    body,
    (by) => turnedTo(by) !== null,
    (by) => {
      const to = turnedTo(by);
      if (to) go(to);
    },
  );

  return (
    <Modal
      title={isTab(page) ? 'Settings' : INNER_TITLES[page]}
      // Data holds "Forget this book's words" and Language holds "This book is in…" and choices kept per language, so
      // "For all books" would promise the wrong scope on either (findings 20-7; B1 promise F-003). Language names the
      // book it is about. The row keeps room for the line on every tab, so the title never moves (design check F4).
      subtitle={page === 'edits' ? reader.book.value?.title : page === 'data' ? undefined : 'For all books'}
      class="settings-book"
      place="settings"
      // An inner page is one step in: "‹ Settings" goes back to its tab (round E, CF3).
      back={isTab(page) ? null : { label: 'Settings', onBack: () => go(tab) }}
      bodyRef={body}
      onClose={closeSettings}
      onBackOut={backOutOfSettings}
      footer={isTab(page) ? <PlaceTabs tabs={TABS} chosen={tab} onPick={go} label="Settings pages" class="book-tabs" /> : null}
    >
      <div key={page} class={'book-page' + (place.turn === 1 ? ' turn-from-end' : place.turn === -1 ? ' turn-from-start' : '')} data-page={page}>
        {page === 'reading' && <ReadingPage onGo={go} />}
        {page === 'text' && <TryOnPage tab="page" />}
        {page === 'levels' && <TryOnPage tab="marks" />}
        {page === 'study' && <StudyPage />}
        {page === 'edits' && <FixPage />}
        {page === 'data' && <DataPage onGo={go} />}
        {page === 'privacy' && <PrivacyPage />}
      </div>
      <LevelRing />
    </Modal>
  );
}
