/**
 * localStorage that never throws, and the one place storage problems are
 * reported. Browsers refuse storage in private windows, with cookies blocked
 * and in some embedded views, and refuse writes when the disk or quota is
 * full. A value that could not be written is kept in memory and read back
 * from there, so the page keeps its settings until it is closed or another
 * tab stores that key.
 */

/**
 * unavailable: the browser stores nothing (localStorage or IndexedDB refused).
 * full: a localStorage write was refused for want of space.
 * words-not-saved: a change to saved words could not be written.
 * phrases-not-saved: a change to saved phrases could not be written.
 * notes-not-saved: a change to notes on words could not be written.
 * blocked: another tab holds an older version of the database open.
 * book-not-kept: a book could not be kept for next time, for want of space.
 */
export type StorageProblem = 'unavailable' | 'full' | 'words-not-saved' | 'phrases-not-saved' | 'notes-not-saved' | 'blocked' | 'book-not-kept';

const reported = new Set<StorageProblem>();
const listeners = new Set<(problem: StorageProblem) => void>();

/** Report a problem; each kind reaches the listeners once per page load. */
export function reportStorageProblem(problem: StorageProblem): void {
  if (reported.has(problem)) return;
  reported.add(problem);
  for (const listener of [...listeners]) listener(problem);
}

/** Hear each problem once; problems reported before the call are passed on at once. */
export function onStorageProblem(listener: (problem: StorageProblem) => void): () => void {
  listeners.add(listener);
  for (const problem of reported) listener(problem);
  return () => {
    listeners.delete(listener);
  };
}

/** Values whose last write failed, by key; they win over what is stored. */
const unsaved = new Map<string, string>();

// Another tab stored a value (null: cleared storage): it replaces this tab's unwritten copy.
try {
  window.addEventListener('storage', (event) => {
    if (event.key === null) unsaved.clear();
    else unsaved.delete(event.key);
  });
} catch {
  // No window to listen on.
}

function isQuotaError(error: unknown): boolean {
  return error instanceof DOMException && (error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED' || error.code === 22);
}

/** The stored string, or null when there is none or storage cannot be read. */
export function readStored(key: string): string | null {
  const kept = unsaved.get(key);
  if (kept !== undefined) return kept;
  try {
    // Reading the property itself throws where cookies are blocked.
    return window.localStorage.getItem(key);
  } catch {
    reportStorageProblem('unavailable');
    return null;
  }
}

/** Store a string; false when it was kept in memory only. */
export function writeStored(key: string, value: string): boolean {
  try {
    window.localStorage.setItem(key, value);
    unsaved.delete(key);
    return true;
  } catch (error) {
    reportStorageProblem(isQuotaError(error) ? 'full' : 'unavailable');
    unsaved.set(key, value);
    return false;
  }
}

/** Whether a storage event's area is localStorage; false where localStorage cannot be reached. */
export function isLocalStorage(area: Storage | null): boolean {
  try {
    return area !== null && area === window.localStorage;
  } catch {
    return false;
  }
}
