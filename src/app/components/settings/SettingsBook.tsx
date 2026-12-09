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
import { keepSwipeFromScrolling, sidewaysOrScroll } from '../../sideways-swipe';
import { closeSettings } from '../../state';
import { LevelRing } from '../LevelRing';
import { Modal } from '../Modal';
import { PlaceTabs, type PlaceTab } from '../PlaceTabs';
import { DataPage, PrivacyPage } from './DataPage';
import { FixPage } from './FixPage';
import { ReadingPage } from './ReadingPage';
import { StudyPage } from './StudyPage';
import { TryOnPage } from './TryOnPage';

const TABS: readonly PlaceTab<SettingsTab>[] = [
  { id: 'reading', label: 'Reading', icon: 'tab-reading' },
  { id: 'study', label: 'Study', icon: 'tab-study' },
  { id: 'edits', label: 'Language', icon: 'language' },
  { id: 'data', label: 'Data', icon: 'copies' },
];

/** The title of each inner page; the tabs' pages are all "Settings". */
const INNER_TITLES = { text: 'Text', levels: 'Levels and how they look', privacy: 'Privacy' } as const;

/** A finger that moves this far sideways, and twice as far sideways as up or down, turns the page. */
const SWIPE_PX = 60;
/** Where a sideways swipe is the element's own (a slide on the book card, a drag, typing). */
const OWN_SWIPES = '.book-card, .level-handle, input, textarea, select, .ink-menu, .level-ring';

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
  useSwipeToTurn(body, (by) => {
    const to = isTab(page) ? turnedTab(page, by) : null;
    if (to) go(to);
  });

  return (
    <Modal
      title={isTab(page) ? 'Settings' : INNER_TITLES[page]}
      // Data holds "Forget this book's words", so "For all books" would promise the wrong scope there (findings 20-7).
      subtitle={page === 'data' ? undefined : 'For all books'}
      class="settings-book"
      place="settings"
      // An inner page is one step in: "‹ Settings" goes back to its tab (round E, CF3).
      back={isTab(page) ? null : { label: 'Settings', onBack: () => go(tab) }}
      bodyRef={body}
      onClose={closeSettings}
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

/**
 * A finger's sideways swipe across the page: `turn(1)` to the left (the next page), `turn(-1)` to the right. Its first
 * few pixels decide (sideways-swipe.ts): up or down is the page's scroll, sideways is the swipe's, and the page does
 * not scroll under it from then on.
 */
function useSwipeToTurn(body: { current: HTMLElement | null }, turn: (by: 1 | -1) => void): void {
  const turnRef = useRef(turn);
  turnRef.current = turn;
  useLayoutEffect(() => {
    const element = body.current;
    if (!element) return;
    let start: { id: number; x: number; y: number; sideways: boolean } | null = null;
    const onDown = (event: PointerEvent) => {
      const own = event.target instanceof Element && event.target.closest(OWN_SWIPES);
      start = event.pointerType === 'touch' && !own ? { id: event.pointerId, x: event.clientX, y: event.clientY, sideways: false } : null;
    };
    const onMove = (event: PointerEvent) => {
      if (!start || start.id !== event.pointerId || start.sideways) return;
      // A turn wants a clearly sideways move (twice as far sideways as up or down), so that a scroll is never one.
      const kind = sidewaysOrScroll(event.clientX - start.x, event.clientY - start.y, 1 / 2);
      if (kind === 'scroll') start = null;
      else if (kind === 'sideways') start.sideways = true;
    };
    const onUp = (event: PointerEvent) => {
      if (!start || start.id !== event.pointerId) return;
      const dx = event.clientX - start.x;
      const dy = event.clientY - start.y;
      start = null;
      if (Math.abs(dx) >= SWIPE_PX && Math.abs(dx) > 2 * Math.abs(dy)) turnRef.current(dx < 0 ? 1 : -1);
    };
    const onCancel = () => void (start = null);
    const unhold = keepSwipeFromScrolling(element, () => start?.sideways === true);
    element.addEventListener('pointerdown', onDown);
    element.addEventListener('pointermove', onMove);
    element.addEventListener('pointerup', onUp);
    element.addEventListener('pointercancel', onCancel);
    return () => {
      unhold();
      element.removeEventListener('pointerdown', onDown);
      element.removeEventListener('pointermove', onMove);
      element.removeEventListener('pointerup', onUp);
      element.removeEventListener('pointercancel', onCancel);
    };
  }, []);
}
