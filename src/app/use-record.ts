/**
 * A record of how the app is used, kept on this device and off until the
 * reader turns it on (Settings). It holds counts per day (the local date) and
 * nothing else: never a word, a phrase, a note or a book's title. Nothing is
 * sent anywhere (a test checks that this file makes no network call), and it
 * is not part of a backup, since it is about the device's use and not about
 * the reader's vocabulary.
 *
 * It listens to what the app already announces and changes nothing in it:
 * levels set and words moved to, with what did it (level-source.ts), the
 * definition popup, the phrase sheet, the phrase and note stores, the panels,
 * dialogs and toasts, practice's record writes.
 *
 * Storage: one localStorage key, { on, days: { "2026-12-01": { "<count>": n } } },
 * at most 400 days. A write that fails is dropped without a word (storage.ts is
 * not used because it reports problems, which would be counted in turn).
 * Counts are held as increments and added to what is stored when written, so
 * that two tabs open at once do not overwrite each other.
 */
import { signal, type ReadonlySignal } from '@preact/signals';
import { phrase } from '../phrases/selection';
import { phraseStore, type SavedPhrase } from '../phrases/store';
import { notes } from '../notes/notes';
import { onRecordSaved } from '../practice/store';
import { onStorageProblem } from '../storage';
import { deskOpen, shelfOpen, textSheetOpen } from './light-surfaces';
import { onLevelSet, takeMoveSource } from './level-source';
import { popupUndo } from './popup-undo';
import { definition, LANGUAGES, modal, panel, toasts, type Toast } from './state';

export const USE_RECORD_KEY = 'hilight-use-record';
export const USE_RECORD_MAX_DAYS = 400;
/** How often the time with a book open is added, in seconds. */
const TICK_SECONDS = 15;
const WRITE_DELAY_MS = 3000;

/** The counts, in the order Settings shows them; `label` is placeholder text, for the writer. */
export const USE_COUNTS = [
  { id: 'tap-level', label: 'Level changed by a tap' },
  { id: 'popup-level', label: 'Level set with a popup button' },
  { id: 'key-level', label: 'Level set with a key' },
  { id: 'ring-level', label: 'Levels set with a long press' },
  { id: 'lookup', label: 'Definitions opened' },
  { id: 'stepped', label: 'Words opened with Next or Previous' },
  { id: 'tapped-to', label: 'Words opened by tapping while a definition was open' },
  { id: 'phrase-selected', label: 'Phrases selected' },
  { id: 'phrase-saved', label: 'Phrases saved' },
  { id: 'same-expression', label: 'Marked as another form of a phrase' },
  { id: 'not-same', label: 'Phrase suggestions turned down' },
  { id: 'note', label: 'Notes written' },
  { id: 'practice-session', label: 'Practice sessions' },
  { id: 'practice-card', label: 'Cards answered' },
  { id: 'open-contents', label: 'Contents opened' },
  { id: 'open-vocabulary', label: 'Vocabulary opened' },
  { id: 'open-text', label: 'Text menu opened' },
  { id: 'open-settings', label: 'Settings opened' },
  { id: 'open-help', label: 'Help opened' },
  { id: 'open-practice', label: 'Practice opened' },
  { id: 'open-desk', label: 'Menu opened' },
  { id: 'open-shelf', label: 'Your books opened' },
  { id: 'undo', label: 'Undo used' },
  { id: 'error', label: 'Errors shown' },
  { id: 'storage-problem', label: 'Storage problems shown' },
  { id: 'book', label: 'Books opened' },
  { id: 'book-seconds', label: 'Minutes with a book open' },
] as const;

export type UseCount = (typeof USE_COUNTS)[number]['id'];
export type DayCounts = Partial<Record<UseCount, number>>;

const KNOWN = new Set<string>(USE_COUNTS.map((c) => c.id));
const DAY = /^\d{4}-\d{2}-\d{2}$/;

interface Stored {
  on: boolean;
  days: Record<string, DayCounts>;
}

// ─── Storage ─────────────────────────────────────────────────────────

function readStoredRecord(): Stored {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(USE_RECORD_KEY) ?? 'null');
    if (typeof parsed !== 'object' || parsed === null) return { on: false, days: {} };
    const raw = parsed as { on?: unknown; days?: unknown };
    const days: Record<string, DayCounts> = {};
    if (typeof raw.days === 'object' && raw.days !== null) {
      for (const [date, counts] of Object.entries(raw.days)) {
        if (!DAY.test(date) || typeof counts !== 'object' || counts === null) continue;
        const day: Record<string, number> = {};
        for (const [id, n] of Object.entries(counts)) if (KNOWN.has(id) && Number.isSafeInteger(n) && (n as number) > 0) day[id] = n as number;
        if (Object.keys(day).length > 0) days[date] = day as DayCounts;
      }
    }
    return { on: raw.on === true, days };
  } catch {
    return { on: false, days: {} };
  }
}

/** Drop the oldest days beyond the limit. */
function newest(days: Record<string, DayCounts>): Record<string, DayCounts> {
  const dates = Object.keys(days).sort();
  return Object.fromEntries(dates.slice(-USE_RECORD_MAX_DAYS).map((date) => [date, days[date]!]));
}

function writeStoredRecord(record: Stored): void {
  try {
    window.localStorage.setItem(USE_RECORD_KEY, JSON.stringify({ on: record.on, days: newest(record.days) }));
  } catch {
    // Dropped: a record that cannot be kept is not worth a message.
  }
}

// ─── State ───────────────────────────────────────────────────────────

/** Whether counting is on. */
export const useRecordOn = signal(readStoredRecord().on);
/** Changes whenever a count is added or the record is deleted; read it to show the table again. */
export const useRecordVersion = signal(0);

/** Counts not written yet, by date. */
let pending: Record<string, DayCounts> = {};
let writeTimer: ReturnType<typeof setTimeout> | undefined;
/** Counting is held while a backup is restored or an undo runs: what those change is not the reader's own action. */
let held = 0;

/** Today's date in the reader's time zone, as YYYY-MM-DD. */
export function today(now = new Date()): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

/** Add to a count of today. Nothing happens while the record is off. */
export function count(id: UseCount, by = 1): void {
  if (!useRecordOn.value || held > 0) return;
  const date = today();
  const day = (pending[date] ??= {});
  day[id] = (day[id] ?? 0) + by;
  useRecordVersion.value++;
  clearTimeout(writeTimer);
  writeTimer = setTimeout(flushUseRecord, WRITE_DELAY_MS);
}

/** Add the counts not yet written to the stored record. */
export function flushUseRecord(): void {
  clearTimeout(writeTimer);
  if (Object.keys(pending).length === 0) return;
  const record = readStoredRecord();
  for (const [date, counts] of Object.entries(pending)) {
    const day: Record<string, number> = { ...record.days[date] };
    for (const [id, n] of Object.entries(counts)) day[id] = (day[id] ?? 0) + n;
    record.days[date] = day as DayCounts;
  }
  pending = {};
  record.on = useRecordOn.value;
  writeStoredRecord(record);
}

/** Turn counting on or off. Off keeps what is stored. */
export function setUseRecord(on: boolean): void {
  flushUseRecord();
  useRecordOn.value = on;
  const record = readStoredRecord();
  record.on = on;
  writeStoredRecord(record);
  if (on) void prime();
  useRecordVersion.value++;
}

/** Delete every count, those not written yet included. The switch stays as it is. */
export function deleteUseRecord(): void {
  pending = {};
  clearTimeout(writeTimer);
  writeStoredRecord({ on: useRecordOn.value, days: {} });
  useRecordVersion.value++;
}

/** Hold counting while `run` works: a restored backup changes words, phrases and notes, and none of that is use. */
export async function withoutCounting<T>(run: () => Promise<T>): Promise<T> {
  held++;
  try {
    return await run();
  } finally {
    held--;
  }
}

/** Every day with a count, stored and not yet written, oldest first. */
function allDays(): Record<string, DayCounts> {
  const days = readStoredRecord().days;
  for (const [date, counts] of Object.entries(pending)) {
    const day: Record<string, number> = { ...days[date] };
    for (const [id, n] of Object.entries(counts)) day[id] = (day[id] ?? 0) + n;
    days[date] = day as DayCounts;
  }
  return days;
}

/** Whether any day has a count: there is something to save or delete. */
export function hasUseRecord(): boolean {
  return Object.keys(allDays()).length > 0;
}

/** The last `n` days up to today, oldest first, each with its counts (an empty object for a day with none). */
export function lastDays(n: number, now = new Date()): { date: string; counts: DayCounts }[] {
  useRecordVersion.value;
  const days = allDays();
  const result: { date: string; counts: DayCounts }[] = [];
  for (let back = n - 1; back >= 0; back--) {
    const date = today(new Date(now.getFullYear(), now.getMonth(), now.getDate() - back));
    result.push({ date, counts: days[date] ?? {} });
  }
  return result;
}

/** Minutes, rounded, from the seconds a day holds. */
export const minutesOf = (seconds: number | undefined): number => Math.round((seconds ?? 0) / 60);

/** The file "Save as a file" makes: every day, with minutes in place of seconds. Counts only. */
export function useRecordFile(now = new Date()): string {
  const days: Record<string, Record<string, number>> = {};
  for (const [date, counts] of Object.entries(newest(allDays()))) {
    const { 'book-seconds': seconds, ...rest } = counts;
    const day: Record<string, number> = { ...rest };
    if (minutesOf(seconds) > 0) day.minutes = minutesOf(seconds);
    days[date] = day;
  }
  return JSON.stringify({ app: 'hilight', useRecord: 1, created: now.toISOString(), days }, null, 1);
}

/** Hand the record to the browser as a download; returns the file's name. */
export function downloadUseRecord(): string {
  flushUseRecord();
  const file = `hilight-use-record-${today()}.json`;
  const url = URL.createObjectURL(new Blob([useRecordFile()], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = file;
  link.click();
  URL.revokeObjectURL(url);
  return file;
}

// ─── What each count listens to ──────────────────────────────────────

/**
 * Snapshots of saved phrases and notes, to tell a new phrase from a changed
 * one. A language is counted from once its snapshot is taken (`prime`).
 */
const phraseSeen = new Map<string, SavedPhrase>();
const phraseLanguages = new Set<string>();
const noteSeen = new Map<string, string>();
const noteLanguages = new Set<string>();

/** Take the snapshots of every language's saved phrases and notes. */
export async function prime(): Promise<void> {
  await Promise.all(
    LANGUAGES.map(async ({ code }) => {
      await Promise.all([phraseStore.load(code), notes.load(code)]);
      for (const row of phraseStore.list(code)) phraseSeen.set(`${code}\n${row.id}`, row);
      phraseLanguages.add(code);
      for (const row of notes.list(code)) noteSeen.set(`${code}\n${row.word}`, row.text);
      noteLanguages.add(code);
    }),
  );
}

/** Undo functions already given a count, so that an undo moved from the popup to a toast is counted once. */
const counted = new WeakSet<object>();

function countedUndo(undo: () => Promise<unknown>): () => Promise<unknown> {
  if (counted.has(undo)) return undo;
  const wrapped = async (): Promise<unknown> => {
    count('undo');
    // What the undo changes in words, phrases and notes is the undo itself, not a new action.
    held++;
    try {
      return await undo();
    } finally {
      held--;
    }
  };
  counted.add(wrapped);
  return wrapped;
}

export interface UseRecordDeps {
  /** The open book, or null: books opened, and the minutes while one is open and the page is visible. */
  book: ReadonlySignal<unknown>;
}

/**
 * Start listening. Always listens, since the switch can be turned on at any
 * time; a count does nothing while the record is off. Returns a function that
 * stops (for tests).
 */
export function startUseRecord({ book }: UseRecordDeps): () => void {
  const stops: (() => void)[] = [];
  /** Run `on` for each change of a signal's value, not for its current one. */
  const watch = <T,>(source: ReadonlySignal<T>, on: (value: T, previous: T) => void): void => {
    let previous = source.peek();
    stops.push(
      source.subscribe((value) => {
        const before = previous;
        previous = value;
        if (value !== before) on(value, before);
      }),
    );
  };

  // Levels, by what set them (level-source.ts): a tap, a popup button, a key, the ring. Changes made in the
  // vocabulary panel, in practice or in several words at once, and the joining of forms, tell no source and are not counted.
  stops.push(
    onLevelSet(({ source }) => {
      count(source === 'tap' ? 'tap-level' : source === 'button' ? 'popup-level' : source === 'key' ? 'key-level' : 'ring-level');
    }),
  );

  // Lookups and moves. A definition opened where none was is a lookup; one opened while another is open is a move:
  // Previous, Next or a line up or down, or a tap on another word (level-source.ts tells which). Other ways to another
  // word with the popup open (a word of the phrase sheet, Back to the phrase) are not counted.
  // Loading the result replaces the object but keeps its anchor.
  watch(definition, (value, before) => {
    if (value === null || value.anchor === before?.anchor) return;
    const move = takeMoveSource();
    if (before === null) count('lookup');
    else if (move === 'step') count('stepped');
    else if (move === 'tap') count('tapped-to');
  });

  // A phrase sheet opened on words of the page (not a saved phrase opened from the vocabulary panel).
  watch(phrase, (value, before) => {
    if (value && !before && !value.saved) count('phrase-selected');
  });

  stops.push(
    phraseStore.subscribe(({ language, ids }) => {
      for (const id of ids) {
        const key = `${language}\n${id}`;
        const was = phraseSeen.get(key);
        const now = phraseStore.get(language, id);
        if (now) phraseSeen.set(key, now);
        else phraseSeen.delete(key);
        if (!now || !phraseLanguages.has(language)) continue;
        if (!was) count('phrase-saved');
        else {
          if ((now.variants?.length ?? 0) > (was.variants?.length ?? 0)) count('same-expression');
          if ((now.notSame?.length ?? 0) > (was.notSame?.length ?? 0)) count('not-same');
          if (now.note && now.note !== was.note) count('note');
        }
      }
    }),
  );

  stops.push(
    notes.subscribe(({ language, words }) => {
      for (const word of words) {
        const key = `${language}\n${word}`;
        const was = noteSeen.get(key);
        const now = notes.get(language, word) ?? '';
        if (now) noteSeen.set(key, now);
        else noteSeen.delete(key);
        if (now && now !== was && noteLanguages.has(language)) count('note');
      }
    }),
  );

  // Practice: a card answered writes a record; the first one after the dialog was opened starts a session.
  let sessionStarted = false;
  stops.push(
    onRecordSaved(() => {
      if (!sessionStarted) {
        sessionStarted = true;
        count('practice-session');
      }
      count('practice-card');
    }),
  );

  // Panels and dialogs, by name.
  watch(panel, (value) => {
    if (value === 'toc') count('open-contents');
    else if (value === 'vocab') count('open-vocabulary');
  });
  watch(modal, (value) => {
    if (value === 'settings') count('open-settings');
    else if (value === 'help') count('open-help');
    else if (value === 'practice') {
      sessionStarted = false;
      count('open-practice');
    }
  });
  watch(textSheetOpen, (open) => open && count('open-text'));
  watch(deskOpen, (open) => open && count('open-desk'));
  watch(shelfOpen, (open) => open && count('open-shelf'));

  // Undo: wrap the function of each undo offered, in a toast or in the popup's state line.
  watch(toasts, (list) => {
    for (const toast of list) {
      if (toast.kind === 'undo' && toast.undo) toast.undo = countedUndo(toast.undo);
      if (toast.kind === 'error' && !seenToasts.has(toast)) count('error');
      seenToasts.add(toast);
    }
  });
  watch(popupUndo, (offer) => {
    if (offer) offer.undo = countedUndo(offer.undo);
  });
  stops.push(onStorageProblem(() => count('storage-problem')));

  // Books and the time with one open.
  watch(book, (value) => value !== null && count('book'));
  const tick = setInterval(() => {
    if (book.peek() !== null && document.visibilityState === 'visible') count('book-seconds', TICK_SECONDS);
  }, TICK_SECONDS * 1000);
  stops.push(() => clearInterval(tick));

  const flushWhenHidden = () => {
    if (document.visibilityState === 'hidden') flushUseRecord();
  };
  document.addEventListener('visibilitychange', flushWhenHidden);
  window.addEventListener('pagehide', flushUseRecord);
  stops.push(() => {
    document.removeEventListener('visibilitychange', flushWhenHidden);
    window.removeEventListener('pagehide', flushUseRecord);
  });

  if (useRecordOn.value) void prime();
  return () => {
    for (const stop of stops) stop();
    flushUseRecord();
  };
}

/** Toasts already looked at, so that an error is counted once however often the list changes. */
const seenToasts = new WeakSet<Toast>();
