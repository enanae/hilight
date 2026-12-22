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
 * practice-not-saved, diary-not-saved, place-not-saved, settings-not-saved:
 *   likewise for practice records, the reading diary, the place in a book and
 *   settings (see saveFailed, the one way a store says a write failed).
 * blocked: another tab holds an older version of the database open.
 * book-not-kept: a book could not be kept for next time, for want of space.
 */
export type StorageProblem = 'unavailable' | 'full' | `${SavedThing}-not-saved` | 'blocked' | 'book-not-kept';

/** What a write that failed was about, named to the reader (state.ts, unsavedMessage). */
export type SavedThing = 'words' | 'phrases' | 'notes' | 'practice' | 'diary' | 'place' | 'settings';
export const SAVED_THINGS: readonly SavedThing[] = ['words', 'phrases', 'notes', 'practice', 'diary', 'place', 'settings'];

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
const UNSAVED = new Set<StorageProblem>(SAVED_THINGS.map((thing) => `${thing}-not-saved` as const));

/** Whether the last failed write failed for want of space (rather than storage refused for another reason). */
let lastFailureFull = false;

/** Whether the device's storage is full, as far as the last failed write tells. */
export function storageFull(): boolean {
  return lastFailureFull;
}

/**
 * The one way a store says a write failed (R22 mats-1): the change stays in the store's memory, to be written by its
 * retry (onRetrySaving) once there is room, and to go into a backup made meanwhile; the reader is told at once, in
 * the place they are, what was not saved and what to do (state.ts). `error` tells whether the device is full.
 */
export function saveFailed(thing: SavedThing, error?: unknown): void {
  if (isQuotaError(error)) lastFailureFull = true;
  // Safari drops a page's database connection when the phone puts the page away, and every write on the old connection
  // fails from then on (Ane's iPhone, 15 Dec: reading log and place "not saved"). Open the databases afresh and write
  // again at once; only if that fails too is the reader told.
  if (isLostConnection(error) && !reconnected.has(thing)) {
    reconnected.add(thing);
    connectionLost();
    keepRetrying();
    setTimeout(() => void retrySaving(), 0);
    return;
  }
  reportStorageProblem(`${thing}-not-saved`);
}

/** The things written again on a fresh connection since saving last worked: a second failure is said. */
const reconnected = new Set<SavedThing>();
const lostListeners = new Set<() => void>();

/** A database connection was lost: every database is opened afresh at its next use. */
export function connectionLost(): void {
  for (const listener of [...lostListeners]) listener();
}

/** Hear when a database connection was lost: forget the open connection, so that the next write opens a new one. */
export function onConnectionLost(listener: () => void): () => void {
  lostListeners.add(listener);
  return () => {
    lostListeners.delete(listener);
  };
}

/**
 * A write refused because the database connection went away, not for want of room: Safari's "Connection to Indexed
 * Database server lost", a connection closed under the page ("The database connection is closing"), or a transaction
 * that cannot start on it.
 */
export function isLostConnection(error: unknown): boolean {
  for (let e = error, depth = 0; e && depth < 3; e = (e as { cause?: unknown; error?: unknown }).cause ?? (e as { error?: unknown }).error, depth++) {
    if (typeof e !== 'object') return false;
    const { name, message } = e as { name?: unknown; message?: unknown };
    const text = typeof message === 'string' ? message : '';
    if (/Indexed ?D(ata)?B(ase)? server lost|connection is clos(ing|ed)|connection was lost/i.test(text)) return true;
    // Safari, when it dropped the database's side of a transaction while the page was put away: "Attempt to delete
    // range from database without an in-progress transaction" (Ane's iPhone, 18 Dec), and likewise for other requests.
    if (/without an in-progress transaction/i.test(text)) return true;
    if (name === 'InvalidStateError' && /transaction|database/i.test(text)) return true;
  }
  return false;
}

/** The things whose changes wait for room now. */
export function unsavedThings(): SavedThing[] {
  return SAVED_THINGS.filter((thing) => reported.has(`${thing}-not-saved`));
}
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

/** Told just before each retry of waiting changes (see onBeforeRetry). */
const beforeRetryListeners = new Set<() => void>();

/**
 * Hear when the waiting changes are about to be tried again; returns a function that stops listening. A database whose
 * open was blocked or hung is not opened again on every use, which would make each one wait; it is opened again here,
 * so that "It tries again every 20 seconds" is true of it too (vocab/db.ts open).
 */
export function onBeforeRetry(listener: () => void): () => void {
  beforeRetryListeners.add(listener);
  return () => {
    beforeRetryListeners.delete(listener);
  };
}

async function retryAll(): Promise<void> {
  for (const listener of [...beforeRetryListeners]) listener();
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
  reconnected.clear();
  lastFailureFull = false;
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

/** A refusal for want of space: the error itself, or one it wraps (an aborted transaction's cause, say). */
export function isQuotaError(error: unknown): boolean {
  for (let e = error, depth = 0; e && depth < 3; e = (e as { cause?: unknown; error?: unknown }).cause ?? (e as { error?: unknown }).error, depth++) {
    if (typeof e !== 'object') return false;
    const { name, code } = e as { name?: unknown; code?: unknown };
    if (name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED' || code === 22) return true;
  }
  return false;
}

/** The thing a localStorage key holds, as the reader knows it. */
function thingOfKey(key: string): SavedThing {
  if (key.startsWith('hilight-practice')) return 'practice';
  if (key === 'hilight-diary') return 'diary';
  if (key === 'hilight-book-positions') return 'place';
  return 'settings';
}

// ─── Writing later (Ane, 21 Dec: lag when stepping word to word) ───────
//
// A store that changes at every press (the sentence each word was last looked up in, at each Next word) keeps its value
// in memory and is written here a moment later, when the page is idle, or at once when the page is put away. Writing
// a large value is a copy of all of it, and it held up the word panel at each press. Read back through readStored, a
// key waiting to be written is written first, so that nothing reads an older value than the one given.

/** Writes that wait, by key: the value to write is worked out when it is written, from the store's memory. */
const later = new Map<string, () => string>();
/** How long a write waits before it looks for an idle moment, so that a reader's run of changes is written once. */
const WRITE_AFTER_MS = 2000;
/** How much longer a write may wait for an idle moment. */
const WRITE_LATER_MS = 1000;
let laterTimer: ReturnType<typeof setTimeout> | null = null;

/** Write `key` soon: `value` is asked for when it is written, so that many changes in a row are written once. */
export function writeStoredLater(key: string, value: () => string): void {
  later.set(key, value);
  if (laterTimer !== null) return;
  laterTimer = setTimeout(() => {
    laterTimer = null;
    const write = () => writeLaterNow();
    if (typeof requestIdleCallback === 'function') requestIdleCallback(write, { timeout: WRITE_LATER_MS });
    else write();
  }, WRITE_AFTER_MS);
}

/** Whether a value for `key` waits to be written (writeStoredLater). */
export function writesLater(key: string): boolean {
  return later.has(key);
}

/** Write every value that waits, now (the page is being put away, or the value is read). */
export function writeLaterNow(key?: string): void {
  const keys = key === undefined ? [...later.keys()] : later.has(key) ? [key] : [];
  for (const k of keys) {
    const value = later.get(k)!;
    later.delete(k);
    writeStored(k, value());
  }
}

const forgetListeners = new Set<() => void>();

/** A store that holds writes of its own drops them when `listener` is called (forgetLaterWrites). */
export function onForgetWrites(listener: () => void): void {
  forgetListeners.add(listener);
}

/** Drop every write that waits (everything is being deleted: nothing may be written back after). */
export function forgetLaterWrites(): void {
  later.clear();
  for (const listener of forgetListeners) listener();
}

if (typeof window !== 'undefined') {
  // A page put away may not come back: what waits is written while the page can still write.
  window.addEventListener('pagehide', () => writeLaterNow());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') writeLaterNow();
  });
}

/** The stored string, or null when there is none or storage cannot be read. */
export function readStored(key: string): string | null {
  if (later.has(key)) writeLaterNow(key);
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

/** How many characters the site keeps in localStorage, keys included; 0 where it cannot be read. */
export function storedLength(): number {
  try {
    let length = 0;
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i) ?? '';
      length += key.length + (window.localStorage.getItem(key)?.length ?? 0);
    }
    return length;
  } catch {
    return 0;
  }
}

/** Store a string; false when it was kept in memory only. */
export function writeStored(key: string, value: string): boolean {
  // A value given now replaces one waiting to be written.
  later.delete(key);
  try {
    // The same value again (settings are written as they are read at start) needs no room: nothing to say.
    if (window.localStorage.getItem(key) !== value) window.localStorage.setItem(key, value);
    unsaved.delete(key);
    return true;
  } catch (error) {
    unsaved.set(key, value);
    // Full: the value waits in memory and is written again once there is room. Refused for another reason (a private
    // window, cookies blocked): nothing can be stored this session, which is said once.
    if (isQuotaError(error)) saveFailed(thingOfKey(key), error);
    else reportStorageProblem('unavailable');
    return false;
  }
}

/** Remove a stored value, and any copy of it waiting in memory; false when storage could not be reached. */
export function removeStored(key: string): boolean {
  later.delete(key);
  unsaved.delete(key);
  try {
    window.localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

// The values that waited for room are written again with the other stores' changes (see retrySaving).
onRetrySaving(async () => {
  for (const [key, value] of [...unsaved]) {
    try {
      window.localStorage.setItem(key, value);
      if (unsaved.get(key) === value) unsaved.delete(key);
    } catch {
      return false;
    }
  }
  return true;
});

/** Whether a storage event's area is localStorage; false where localStorage cannot be reached. */
export function isLocalStorage(area: Storage | null): boolean {
  try {
    return area !== null && area === window.localStorage;
  } catch {
    return false;
  }
}
