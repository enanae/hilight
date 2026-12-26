/**
 * The book each tab opens again when its page is loaded again, by the reader or by a phone that had closed the tab while
 * another was in front. The device keeps one answer for all tabs, the book opened last in any of them, for a new tab;
 * until 25 Dec 2026 a tab with a Korean book came back with the Japanese one opened in the next tab.
 *
 * Kept in the two places a page has for its tab alone, since each is lost in one browser when the page's process is
 * ended and the page loaded again (26 Dec 2026): Safari on the iPhone empties sessionStorage, and Chrome the state of
 * the history entry.
 */
const TAB_BOOK_KEY = 'hilight-tab-book';

/** The title of the tab's book and its id on the shelf once it is kept there; both null when the reader closed it. */
export interface TabBook {
  title: string | null;
  id: string | null;
}

const isTextOrNull = (value: unknown): value is string | null => value === null || typeof value === 'string';

function asTabBook(value: unknown): TabBook | null {
  const kept = value as Partial<TabBook> | null | undefined;
  return kept && isTextOrNull(kept.title) && isTextOrNull(kept.id) ? { title: kept.title, id: kept.id } : null;
}

/** What this tab had open; null in a tab where no book was opened or closed yet. */
export function tabBook(): TabBook | null {
  return inSession() ?? asTabBook((history.state as { [TAB_BOOK_KEY]?: unknown } | null)?.[TAB_BOOK_KEY]);
}

function inSession(): TabBook | null {
  try {
    return asTabBook(JSON.parse(sessionStorage.getItem(TAB_BOOK_KEY) ?? 'null'));
  } catch {
    return null;
  }
}

/** What was noted last: an entry gone back to holds what was open when it was left. */
let latest: TabBook | null = null;

/** Keep `book` as the tab's own; null forgets it, and the tab opens the device's last book, as a new one does. */
export function noteTabBook(book: TabBook | null): void {
  latest = book;
  try {
    sessionStorage.setItem(TAB_BOOK_KEY, JSON.stringify(book));
  } catch {
    // Storage cannot be reached: the history entry has it.
  }
  writeToEntry();
  window.addEventListener('popstate', writeToEntry);
}

function writeToEntry(): void {
  try {
    history.replaceState({ ...(history.state as object | null), [TAB_BOOK_KEY]: latest }, '');
  } catch {
    // Safari refuses many changes in a short time: the entry keeps what it held.
  }
}
