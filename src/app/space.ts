/**
 * Room on the device (R22 mats-2): how much the browser lets HiLight keep and how much it keeps, a warning before it
 * is full, and what takes the room, with a way to free the parts that can go safely. A full device made saves fail
 * (mats-1); nothing said it was nearly full, and the only ways to free room were removing a book or deleting
 * everything.
 */
import { readSittings } from '../diary/sittings';
import { storedNotes } from '../notes/store';
import { readStored, removeStored, retrySaving } from '../storage';
import { BEFORE_FORMS_KEY } from '../vocab/vocabulary';
import { removeShelfBook, shelfBookFile, shelfBooks } from '../vocab/db';
import { dropSittingsBefore, sittings } from './diary';
import { GIVEN_BACK_KEY } from './give-back-levels';
import { refreshShelf } from './shelf';
import { actionToast, openSettingsAt } from './state';

const DAY_MS = 24 * 60 * 60 * 1000;
/** A copy of the words kept before levels followed dictionary forms goes this long after its levels were checked. */
export const WORD_COPY_DAYS = 30;
/** ... and this long after it was kept, checked or not. */
export const WORD_COPY_MAX_DAYS = 90;
/** The reading diary's entries older than this can be removed to make room. */
export const DIARY_KEEP_DAYS = 182;

/** How full the browser's room for HiLight is: it warns from here on. */
export const NEARLY_FULL_SHARE = 0.9;
/** ... or when less than this is left, whatever the share. */
export const NEARLY_FULL_BYTES = 20e6;

export interface SpaceUse {
  usage: number;
  quota: number;
}

/** What HiLight keeps and the most the browser lets it keep, where the browser says; null where it does not. */
export async function spaceUse(): Promise<SpaceUse | null> {
  try {
    const estimate = await navigator.storage?.estimate?.();
    if (!estimate || typeof estimate.usage !== 'number' || typeof estimate.quota !== 'number' || estimate.quota <= 0) return null;
    return { usage: estimate.usage, quota: estimate.quota };
  } catch {
    return null;
  }
}

export function nearlyFull(use: SpaceUse | null): boolean {
  return use !== null && (use.usage / use.quota >= NEARLY_FULL_SHARE || use.quota - use.usage < NEARLY_FULL_BYTES);
}

/** The message before the device is full, with Make room, which opens Settings at Data. */
export const NEARLY_FULL_MESSAGE = 'This device is nearly full, so HiLight may soon be unable to save your changes.';

/** Warn once per start when the device is nearly full (R22 mats-2: nothing said so at 98%). */
export async function warnIfNearlyFull(): Promise<boolean> {
  if (!nearlyFull(await spaceUse())) return false;
  if (actionToast.peek()) return false;
  actionToast.value = { message: NEARLY_FULL_MESSAGE, label: 'Make room', run: () => openSettingsAt({ page: 'data' }) };
  return true;
}

// ─── The copies of words kept before a join ──────────────────────────

export interface WordCopy {
  key: string;
  language: string;
  /** When it was kept, ms; NaN when not known. */
  kept: number;
  /** Its size as stored (two bytes a character). */
  bytes: number;
}

/** Every copy of the words kept before levels followed dictionary forms (vocabulary.ts, keepBeforeForms). */
export function wordCopies(): WordCopy[] {
  let keys: string[];
  try {
    keys = Object.keys(window.localStorage).filter((key) => key.startsWith(`${BEFORE_FORMS_KEY}:`));
  } catch {
    return [];
  }
  return keys.map((key) => {
    const raw = readStored(key) ?? '';
    let kept = NaN;
    try {
      kept = Date.parse((JSON.parse(raw) as { kept?: string }).kept ?? '');
    } catch {
      // Unreadable: no date.
    }
    return { key, language: key.slice(BEFORE_FORMS_KEY.length + 1), kept, bytes: raw.length * 2 };
  });
}

/**
 * Remove the copies no longer needed (R22 mats-2: one was 309,000 characters of localStorage, which a browser such as
 * Safari caps at about 5 MB for everything): WORD_COPY_DAYS after it was kept once its levels were checked
 * (give-back-levels.ts), WORD_COPY_MAX_DAYS after in any case. Returns how many went.
 */
export function dropOldWordCopies(now = Date.now()): number {
  let checked: Record<string, unknown> = {};
  try {
    checked = (JSON.parse(readStored(GIVEN_BACK_KEY) ?? '{}') as Record<string, unknown>) ?? {};
  } catch {
    // None checked.
  }
  let dropped = 0;
  for (const copy of wordCopies()) {
    const age = Number.isNaN(copy.kept) ? Infinity : now - copy.kept;
    const days = checked[copy.language] ? WORD_COPY_DAYS : WORD_COPY_MAX_DAYS;
    if (age > days * DAY_MS && removeStored(copy.key)) dropped++;
  }
  return dropped;
}

// ─── What takes the room ─────────────────────────────────────────────

/** One part of what HiLight keeps, with its size, and how to free it when that can be done safely. */
export interface SpacePart {
  key: string;
  name: string;
  /** A line under the name: what removing it does, or why it stays. */
  hint: string;
  bytes: number;
  /** The button's name, with free(). */
  freeLabel?: string;
  free?: () => Promise<void> | void;
}

const jsonBytes = (value: unknown): number => JSON.stringify(value).length * 2;

/** What takes room, biggest first: each book's file, the reading diary, copies of words, notes. */
export async function spaceParts(now = Date.now()): Promise<SpacePart[]> {
  const parts: SpacePart[] = [];
  for (const book of await shelfBooks().catch(() => [])) {
    const file = await shelfBookFile(book.id).catch(() => null);
    parts.push({
      key: `book:${book.id}`,
      name: book.title || book.name,
      hint: 'Removing this book keeps your words and your place, but not how many words in it you knew when you began. To read it again, open the file.',
      bytes: file?.size ?? 0,
      freeLabel: 'Remove',
      free: async () => {
        await removeShelfBook(book.id);
        refreshShelf();
      },
    });
  }
  const diary = readSittings();
  const cutoff = now - DIARY_KEEP_DAYS * DAY_MS;
  const old = diary.filter((s) => s.end < cutoff).length;
  if (diary.length > 0) {
    parts.push({
      key: 'diary',
      name: 'Reading log',
      hint: old > 0 ? `${old === 1 ? '1 reading session is' : `${old} reading sessions are`} older than 6 months.` : 'Every reading session is from the last 6 months.',
      bytes: jsonBytes(sittings.peek()),
      ...(old > 0 && { freeLabel: 'Remove older sessions', free: () => void dropSittingsBefore(cutoff) }),
    });
  }
  for (const copy of wordCopies()) {
    parts.push({
      key: copy.key,
      name: 'Older copy of your words',
      hint: 'HiLight kept this copy in case an update put a word under the wrong dictionary form. Removing it does not change your words.',
      bytes: copy.bytes,
      freeLabel: 'Remove',
      free: () => void removeStored(copy.key),
    });
  }
  const notes = await storedNotes().catch(() => []);
  if (notes.length > 0) parts.push({ key: 'notes', name: 'Notes', hint: 'Your own notes cannot be removed here.', bytes: jsonBytes(notes) });
  return parts.sort((a, b) => b.bytes - a.bytes);
}

/** Free a part, then save what waited for room at once (storage.ts). */
export async function freePart(part: SpacePart): Promise<void> {
  await part.free?.();
  await retrySaving();
}
