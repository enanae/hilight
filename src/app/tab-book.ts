/**
 * The book each tab opens again when its page is loaded again, by the reader or by a phone that had closed the tab while
 * another was in front. The device keeps one answer for all tabs, the book opened last in any of them, for a new tab;
 * until 25 Dec 2026 a tab with a Korean book came back with the Japanese one opened in the next tab. Kept in
 * sessionStorage, which is each tab's own and stays with it for as long as the tab is there.
 */
const TAB_BOOK_KEY = 'hilight-tab-book';

/** The title of the tab's book and its id on the shelf once it is kept there; both null when the reader closed it. */
export interface TabBook {
  title: string | null;
  id: string | null;
}

const isTextOrNull = (value: unknown): value is string | null => value === null || typeof value === 'string';

/** What this tab had open; null in a tab where no book was opened or closed yet. */
export function tabBook(): TabBook | null {
  try {
    const kept = JSON.parse(sessionStorage.getItem(TAB_BOOK_KEY) ?? 'null') as Partial<TabBook> | null;
    return kept && isTextOrNull(kept.title) && isTextOrNull(kept.id) ? { title: kept.title, id: kept.id } : null;
  } catch {
    return null;
  }
}

export function noteTabBook(book: TabBook): void {
  try {
    sessionStorage.setItem(TAB_BOOK_KEY, JSON.stringify(book));
  } catch {
    // Storage cannot be reached: the tab opens the device's last book, as a new one does.
  }
}
