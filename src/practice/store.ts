/**
 * Each saved word's and phrase's place in practice (see schedule.ts), per language.
 *
 * The records are read from their database (db.ts) once, as the app starts (loadPractice), and held in memory: asking
 * for a word's record reads nothing, however many words have been practised, and an answer writes that word's row only.
 * The records kept in localStorage before 22 Dec 2026 are copied into the database at that read, and are what is
 * answered from until it is done. They are left in localStorage too, as they were, so that a reader who is given the
 * version before that again finds their practice there; what they answer on it is joined in at the next start.
 *
 * A write that fails is said and tried again (storage.ts); practice goes on from memory meanwhile. The app's other
 * open tabs are told of each record stored. A record of a word that is no longer saved is ignored, and dropped by prune().
 */
import { signal } from '@preact/signals';
import { onForgetWrites, onRetrySaving, readStored, saveFailed, storedOnce, writeStored } from '../storage';
import { textHash } from '../text/text-hash';
import { getPracticeRows, RECORD_STORES, writePracticeRows, type PracticeRow, type RecordStore, type RowChange } from './db';
import { isRecord, reviewedAt, type PracticeRecord } from './schedule';
import { storedStep } from './steps';

/** The words' records: the name they were kept under in localStorage before, which backups made then still use. */
export const PRACTICE_KEY = 'hilight-practice';
/** The saved phrases' records, by phrase id (its words joined by a space), likewise. */
export const PHRASE_PRACTICE_KEY = 'hilight-practice-phrase-records';
/** localStorage: the texts of the two above that the database has (textHash of each), which are not read again. */
const COPIED_KEY = 'hilight-practice-copied';
export type RecordsKey = typeof PRACTICE_KEY | typeof PHRASE_PRACTICE_KEY;

const STORE_OF: Readonly<Record<RecordsKey, RecordStore>> = { [PRACTICE_KEY]: 'words', [PHRASE_PRACTICE_KEY]: 'phrases' };
const KEY_OF: Readonly<Record<RecordStore, RecordsKey>> = { words: PRACTICE_KEY, phrases: PHRASE_PRACTICE_KEY };

type Records = Record<string, PracticeRecord>;
/** Records by language, then by word. */
export type RecordsByLanguage = Record<string, Records>;

const nothingHeld = (): Record<RecordStore, RecordsByLanguage> => ({ words: Object.create(null), phrases: Object.create(null) });

/** Every record, steps as this version numbers them; null before anything was asked for. */
let held: Record<RecordStore, RecordsByLanguage> | null = null;
/** The changes not in the database yet, the last one of each word. */
let waiting = new Map<string, RowChange>();
let loading: Promise<void> | null = null;
/** Whether the read reached the database: one that failed is tried again before anything is written (writeWaiting). */
let databaseRead = false;

/** Whether the database has been read (or could not be): before, a word may have a record that is not known yet. */
export const practiceLoaded = signal(false);
/** Goes up when records change other than by an answer or a change made on this page: once read, and from another tab. */
export const practiceVersion = signal(0);

/** A record with its step turned to or from its stored code (the same swap both ways). */
function withStep(record: PracticeRecord): PracticeRecord {
  return record.step === undefined ? record : { ...record, step: storedStep(record.step) };
}

function hold(all: Record<RecordStore, RecordsByLanguage>, store: RecordStore, language: string, word: string, record: PracticeRecord | undefined): void {
  const words = (all[store][language] ??= Object.create(null) as Records);
  if (record) words[word] = record;
  else delete words[word];
}

/** The rows in a text kept in localStorage before the database (or put there by an older version since). */
function rowsOfText(text: string): PracticeRow[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return [];
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return [];
  return Object.entries(parsed).flatMap(([language, words]) =>
    typeof words !== 'object' || words === null ? [] : Object.entries(words as Record<string, unknown>).flatMap(([word, record]) => (isRecord(record) ? [{ language, word, record }] : [])),
  );
}

interface OldText {
  store: RecordStore;
  text: string;
}

const copiedHashes = (): string[] => (readStored(COPIED_KEY) ?? '').split(' ');

const oldTexts = (): OldText[] =>
  RECORD_STORES.flatMap((store) => {
    const text = readStored(KEY_OF[store]);
    return text === null ? [] : [{ store, text }];
  });

/**
 * The texts in localStorage that the database does not have: never copied, changed by an older version since, or
 * copied into a database that has been lost since (it is read, and holds nothing). While the database cannot be read,
 * a text it was given stays out: written later, its older records would replace the newer ones there.
 */
function textsToCopy(database: Record<RecordStore, RecordsByLanguage>): OldText[] {
  const copied = copiedHashes();
  const isCopied = ({ store, text }: OldText) => copied[RECORD_STORES.indexOf(store)] === String(textHash(text));
  const isLost = ({ store }: OldText) => databaseRead && Object.keys(database[store]).length === 0;
  return oldTexts().filter((old) => !isCopied(old) || isLost(old));
}

/** The database has these texts. One that a tab with an older version changes meanwhile is another text, copied at the next start. */
function noteCopied(texts: readonly OldText[]): void {
  const copied = copiedHashes();
  const hashes = RECORD_STORES.map((store, i) => {
    const now = texts.find((one) => one.store === store);
    return now ? textHash(now.text) : (copied[i] ?? '');
  });
  writeStored(COPIED_KEY, hashes.join(' '));
}

function heldNow(): Record<RecordStore, RecordsByLanguage> {
  if (held) return held;
  held = nothingHeld();
  for (const { store, text } of oldTexts()) for (const { language, word, record } of rowsOfText(text)) hold(held, store, language, word, withStep(record));
  return held;
}

/**
 * Read the records from the database, once, with those of localStorage copied in: per word the later review stays.
 * What was changed on this page before the read was done stays on top. Never fails: without a database, practice goes
 * on in memory and its writes say that they failed.
 */
export function loadPractice(): Promise<void> {
  loading ??= readRecords();
  return loading;
}

async function databaseRecords(): Promise<Record<RecordStore, RecordsByLanguage>> {
  const found = nothingHeld();
  const rows = await getPracticeRows();
  for (const store of RECORD_STORES) for (const { language, word, record } of rows[store]) if (isRecord(record)) hold(found, store, language, word, withStep(record));
  databaseRead = true;
  return found;
}

async function readRecords(): Promise<void> {
  // A write still under way (only after everything was forgotten) comes first.
  await writing;
  // No database: what localStorage held, and what is answered on this page.
  const next = await databaseRecords().catch(nothingHeld);
  const old = textsToCopy(next);
  const changed = waiting;
  waiting = new Map();
  for (const { store, text } of old) {
    for (const { language, word, record } of rowsOfText(text)) {
      const kept = next[store][language]?.[word];
      if (kept && reviewedAt(kept) > reviewedAt(record)) continue;
      hold(next, store, language, word, withStep(record));
      wait({ store, language, word, record });
    }
  }
  for (const change of changed.values()) {
    hold(next, change.store, change.language, change.word, change.record && withStep(change.record));
    wait(change);
  }
  held = next;
  practiceLoaded.value = true;
  practiceVersion.value++;
  // Not waited for: practice needs the records, not that they are stored.
  void writeWaiting().then((stored) => {
    if (stored && old.length > 0) noteCopied(old);
  });
}

/** The records of a language, by word (by phrase id with PHRASE_PRACTICE_KEY), as they are now: changed in place by later answers. */
export function records(language: string, key: RecordsKey = PRACTICE_KEY): Readonly<Records> {
  // Read, so that what is drawn from the records is drawn again once they are loaded or another tab changed them.
  void practiceVersion.value;
  return heldNow()[STORE_OF[key]][language] ?? NO_RECORDS;
}

const NO_RECORDS: Readonly<Records> = Object.freeze(Object.create(null) as Records);

/** Every language's records as stored, for a backup. */
export function storedRecords(key: RecordsKey): RecordsByLanguage {
  return Object.fromEntries(
    Object.entries(heldNow()[STORE_OF[key]])
      .map(([language, words]) => [language, Object.fromEntries(Object.entries(words).map(([word, record]) => [word, withStep(record)]))] as const)
      .filter(([, words]) => Object.keys(words).length > 0),
  );
}

// ─── Changes ─────────────────────────────────────────────────────────

const idOf = ({ store, language, word }: Omit<RowChange, 'record'>): string => `${store}\u0000${language}\u0000${word}`;

function wait(change: RowChange): void {
  waiting.set(idOf(change), change);
}

/** Change records in memory at once, and in the database after (once it has been read, when it has not). */
function change(language: string, key: RecordsKey, entries: readonly (readonly [word: string, record: PracticeRecord | undefined])[]): void {
  if (entries.length === 0) return;
  const store = STORE_OF[key];
  for (const [word, record] of entries) {
    hold(heldNow(), store, language, word, record);
    wait({ store, language, word, record: record && withStep(record) });
  }
  if (practiceLoaded.peek()) void writeWaiting();
  else void loadPractice();
}

let writing: Promise<boolean> = Promise.resolve(true);

/** The database could not be read as the app started, and may be now: its records, under what was changed since. */
async function readAgain(): Promise<void> {
  const found = await databaseRecords();
  for (const one of waiting.values()) hold(found, one.store, one.language, one.word, one.record && withStep(one.record));
  held = found;
  practiceVersion.value++;
}

/** Write the changes that wait, one write at a time; true once the database holds what is in memory. */
function writeWaiting(): Promise<boolean> {
  writing = writing.then(async () => {
    const changes = [...waiting.values()];
    if (changes.length === 0) return true;
    try {
      if (!databaseRead) await readAgain();
      await writePracticeRows(changes);
    } catch (error) {
      saveFailed('practice', error);
      return false;
    }
    // A word changed again while it was written waits for the next write.
    for (const one of changes) if (waiting.get(idOf(one)) === one) waiting.delete(idOf(one));
    otherTabs?.postMessage(changes);
    storedOnce();
    return true;
  });
  return writing;
}

onRetrySaving(() => (practiceLoaded.peek() ? writeWaiting() : Promise.resolve(true)));

/** The app's other open tabs, which hold the records too. */
const otherTabs = typeof BroadcastChannel === 'function' ? new BroadcastChannel('hilight-practice') : null;
otherTabs?.addEventListener('message', (event: MessageEvent<RowChange[]>) => {
  // Before the read is done, it finds them in the database.
  if (!practiceLoaded.peek() || !Array.isArray(event.data)) return;
  for (const one of event.data) if (!waiting.has(idOf(one))) hold(heldNow(), one.store, one.language, one.word, one.record && withStep(one.record));
  practiceVersion.value++;
});

const savedListeners = new Set<() => void>();

/** Hear of every record stored by saveRecord (a card answered); returns a function that stops. */
export function onRecordSaved(listener: () => void): () => void {
  savedListeners.add(listener);
  return () => {
    savedListeners.delete(listener);
  };
}

/** Store one word's record (a phrase's with PHRASE_PRACTICE_KEY). */
export function saveRecord(language: string, word: string, record: PracticeRecord, key: RecordsKey = PRACTICE_KEY): void {
  change(language, key, [[word, record]]);
  for (const listener of [...savedListeners]) listener();
}

/** Put back a record as it was before an answer that was taken back: `record` undefined drops it. */
export function restoreRecord(language: string, word: string, record: PracticeRecord | undefined, key: RecordsKey = PRACTICE_KEY): void {
  change(language, key, [[word, record]]);
}

/** Drop the records of words that are not in `saved` (forgotten or removed since). */
export function prune(language: string, saved: ReadonlySet<string>, key: RecordsKey = PRACTICE_KEY): void {
  const gone = Object.keys(records(language, key)).filter((word) => !saved.has(word));
  change(language, key, gone.map((word) => [word, undefined]));
}

/**
 * Merge records from a backup, as stored, into this device's: per word the later review stays. Resolves to how many
 * of them were taken.
 */
export async function mergeRecords(restored: RecordsByLanguage, key: RecordsKey): Promise<number> {
  await loadPractice();
  let taken = 0;
  for (const [language, words] of Object.entries(restored)) {
    const here = records(language, key);
    const newer = Object.entries(words).filter(([word, record]) => !here[word] || reviewedAt(record) > reviewedAt(here[word]));
    change(language, key, newer.map(([word, record]) => [word, withStep(record)]));
    taken += newer.length;
  }
  return taken;
}

/**
 * Saved levels of printed forms moved to their dictionary form (vocabulary.ts):
 * each form's record goes to its dictionary form, unless that has a record of
 * its own; the form's record is dropped either way.
 */
export async function moveRecords(language: string, moves: readonly { from: string; to: string }[]): Promise<void> {
  await loadPractice();
  for (const { from, to } of moves) {
    const current = records(language);
    const record = current[from];
    if (record) change(language, PRACTICE_KEY, [...(current[to] ? [] : [[to, record] as const]), [from, undefined]]);
  }
}

/** Resolves once every change made so far is in the database, or was refused. */
export async function practiceStored(): Promise<void> {
  await loadPractice();
  await writeWaiting();
}

/**
 * Everything is being deleted (or a test starts a new device): nothing is held, nothing waits, and the rows go. So do
 * those of the changes that waited: an answer just taken back is no longer held, but may still have its row.
 */
onForgetWrites(() => {
  const waited = [...waiting.values()].map((one): RowChange => ({ ...one, record: undefined }));
  const rowsHeld = Object.entries(held ?? {}).flatMap(([store, languages]) =>
    Object.entries(languages).flatMap(([language, words]) => Object.keys(words).map((word) => ({ store: store as RecordStore, language, word, record: undefined }))),
  );
  const gone = [...waited, ...rowsHeld];
  held = null;
  waiting = new Map();
  loading = null;
  databaseRead = false;
  practiceLoaded.value = false;
  if (gone.length > 0) writing = writing.then(() => writePracticeRows(gone)).then(() => true, () => true);
});
