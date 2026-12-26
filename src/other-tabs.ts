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
