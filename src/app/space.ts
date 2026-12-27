/**
 * Room on the device (R22 mats-2): how much the browser lets HiLight keep and how much it keeps, a warning before it
 * is full, and what takes the room, with a way to free the parts that can go safely. A full device made saves fail
 * (mats-1); nothing said it was nearly full, and the only ways to free room were removing a book or deleting
 * everything.
 */
import { effect } from '@preact/signals';
import { notKept } from '../downloads/no-room';
import { readSittings } from '../diary/sittings';
import { SPLITS_CACHE } from '../text/analysers/kept-splits';
import { deviceNoun } from '../device-kind';
import { DICTIONARY_CACHE } from '../dictionary/offline-dictionary';
import { FORMS_CACHE } from '../forms/download';
import { PACK_CACHE } from '../text/analysers/download';
import { TRANSLATION_CACHE } from '../translate/files';
import { dropUnusableVoices, VOICE_CACHE } from '../voice/built-in-voice';
import { storedNotes } from '../notes/store';
import { readStored, removeStored, retrySaving } from '../storage';
import { BEFORE_FORMS_KEY } from '../vocab/before-forms';
import { removeShelfBook, shelfBookFile, shelfBookReadBytes, shelfBooks } from '../vocab/db';
import { dropSittingsBefore, sittings } from './diary';
import { GIVEN_BACK_KEY } from './give-back-levels';
import { refreshShelf } from './shelf';
import { sizeText } from './size-text';
import { actionToast, openSettingsAt } from './state';
import { PLACE_NAMES } from './place-names';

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

/** How much more the browser lets HiLight keep. */
export function roomText(use: SpaceUse): string {
  const room = sizeText(Math.max(0, use.quota - use.usage));
  return nearlyFull(use) ? `This ${deviceNoun()} is nearly full: about ${room} is left.` : `This ${deviceNoun()} has room for about ${room} more.`;
}

/** The message before the device is full, with Make room, which opens Settings at Storage. */
export const NEARLY_FULL_MESSAGE = 'This device is nearly full, so HiLight may soon be unable to save your changes.';

/** Warn once per start when the device is nearly full (R22 mats-2: nothing said so at 98%). */
export async function warnIfNearlyFull(): Promise<boolean> {
  if (!nearlyFull(await spaceUse())) return false;
  if (actionToast.peek()) return false;
  actionToast.value = { message: NEARLY_FULL_MESSAGE, ...makeRoom };
  return true;
}

/** The message after a download that could not be kept (downloads/no-room.ts). */
export const NOT_KEPT_MESSAGE = 'There is not enough room on this device to keep the download.';
const NOT_KEPT_DETAIL = 'HiLight will download it again the next time you need it.';

const makeRoom = { label: 'Make room', run: () => openSettingsAt({ page: 'storage' }) };

/** Say once a visit that a download could not be kept, when no other message is up. */
export function tellWhenNotKept(): void {
  const stop = effect(() => {
    if (!notKept.value || actionToast.value) return;
    actionToast.value = { message: NOT_KEPT_MESSAGE, detail: NOT_KEPT_DETAIL, ...makeRoom };
    queueMicrotask(() => stop());
  });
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
  /** A book's language. */
  language?: string;
  /** The button's name, with free(). */
  freeLabel?: string;
  free?: () => Promise<void> | void;
  /** What stays of it once freed, measured again; without this, nothing stays. */
  left?: () => SpacePart | null;
}

const jsonBytes = (value: unknown): number => JSON.stringify(value).length * 2;

/** The reading log, whose sessions older than DIARY_KEEP_DAYS can go; null when nothing has been read. */
function diaryPart(now: number): SpacePart | null {
  const diary = readSittings();
  if (diary.length === 0) return null;
  const cutoff = now - DIARY_KEEP_DAYS * DAY_MS;
  const old = diary.filter((s) => s.end < cutoff).length;
  return {
    key: 'diary',
    name: PLACE_NAMES.diary,
    hint: old > 0 ? `${old === 1 ? '1 reading session is' : `${old} reading sessions are`} older than 6 months.` : 'Every reading session is from the last 6 months.',
    bytes: jsonBytes(sittings.peek()),
    ...(old > 0 && { freeLabel: 'Remove older sessions', free: () => void dropSittingsBefore(cutoff), left: () => diaryPart(now) }),
  };
}

/** What takes room, biggest first: each book's file with its read, the reading diary, and what storedParts measures. */
export async function spaceParts(now = Date.now()): Promise<SpacePart[]> {
  const parts: SpacePart[] = [];
  for (const book of await shelfBooks().catch(() => [])) {
    const file = await shelfBookFile(book.id).catch(() => null);
    const read = await shelfBookReadBytes(book.id).catch(() => 0);
    parts.push({
      key: `book:${book.id}`,
      name: book.title || book.name,
      hint: '',
      language: book.language,
      bytes: (file?.size ?? 0) + read,
      freeLabel: 'Remove',
      free: async () => {
        await removeShelfBook(book.id);
        refreshShelf();
      },
    });
  }
  const diary = diaryPart(now);
  if (diary) parts.push(diary);
  const notes = await storedNotes().catch(() => []);
  // Copies of the words from before a join go by themselves (dropOldWordCopies): their size counts with the words'.
  const besides = wordCopies().reduce((sum, copy) => sum + copy.bytes, 0) + (notes.length > 0 ? jsonBytes(notes) : 0);
  parts.push(...(await storedParts(besides)));
  return parts.sort((a, b) => b.bytes - a.bytes);
}

// ─── The rest of what is stored: databases and file caches ───────────

/** The app's own files, one cache per version (offline-plugin.ts), and the service worker's record of them. */
export const APP_CACHE_PREFIX = 'hilight-app-';
const APP_STATE_CACHE = 'hilight-versions';
/** Language data files the service worker keeps for offline use (service-worker.js, DATA_CACHE). */
const DATA_FILES_CACHE = 'hilight-data-files';
/** The analysers' files (text/analysers/download.ts). */

/** The caches the Downloads rows measure and remove, each its own way: translation, voices, language packs, forms, dictionaries. */
export const DOWNLOAD_CACHES: readonly string[] = [TRANSLATION_CACHE, VOICE_CACHE, PACK_CACHE, FORMS_CACHE, DICTIONARY_CACHE];

/** Every cache this version of HiLight uses; any other one is left from an earlier version. */
function inUse(name: string): boolean {
  return name.startsWith(APP_CACHE_PREFIX) || [APP_STATE_CACHE, DATA_FILES_CACHE, SPLITS_CACHE, ...DOWNLOAD_CACHES].includes(name);
}

/** A stored response's size: the length it was stored with, else what it holds; an opaque one cannot be read. */
async function responseBytes(response: Response): Promise<number> {
  const header = Number(response.headers.get('Content-Length'));
  if (Number.isSafeInteger(header) && header > 0) return header;
  if (response.type === 'opaque') return 0;
  return (await response.blob()).size;
}

/** How many bytes the files in a cache take; 0 for one that cannot be read. */
export async function cacheBytes(name: string): Promise<number> {
  let total = 0;
  try {
    const cache = await caches.open(name);
    for (const request of await cache.keys()) {
      const hit = await cache.match(request);
      if (hit) total += await responseBytes(hit);
    }
  } catch {
    // What could not be read is not counted.
  }
  return total;
}

/** About how many bytes a stored value takes: a file its size, anything else two bytes a character of its JSON. */
function valueBytes(value: unknown): number {
  if (value instanceof Blob) return value.size;
  if (value instanceof ArrayBuffer || ArrayBuffer.isView(value)) return value.byteLength;
  try {
    return (JSON.stringify(value)?.length ?? 0) * 2;
  } catch {
    return 0;
  }
}

/**
 * About how many bytes the stores of a database take, without creating it: an open that would create it is stopped.
 * 0 when it is not there or cannot be read.
 */
export function databaseBytes(name: string, stores: readonly string[]): Promise<number> {
  return new Promise((resolve) => {
    let request: IDBOpenDBRequest;
    try {
      request = indexedDB.open(name);
    } catch {
      resolve(0);
      return;
    }
    request.onupgradeneeded = () => request.transaction?.abort();
    request.onerror = () => resolve(0);
    request.onblocked = () => resolve(0);
    request.onsuccess = () => {
      const db = request.result;
      const present = stores.filter((store) => db.objectStoreNames.contains(store));
      if (present.length === 0) {
        db.close();
        resolve(0);
        return;
      }
      let total = 0;
      const tx = db.transaction(present, 'readonly');
      for (const store of present) {
        const cursor = tx.objectStore(store).openCursor();
        cursor.onsuccess = () => {
          if (!cursor.result) return;
          total += valueBytes(cursor.result.value);
          cursor.result.continue();
        };
      }
      tx.oncomplete = () => {
        db.close();
        resolve(total);
      };
      tx.onerror = tx.onabort = () => {
        db.close();
        resolve(total);
      };
    };
  });
}

/** The names of the caches HiLight has on this device. */
async function cacheNames(): Promise<string[]> {
  if (typeof caches === 'undefined') return [];
  return caches.keys().catch(() => []);
}

/**
 * What the device keeps besides books and the log, and besides the downloads (which the Storage page adds
 * from its own rows): the words and phrases with their places in practice, the definitions looked up, the app itself, the files kept for reading
 * offline, and caches no longer used. Each part is measured, so that the list adds up to what the browser reports
 * (Ane, 18 Dec 2026: 669 MB said, about 10 MB listed). `besidesWords`: what is counted with the words, such as notes.
 */
export async function storedParts(besidesWords = 0): Promise<SpacePart[]> {
  const names = await cacheNames();
  const sum = async (list: string[]) => (await Promise.all(list.map(cacheBytes))).reduce((a, b) => a + b, 0);
  const [stored, definitions, app, offline] = await Promise.all([
    Promise.all([
      databaseBytes('hilight-vocab', ['words']),
      databaseBytes('hilight-phrases', ['phrases']),
      databaseBytes('hilight-practice', ['words', 'phrases']),
      databaseBytes('hilight-changes', ['changes']),
      databaseBytes('hilight-copies', ['copies']),
      databaseBytes('hilight-backup-under-way', ['backup']),
    ]).then((sizes) => sizes.reduce((a, b) => a + b, 0)),
    databaseBytes('hilight-vocab', ['definition-cache', 'lemma-cache']),
    sum(names.filter((name) => name.startsWith(APP_CACHE_PREFIX) || name === APP_STATE_CACHE)),
    sum(names.filter((name) => name === DATA_FILES_CACHE || name === SPLITS_CACHE)),
  ]);
  const words = stored + besidesWords;
  const parts: SpacePart[] = [];
  if (words > 0) parts.push({ key: 'words', name: 'Your words and notes', hint: 'They stay until you delete them yourself', bytes: words });
  if (definitions > 0) parts.push({ key: 'definitions', name: 'Definitions you looked up', hint: 'So that they show at once the next time', bytes: definitions });
  if (app > 0) {
    parts.push({ key: 'app', name: 'HiLight itself', hint: 'For opening HiLight without the internet', bytes: app });
  }
  if (offline > 0) parts.push({ key: 'offline', name: 'Word families and grammar tables', hint: 'For reading without the internet', bytes: offline });
  return parts;
}

/**
 * What the browser reports beyond the parts listed: the room it takes to keep them, which no page can measure. Named
 * in the list so that the sizes add up to the total; null when it is too small to mention.
 */
export function otherPart(usage: number, parts: readonly Pick<SpacePart, 'bytes'>[]): SpacePart | null {
  const rest = usage - parts.reduce((sum, part) => sum + part.bytes, 0);
  if (rest < Math.max(1e6, usage * 0.02)) return null;
  return { key: 'other', name: 'Space the browser uses for HiLight', hint: 'This gets smaller after you remove things', bytes: rest };
}

/**
 * Delete the files that nothing uses any more, at each start: voices this device cannot use (dropUnusableVoices), and
 * caches of earlier versions. Only HiLight's own: other pages of the same site (enanae.github.io) keep theirs beside
 * these.
 */
export async function dropUnusedFiles(): Promise<void> {
  await dropUnusableVoices();
  const leftovers = (await cacheNames()).filter((name) => name.startsWith('hilight') && !inUse(name));
  await Promise.all(leftovers.map((name) => caches.delete(name).catch(() => false)));
}

/**
 * Free a part, and give what is left of it (null for nothing). What waited for room is saved at once (storage.ts), and
 * nothing else is measured again: the reader is waiting for this part to go (Ane, 25 Dec 2026).
 */
export async function freePart(part: SpacePart): Promise<SpacePart | null> {
  await part.free?.();
  void retrySaving();
  return part.left?.() ?? null;
}
