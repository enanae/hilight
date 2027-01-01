/**
 * What one tab stored, told to the other tabs HiLight is open in: each holds what it read in memory, and would go on
 * showing the old, put it in a backup, and write over the new with its next change.
 */

/** The rows a tab stored, each with what it is kept under (null: removed). */
export interface StoredRows {
  language: string;
  rows: [key: string, row: unknown][];
}

/** A tab with another version of HiLight may say something else. */
function isStoredRows(told: unknown): told is StoredRows {
  const { language, rows } = (told ?? {}) as Partial<StoredRows>;
  return typeof language === 'string' && Array.isArray(rows) && rows.every((row) => Array.isArray(row) && typeof row[0] === 'string');
}

/** Hear what the other tabs stored, on `channel`; returns the way to tell them. With no channel, nobody hears or tells. */
export function betweenTabs(channel: string | undefined, hear: (told: StoredRows) => void): (told: StoredRows) => void {
  if (!channel || typeof BroadcastChannel !== 'function') return () => {};
  const others = new BroadcastChannel(channel);
  others.addEventListener('message', ({ data }) => {
    if (isStoredRows(data)) hear(data);
  });
  return (told) => others.postMessage(told);
}

/** How long a tab waits for another at the same work: a phone may have put that one to sleep. */
const WAIT_FOR_OTHER_TAB_MS = 5000;

/**
 * Do `work` while no other tab does work of this name, in the order the tabs asked. A browser without locks does it at
 * once, and so does a tab that has waited too long: the work must be safe to do twice.
 */
export async function oneTabAtATime(name: string, work: () => Promise<void>): Promise<void> {
  if (typeof navigator === 'undefined' || !navigator.locks) return work();
  let started = false;
  const now = (): Promise<void> => {
    started = true;
    return work();
  };
  try {
    await navigator.locks.request(name, { signal: AbortSignal.timeout(WAIT_FOR_OTHER_TAB_MS) }, now);
  } catch (error) {
    if (started) throw error;
    await work();
  }
}
