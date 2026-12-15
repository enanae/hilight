/**
 * A seal on a backup file, so that a file cut short or changed after it was
 * saved is noticed before anything is restored from it (safety epic, S6).
 * A half-finished download or a sync that stopped can leave a file that is
 * still valid JSON but holds fewer words; restored, it would look fine.
 *
 * The seal is the file's `check` field: the number of words, phrases and
 * notes, and the SHA-256 of the rest of the file as JSON.stringify writes it.
 * Parsing and writing the file again gives the same text, since the app wrote
 * it with JSON.stringify, so the hash can be checked from the parsed object.
 * A file without a seal (from an earlier version, or a word list) restores as
 * before.
 */

export interface BackupCheck {
  words: number;
  phrases: number;
  notes: number;
  /** Hex SHA-256 of the file without this field; absent where the browser offers no hashing. */
  sha256?: string;
}

const length = (value: unknown) => (Array.isArray(value) ? value.length : 0);

function counts(data: Record<string, unknown>): Omit<BackupCheck, 'sha256'> {
  return { words: length(data.words), phrases: length(data.phrases), notes: length(data.notes) };
}

async function sha256(text: string): Promise<string | undefined> {
  if (typeof crypto === 'undefined' || !crypto.subtle) return undefined;
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** The backup with its seal added as the last field. */
export async function sealBackup<T extends object>(backup: T): Promise<T & { check: BackupCheck }> {
  const hash = await sha256(JSON.stringify(backup));
  const check: BackupCheck = { ...counts(backup as Record<string, unknown>), ...(hash && { sha256: hash }) };
  return { ...backup, check };
}

/** Whether a parsed backup is as it was saved: true for one with no seal, false when its counts or hash differ. */
export async function backupIsWhole(data: Record<string, unknown>): Promise<boolean> {
  if (!('check' in data)) return true;
  const { check, ...rest } = data;
  if (typeof check !== 'object' || check === null) return false;
  const seal = check as Partial<BackupCheck>;
  const found = counts(rest);
  if (seal.words !== found.words || seal.phrases !== found.phrases || seal.notes !== found.notes) return false;
  if (typeof seal.sha256 !== 'string') return true;
  const hash = await sha256(JSON.stringify(rest));
  return hash === undefined || hash === seal.sha256;
}
