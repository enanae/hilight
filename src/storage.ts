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

/** Report a problem; each kind reaches the listeners once, until saving works again (see retrySaving). */
export function reportStorageProblem(problem: StorageProblem): void {
  if (UNSAVED.has(problem)) keepRetrying();
  if (reported.has(problem)) return;
  reported.add(problem);
  for (const listener of [...listeners]) listener(problem);
}

/** Whether any storage problem was reported since the page loaded (a second warning then waits, story M7). */
export function storageProblemReported(): boolean {
  return reported.size > 0;
}

// ─── Saving again once there is room (safety epic, S5) ───────────────

/** The problems that leave changes waiting in memory. */
const UNSAVED = new Set<StorageProblem>(['words-not-saved', 'phrases-not-saved', 'notes-not-saved']);
/** How often waiting changes are tried again while any wait. */
export const RETRY_SAVING_MS = 20_000;

/** Each store's retry: writes what waits, and resolves to whether nothing waits any more. */
const retries = new Set<() => Promise<boolean>>();
const recoveredListeners = new Set<() => void>();
let retryTimer: ReturnType<typeof setInterval> | null = null;

/** Register a store's retry; returns a function that removes it. */
export function onRetrySaving(retry: () => Promise<boolean>): () => void {
  retries.add(retry);
  return () => {
    retries.delete(retry);
  };
}

/** Hear when every change that waited for room has been stored. */
export function onSavingRecovered(listener: () => void): () => void {
  recoveredListeners.add(listener);
  return () => {
    recoveredListeners.delete(listener);
  };
}

function keepRetrying(): void {
  if (retryTimer !== null) return;
  retryTimer = setInterval(() => void retrySaving(), RETRY_SAVING_MS);
  // Also as the page goes away: the last chance to store what waits.
  try {
    document.addEventListener('visibilitychange', retryWhenHidden);
  } catch {
    // No document.
  }
}

function retryWhenHidden(): void {
  if (document.visibilityState === 'hidden') void retrySaving();
}

/**
 * Try every store's waiting changes again. When none waits any more, the
 * retries stop, the problems may be reported again, and the listeners hear
 * that saving works again.
 */
export function retrySaving(): Promise<void> {
  if (retryTimer === null) return Promise.resolve();
  retrying ??= retryAll().finally(() => (retrying = null));
  return retrying;
}

let retrying: Promise<void> | null = null;

/** A store's write went through: while changes wait elsewhere, there may be room for them now too. */
export function storedOnce(): void {
  if (retryTimer !== null && retrying === null) void retrySaving();
}

async function retryAll(): Promise<void> {
  const done = await Promise.all([...retries].map((retry) => retry().catch(() => false)));
  if (!done.every(Boolean) || retryTimer === null) return;
  clearInterval(retryTimer);
  retryTimer = null;
  try {
    document.removeEventListener('visibilitychange', retryWhenHidden);
  } catch {
    // No document.
  }
  for (const problem of UNSAVED) reported.delete(problem);
  for (const listener of [...recoveredListeners]) listener();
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
