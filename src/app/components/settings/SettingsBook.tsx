/**
 * Settings as a book (story S1): a contents page and four parts, turned
 * between with five tabs along the bottom edge (Contents, Try on, Study, Fix,
 * Data), each with its part's colour line; the open page's tab is the page's
 * own paper and joined to it. A sideways swipe on a page turns to the next or
 * previous one, except on the book card, a level's handle, a field or an open
 * menu. The frame's title names the open part, "Settings" on the contents
 * page; on a part, "‹ Settings" beside Close goes back to the contents page
 * (round E). On a computer with a book open it is the column beside the book.
 */
import type { JSX } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { SETTINGS_PAGES, takeSettingsPlace, turnedPage, type SettingsPage, type SettingsPlace, type TryTab } from '../../settings-book';
import { closeSettings } from '../../state';
import { LevelRing } from '../LevelRing';
import { Modal } from '../Modal';
import { ContentsPage, PART_NAMES } from './ContentsPage';
import { DataPage } from './DataPage';
import { FixPage } from './FixPage';
import { StudyPage } from './StudyPage';
import { TryOnPage } from './TryOnPage';

const TAB_NAMES: Record<SettingsPage, string> = { contents: 'Overview', try: 'Try on', study: 'Study', fix: 'Fix', data: 'Data' };
/** A finger that moves this far sideways, and twice as far sideways as up or down, turns the page. */
const SWIPE_PX = 60;
/** Where a sideways swipe is the element's own (a slide on the book card, a drag, typing). */
const OWN_SWIPES = '.book-card, .level-handle, input, textarea, select, .ink-menu, .level-ring';

export function SettingsBook(): JSX.Element {
  const [place, setPlace] = useState<SettingsPlace & { tab: TryTab; turn: 1 | -1 | 0 }>(() => {
    const opened = takeSettingsPlace();
    return { page: opened.page, tab: opened.tab ?? 'page', turn: 0 };
  });
  const body = useRef<HTMLDivElement>(null);
  const page = place.page;

  function go(to: SettingsPlace): void {
    const turn = Math.sign(SETTINGS_PAGES.indexOf(to.page) - SETTINGS_PAGES.indexOf(page)) as 1 | -1 | 0;
    setPlace({ page: to.page, tab: to.tab ?? place.tab, turn });
  }

  // A page, and each tab of Try on, opens at its top. The pinned book card and tabs sit at the top either way, so the
  // tab just pressed stays under the finger.
  useLayoutEffect(() => body.current?.scrollTo?.({ top: 0 }), [page, place.tab]);
  useSwipeToTurn(body, (by) => {
    const to = turnedPage(page, by);
    if (to) go({ page: to });
  });

  return (
    <Modal
      title={page === 'contents' ? 'Settings' : PART_NAMES[page]}
      class="settings-book"
      place="settings"
      // A part is one step in: "‹ Settings" goes back to the contents page (round E, CF3).
      back={page === 'contents' ? null : { label: 'Settings', onBack: () => go({ page: 'contents' }) }}
      bodyRef={body}
      onClose={closeSettings}
      footer={<BookTabs page={page} onGo={(to) => go({ page: to })} />}
    >
      <div key={page} class={'book-page' + (place.turn === 1 ? ' book-page-next' : place.turn === -1 ? ' book-page-back' : '')} data-page={page}>
        {page === 'contents' && <ContentsPage onGo={go} />}
        {page === 'try' && <TryOnPage tab={place.tab} onTab={(tab) => setPlace({ ...place, tab, turn: 0 })} />}
        {page === 'study' && <StudyPage />}
        {page === 'fix' && <FixPage />}
        {page === 'data' && <DataPage />}
        <p class="book-folio" aria-hidden="true">
          {SETTINGS_PAGES.indexOf(page) + 1}
        </p>
      </div>
      <LevelRing />
    </Modal>
  );
}

/** The five tabs along the bottom edge; they never move, whatever page is open. */
function BookTabs({ page, onGo }: { page: SettingsPage; onGo(page: SettingsPage): void }): JSX.Element {
  return (
    <nav class="book-tabs" aria-label="Settings pages">
      {SETTINGS_PAGES.map((name) => (
        <button key={name} type="button" class="book-tab" data-part={name} aria-current={page === name ? 'page' : undefined} onClick={() => onGo(name)}>
          <span class="book-tab-line" aria-hidden="true" />
          {TAB_NAMES[name]}
        </button>
      ))}
    </nav>
  );
}

/** A finger's sideways swipe across the page: `turn(1)` to the left (the next page), `turn(-1)` to the right. */
function useSwipeToTurn(body: { current: HTMLElement | null }, turn: (by: 1 | -1) => void): void {
  const turnRef = useRef(turn);
  turnRef.current = turn;
  useLayoutEffect(() => {
    const element = body.current;
    if (!element) return;
    let start: { id: number; x: number; y: number } | null = null;
    const onDown = (event: PointerEvent) => {
      const own = event.target instanceof Element && event.target.closest(OWN_SWIPES);
      start = event.pointerType === 'touch' && !own ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null;
    };
    const onUp = (event: PointerEvent) => {
      if (!start || start.id !== event.pointerId) return;
      const dx = event.clientX - start.x;
      const dy = event.clientY - start.y;
      start = null;
      if (Math.abs(dx) >= SWIPE_PX && Math.abs(dx) > 2 * Math.abs(dy)) turnRef.current(dx < 0 ? 1 : -1);
    };
    const onCancel = () => void (start = null);
    element.addEventListener('pointerdown', onDown);
    element.addEventListener('pointerup', onUp);
    element.addEventListener('pointercancel', onCancel);
    return () => {
      element.removeEventListener('pointerdown', onDown);
      element.removeEventListener('pointerup', onUp);
      element.removeEventListener('pointercancel', onCancel);
    };
  }, []);
}
