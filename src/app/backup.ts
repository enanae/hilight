/**
 * A backup file: the saved words of every language and the reader's own
 * choices kept in localStorage, so that another browser or phone can pick up
 * where this one is. Device state (caches, the stored book, timings) is left
 * out. An older export file, a JSON array of word rows, also restores.
 */
import { loadPractice, mergeRecords, PHRASE_PRACTICE_KEY, PRACTICE_KEY } from '../practice/store';
import { cleanShownForms, mergeShownForms, rememberShownForm, SHOWN_FORMS_KEY } from '../vocab/shown-forms';
import { spellingKeyOf } from '../text/word-key';
import { DIARY_KEY, cleanSittings, loadSittings, mergeSittings, readSittings, writeSittings, type Sitting } from '../diary/sittings';
import { sittings } from './diary';
import { BOOK_DIRECTIONS_KEY, cleanDirections, mergeDirections } from './book-direction';
import { BOOK_READING_KEY, cleanBookReading, mergeBookReading } from './book-reading';
import { TOP_STRIP_KEY, isTopStrip, topStrip } from './top-strip';
import { BOTTOM_BAR_KEY, BOTTOM_BAR_KNOWN_KEY, bottomBarKnown, bottomBarShows, isBottomBarKnown, isBottomBarShows, type BottomBarShows } from './bottom-bar';
import { FETCH_AHEAD_KEY, fetchAheadSetting, isFetchAheadValue, type FetchAheadValue } from '../dictionary/settings';
import { readStored, writeStored } from '../storage';
import { addToGroup } from '../groups';
import { SHELF_MAX, getWords, shelfBooks, storedLanguages } from '../vocab/db';
import { cleanPhrase, phraseStore, storedPhrases, type SavedPhrase } from '../phrases/store';
import { sharesScripts } from '../vocab/both-scripts';
import { levelForms } from '../vocab/level-forms';
import { levelOrder, putBack, vocabulary } from '../vocab/vocabulary';
import { rowsAfter, rowsWordCount, rowsWordCounts } from '../vocab/word-count';
import { wordsInLanguages } from './word-levels';
import { withWordKeys } from '../vocab/same-word';
import { planImport, planReplace, withPicks, type Clash, type Picks, type WordsHere } from '../vocab/newer-wins';
import { deviceHere, downloadsHere, isDeviceKind, sendsCopies, thisDevice, type DeviceKind } from '../device-kind';
import { forgetChange, recordChange } from '../vocab/changes';
import { cleanNotForMe, mergeNotForMe, NOT_FOR_ME_KEY } from '../vocab/not-for-me';
import { notes } from '../notes/notes';
import { storedNotes, type NoteRow } from '../notes/store';
import { LEVELS_KEY, MARK_UNKNOWN_KEY, migrateUnderlineSwitch, validLevels, withUnknownMark, type LevelConfig } from '../levels/config';
import type { Corrections } from '../text/corrections';
import type { LookedUpForms } from '../phrases/looked-up';
import { READ_AS_KEY, cleanReadings, mergeReadings } from '../phrases/forms';
import { isStoredLevel, type Level, type VocabRow, type WordLevel } from '../types';
import { countCorrections, mergeCorrections, parseAllCorrections } from './corrections';
import { formatCount } from './format';
import {
  cleanLookups,
  cleanPractice,
  mergeLookups,
  storedLookups,
  storedPhrasePractice,
  storedPractice,
  type Lookups,
  type PracticeRecords,
  RECORD_KEYS,
  LOOKUPS_KEY,
} from './backup-records';
import { moveAfterMark, MOVE_AFTER_MARK_KEY, stopAtKnown, STOP_AT_KNOWN_KEY } from './word-mode';
import { definitionShown, DEFINITION_SHOWN_KEY, readingHand, READING_HAND_KEY } from './word-sheet';
import {
  chosenStartSteps,
  cleanStartSteps,
  storedStartSteps,
  PRACTICE_MOVES_LEVELS_KEY,
  PRACTICE_PHRASES_KEY,
  practiceMovesLevels,
  practicePhrases,
  readPhraseOrder,
  readPracticeSize,
  readSessionSize,
  sessionSize,
  SESSION_SIZE_KEY,
  SESSION_SIZES,
  START_STEPS_KEY,
  type SessionSize,
} from '../practice/settings';
import { FORM_TABLES_KEY, formTablesOff, offerFormTable } from './form-tables';
import { TAP_CHANGES_LEVEL_KEY, clickChangesLevel } from './level-ring';
import { STRONGER_MARKS_KEY, chosenStrongerMarks } from './mark-strength';
import { backupMade, lastCopySaved } from './backup-reminder';
import { BACKUP_NOTES_KEY, BACKUP_REMIND_KEY, BACKUP_TIMES_KEY, backupNotes, backupRemind, backupTimes } from './backup-settings';
import { cleanSensePicks, mergeSensePicks, SENSE_PICKS_KEY } from './sense-picks';
import { BOOK_TITLES_KEY, cleanBookTitles, mergeBookTitles } from './book-titles';
import { allFormsLeft, cleanFormsLeft, FORMS_LEFT_KEY, mergeFormsLeft } from '../vocab/forms-left';
import { cleanSorted, mergeSorted, SORT_SIZE_KEY, sortSize, SORTED_KEY } from './sort';
import { LISTEN_VOICE_KEY, listenVoiceChoice, READ_ALOUD_KEY, readsAloud, SOUNDS_KEY, soundsOn, VIBRATION_KEY, vibrationOn } from '../sound/settings';
import { GESTURE_SCHEME_KEY, gestureScheme, OFFERED_SCHEMES } from './gesture-scheme';
import type { GestureScheme } from '../reader/gestures';
import { READ_PAST_KEY, readPastKnown } from './read-past';
import { mergeShown, SORT_FIRST_KEY } from './sort-first';
import { cleanQuickMarks, mergeQuickMarks, QUICK_MARKS_KEY } from '../vocab/quick-marks';
import { cleanWordLists, mergeWordLists, WORD_LISTS_KEY } from '../vocab/word-lists';
import { cleanSessions, mergeSessions, PRACTICE_SESSIONS_KEY } from '../practice/sessions';
import { lookedUpFormsFor, takeLookedUpForms } from './backup-looked-up';
import { backupBooks, cleanBackupBooks, restoreBackupBooks, type BackupBook } from './backup-books';
import { type BackupCheck, backupIsWhole, sealBackup } from './backup-check';
import { cleanKeptShown, forgetKeptShown, KEPT_SHOWN_KEY, mergeKeptShown } from './keep-shown-levels';
import { BOTH_JAPANESE_PACKS_KEY, bothPacksFromBackup, cleanBothPacks } from './both-japanese-packs';
import { cleanConverted, cleanMarkedWithoutPack, CONVERTED_KEY, MARKED_WITHOUT_PACK_KEY, takeInPackWords } from './marked-without-pack';
import { refreshShelf } from './shelf';
import { setVisitCount, visitCountOn, VISIT_COUNT_KEY } from './visit-count';
import { withoutCounting } from './use-record';
import {
  appLanguage,
  BOOK_POSITIONS_KEY,
  BOOK_POSITIONS_MAX,
  chineseReadingStyle,
  chineseVariant,
  CHINESE_READING_KEY,
  CHINESE_VARIANT_KEY,
  defaultBookLanguage,
  DEFAULT_BOOK_LANGUAGE_KEY,
  fontSize,
  FONT_SIZE,
  FONT_SIZE_KEY,
  isBookPosition,
  isJustify,
  isLineSpacing,
  isTheme,
  justify,
  language,
  LANGUAGES,
  levels,
  lineSpacing,
  markUnknown,
  showError,
  showLastSeen,
  showsHanja,
  SHOW_HANJA_KEY,
  showsWordParts,
  WORD_PARTS_KEY,
  coverLearning,
  COVER_LEARNING_KEY,
  showNotice,
  showUndo,
  sayErrorInPlace,
  sayInPlace,
  type MessagePlace,
  languageName,
  theme,
  THEME_KEY,
  type BookPosition,
  type Justify,
  type LineSpacing,
  type Theme,
} from './state';

export interface Backup {
  app: 'hilight';
  backup: 1;
  /** ISO date and time. */
  created: string;
  /** The kind of device it was saved on (device-kind.ts), shown before it is opened (story KW3). Absent from older files. */
  device?: string;
  words: VocabRow[];
  /** Saved phrases. Absent from backups made before phrases existed. */
  phrases: SavedPhrase[];
  /** Where each word was last looked up, per language. Absent from backups made before this was kept. */
  lookups?: Lookups;
  /** The dictionary forms found by looking words up, where they decide which level a word shows (backup-looked-up.ts). Absent likewise. */
  lookedUpForms?: LookedUpForms;
  /** Each word's place in practice, per language. Absent likewise. */
  practice?: PracticeRecords;
  /** The places of saved phrases in practice, per language, by phrase id. Absent likewise. */
  phrasePractice?: PracticeRecords;
  /** Notes on words, by language and the word they are kept under. Absent likewise. Notes on phrases are in their rows. */
  notes?: NoteRow[];
  /** The books on the shelf with their bytes; only in a backup made for moving (see backup-books.ts). */
  books?: BackupBook[];
  /** Setting name (see SETTINGS) to its cleaned value. */
  settings: Record<string, unknown>;
  /** Counts and a hash of the rest, added as the file is saved (backup-check.ts). Absent from older files. */
  check?: BackupCheck;
}

export interface BackupOptions {
  /** Hold the books on the shelf too, for moving to a place that has none of them (the Home Screen app). */
  withBooks?: boolean;
}

export interface RestoreSummary {
  /** 'words' for an older word list, which holds nothing else. */
  kind: 'backup' | 'words';
  /** Words the file gave a level: new here, or changed later in the file than here (story KW1). */
  words: number;
  languages: number;
  /** Words the file held another level for that changed later here: they stay as they are. Absent counts as none. */
  kept?: number;
  phrases: number;
  /** Notes on words taken from the file (new, or joined to a note here); absent counts as none. */
  notes?: number;
  /** Words whose last lookup came from the file. */
  lookups: number;
  /** Books put on the shelf from the file; absent counts as none. */
  books?: number;
  /** The titles of the file's books not put on the shelf, which keeps SHELF_MAX books only; absent counts as none. */
  booksLeft?: string[];
  /** Practice records taken from the file (those of words in phrases included). */
  practice: number;
  corrections: number;
  /** Settings the file changed here (one with the same value here is not counted). */
  settings: number;
  /** Those of them the reader knows by name, as the notice names them (R22, stefan-6); absent counts as none. */
  settingNames?: string[];
  /** Places in books, chapters read and other records the file changed, named apart from settings (D-025). */
  recordNames?: string[];
  /** Something written only takes effect when the page is loaded again. */
  reload: boolean;
  /** The language the file chose, when it differs from the one in use: it takes effect on a reload, or when switched to (see restoreBackupFile). */
  language?: string;
  /** The file held custom dictionary addresses, which a restore leaves out. */
  dictionariesSkipped: boolean;
  /** The language whose words were replaced with the file's (story KW9), when the reader chose Replace. */
  replaced?: string;
}

/**
 * The reader's answer to a backup's preview: add from it, with their picks in the list of words with another level
 * (language to picks, KW10), or replace one language's words with it (KW9).
 */
export type CopyAnswer = { kind: 'add'; picks?: ReadonlyMap<string, Picks> } | { kind: 'replace'; language: string };

/** Thrown for a file that is not a backup or a word list; the message is for the reader. */
export class BackupError extends Error {}

export const NOT_A_BACKUP = 'That file is not a HiLight backup or word list. A HiLight backup is a file whose name starts with “HiLight words”.';
/** For a backup whose seal does not match, or cut short before its end: a download or sync that stopped, or changed by hand. */
export const DAMAGED_BACKUP = 'That backup file is incomplete or was changed after it was saved, so nothing was restored. Try another copy of it.';
/** For a backup made by a version of HiLight that writes them differently. */
export const NEWER_BACKUP = 'That backup was made by a newer version of HiLight, so nothing was restored. Reload this page to get the newest version, then open the backup again.';
/** When a backup file could not be made, on every button that makes one. */
export const BACKUP_FAILED = 'HiLight could not make the backup file. Your words here are not changed. Reload the page and try again. If it still fails, please use Report a problem in Help.';
/** For a word list, or a backup, with nothing in it that HiLight can read. */
export const NOTHING_TO_RESTORE = { words: 'That word list holds no words that HiLight can read, so nothing was added.', backup: 'That backup holds nothing that HiLight can read, so nothing was restored.' } as const;

interface Setting {
  /** Its name in the file. */
  name: string;
  /** What the reader calls it, in a restore's notice (as in Settings); absent: not named there (the app's own bookkeeping). */
  said?: string;
  /** The localStorage key. */
  key: string;
  /** Kept in storage as JSON ('json') or as the plain string a number or word makes ('text'). */
  format: 'json' | 'text';
  /** The value if it is well formed, else undefined, which drops it. */
  clean(value: unknown): unknown;
  /** Make the open page show a restored value, where that is cheap. Returns true when only a reload does. */
  apply?(value: unknown): boolean | void;
  /** Merge a restored value into the stored one, in place of writing it over it and `apply`. */
  merge?(value: unknown): void;
  /** With `merge`: whether merging the value would change anything here, for Add's preview (D-054). */
  wouldChange?(value: unknown): boolean;
  /** Kept in a backup, never restored from one. */
  backupOnly?: true;
  /** Not a setting but the reader's own reading and picks (places in books, chapters read...): a restore names it apart
   * from the settings it changed (D-025), with `said` in the plural ("your places in books"). */
  record?: true;
  /** Read the value from where it is kept, when that is not localStorage under `key`. */
  read?(): unknown;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === 'string' && value !== '';
/** A code of the app's language list ('nb', not 'no'). */
const isLanguage = (value: unknown): value is string => typeof value === 'string' && appLanguage(value) === value;

/** Keep the entries of a per-language object whose key is a language and whose value `clean` accepts; undefined when nothing is left. */
function cleanMap(value: unknown, clean: (entry: unknown) => unknown): Record<string, unknown> | undefined {
  if (!isObject(value)) return undefined;
  const result: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value)) {
    const cleaned = isLanguage(key) ? clean(entry) : undefined;
    if (cleaned !== undefined) result[key] = cleaned;
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

/** The languages whose table of word forms is turned off ({ "es": "off" }); undefined when none is. */
function cleanFormTables(value: unknown): Record<string, 'off'> | undefined {
  if (!isObject(value)) return undefined;
  const off = Object.entries(value).filter(([code, state]) => /^[a-z]{2,3}$/i.test(code) && state === 'off');
  return off.length > 0 ? Object.fromEntries(off.map(([code]) => [code, 'off' as const])) : undefined;
}

type BookLanguage = { book: string; language: string };

/** As state.ts keeps the list. */
const BOOK_LANGUAGES_KEY = 'hilight-book-languages';
const BOOK_LANGUAGES_MAX = 200;

function cleanBookLanguages(value: unknown): BookLanguage[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const entries = value
    .filter((e): e is BookLanguage => isObject(e) && isText(e.book) && isLanguage(e.language))
    .map((e) => ({ book: e.book, language: e.language }))
    .slice(0, BOOK_LANGUAGES_MAX);
  return entries.length > 0 ? entries : undefined;
}

/** Restored choices replace this device's for the same book; the device's order is kept and restored books for which it has none come after it. */
function mergeBookLanguages(value: unknown): void {
  const restored = new Map((value as BookLanguage[]).map((e) => [e.book, e.language]));
  const stored = cleanBookLanguages(readJson(BOOK_LANGUAGES_KEY)) ?? [];
  const merged = stored.map((e) => ({ book: e.book, language: restored.get(e.book) ?? e.language }));
  const known = new Set(stored.map((e) => e.book));
  for (const [book, language] of restored) if (!known.has(book)) merged.push({ book, language });
  writeStored(BOOK_LANGUAGES_KEY, JSON.stringify(merged.slice(0, BOOK_LANGUAGES_MAX)));
}

/** A place's book and edition: two editions of one book keep a place each (R22, graham-1). */
const placeOf = (e: BookPosition): string => `${e.book}\u0000${e.edition ?? ''}`;

/** The entries isBookPosition accepts; the first entry for a book's edition counts. */
function cleanBookPositions(value: unknown): BookPosition[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const seen = new Set<string>();
  const entries = value
    .filter(isBookPosition)
    .filter((e) => !seen.has(placeOf(e)) && seen.add(placeOf(e)))
    .map((e) => {
      const entry: BookPosition = { book: e.book, sectionIndex: e.sectionIndex, scrollFraction: e.scrollFraction };
      for (const field of ['textOffset', 'lineShift', 'edition', 'sentence', 'chapter'] as const) if (e[field] !== undefined) Object.assign(entry, { [field]: e[field] });
      return entry;
    })
    .slice(0, BOOK_POSITIONS_MAX);
  return entries.length > 0 ? entries : undefined;
}

/** As mergeBookLanguages: a restored place replaces this device's for the same book and edition, and other books keep theirs. */
function mergeBookPositions(value: unknown): void {
  const restored = new Map((value as BookPosition[]).map((e) => [placeOf(e), e]));
  const stored = cleanBookPositions(readJson(BOOK_POSITIONS_KEY)) ?? [];
  const merged = stored.map((e) => restored.get(placeOf(e)) ?? e);
  const known = new Set(stored.map(placeOf));
  for (const [place, e] of restored) if (!known.has(place)) merged.push(e);
  writeStored(BOOK_POSITIONS_KEY, JSON.stringify(merged.slice(0, BOOK_POSITIONS_MAX)));
}

function readJson(key: string): unknown {
  try {
    return JSON.parse(readStored(key) ?? 'null') as unknown;
  } catch {
    return undefined;
  }
}

/**
 * Every localStorage key a backup holds, and no other: add a setting here and
 * it is backed up and restored. The last lookups (hilight-encounters), the
 * practice records (hilight-practice) and those of saved phrases
 * (hilight-practice-phrase-records) are kept in the file's `lookups`,
 * `practice` and `phrasePractice`, not here, because they merge word by word.
 * A file from before 7 Dec 2026 may also hold `phraseWordPractice` and the
 * setting practicePhraseWordCards, for practice cards that were never offered:
 * both are ignored. What is left out on purpose, and why, is listed in left-out-of-backup.ts.
 * (The saved book, the definition cache and the downloaded data are in IndexedDB and the Cache API, not here.)
 * The converted list says "this device's saved words were moved to the
 * analyser's keys". Restored words may be in either form, so each device
 * decides for itself: the move runs once on the first start of the analyser,
 * leaves words that are already in dictionary form alone, and offers an undo.
 */
const SETTINGS: Setting[] = [
  // Its shape belongs to corrections.ts, which merges a restored list into the stored one as it does a new correction.
  {
    name: 'corrections',
    key: 'hilight-corrections',
    format: 'json',
    clean: (v) => cleanMap(parseAllCorrections(v), (e) => e),
    merge: (v) => mergeCorrections(v as Record<string, Corrections>),
  },
  { name: 'bookLanguages', key: BOOK_LANGUAGES_KEY, format: 'json', clean: cleanBookLanguages, merge: mergeBookLanguages },
  // Which way each vertical book is read (story V4): merged as the books' languages are.
  { name: 'bookDirections', key: BOOK_DIRECTIONS_KEY, format: 'json', clean: cleanDirections, merge: mergeDirections },
  { name: 'bookPositions', said: 'your places in books', record: true, key: BOOK_POSITIONS_KEY, format: 'json', clean: cleanBookPositions, merge: mergeBookPositions },
  // The chapters read to their end, Finished, and where each story starts and ends (stories RK1, RK3): merged so that nothing read is lost.
  { name: 'bookReading', said: 'the chapters you have read', record: true, key: BOOK_READING_KEY, format: 'json', clean: cleanBookReading, merge: mergeBookReading },
  // The reading diary (story RD1): merged sitting by sitting, the one that ended later winning.
  {
    name: 'diary',
    key: DIARY_KEY,
    format: 'json',
    // Kept in IndexedDB since R22, read into memory at start (diary/sittings.ts); makeBackup and restore wait for it.
    read: () => readSittings(),
    clean: (v) => {
      const kept = cleanSittings(v);
      return kept.length > 0 ? kept : undefined;
    },
    merge: (v) => {
      const merged = mergeSittings(readSittings(), v as Sitting[]);
      writeSittings(merged);
      sittings.value = merged;
    },
  },
  // Words put outside the levels with Not for me (sorting pile, story SP11): merged as a union.
  {
    name: 'sortFirstShown',
    key: SORT_FIRST_KEY,
    format: 'json',
    clean: (v) => (Array.isArray(v) && v.some(isLanguage) ? v.filter(isLanguage) : undefined),
    merge: (v) => mergeShown(v as string[]),
  },
  // The spelling each word was first met with, where its key leaves out vowel marks (Arabic): a word shown here keeps its own.
  // Spellings the reader reads as another word (forms.readAs: "aguanta" as aguantar): a spelling read here keeps its reading.
  { name: 'readAs', key: READ_AS_KEY, format: 'json', clean: cleanReadings, merge: (v) => mergeReadings(v as Record<string, Record<string, string>>) },
  { name: 'shownForms', key: SHOWN_FORMS_KEY, format: 'json', clean: cleanShownForms, merge: (v) => mergeShownForms(v as Record<string, Record<string, string>>) },
  { name: 'notForMe', key: NOT_FOR_ME_KEY, format: 'json', clean: cleanNotForMe, merge: (v) => mergeNotForMe(v as Record<string, string[]>) },
  // Words a tap marked, still waiting for their own level (QM4): per word, the newer note wins.
  { name: 'quickMarks', key: QUICK_MARKS_KEY, format: 'json', clean: cleanQuickMarks, merge: (v) => mergeQuickMarks(v as Parameters<typeof mergeQuickMarks>[0]) },
  // The reader's word lists (TP1): a list on both keeps this device's name and holds the words of both.
  { name: 'wordLists', key: WORD_LISTS_KEY, format: 'json', clean: cleanWordLists, merge: (v) => mergeWordLists(v as Parameters<typeof mergeWordLists>[0]) },
  // The languages whose words were marked, or gone through, under today's rule for a spelling of several words.
  { name: 'levelsKeptShown', key: KEPT_SHOWN_KEY, format: 'json', record: true, clean: cleanKeptShown, merge: (v) => mergeKeptShown(v as Record<string, string>) },
  // Practice sessions the reader made and kept (TP6): those this device lacks are added.
  { name: 'practiceSessions', key: PRACTICE_SESSIONS_KEY, format: 'json', clean: cleanSessions, merge: (v) => mergeSessions(v as Parameters<typeof mergeSessions>[0]) },
  // Which languages' words are under the pack's dictionary forms, and since when words were marked without it: taken in with the words (takeInPackWords).
  { name: 'wordsMovedToPack', key: CONVERTED_KEY, format: 'json', record: true, clean: cleanConverted, merge: () => {} },
  { name: 'markedWithoutPack', key: MARKED_WITHOUT_PACK_KEY, format: 'json', record: true, clean: cleanMarkedWithoutPack, merge: () => {} },
  // Words of both Japanese packs may be among the reader's: those words stay as marked with either pack.
  { name: 'bothJapanesePacks', key: BOTH_JAPANESE_PACKS_KEY, format: 'text', record: true, clean: cleanBothPacks, apply: () => void bothPacksFromBackup.value++ },
  { name: 'analysers', key: 'hilight-analysers', format: 'json', clean: (v) => cleanMap(v, (e) => (e === 'yes' || e === 'no' ? e : undefined)) },
  {
    // A restored address would send every lookup in that language to the server of whoever made the file.
    name: 'dictionaries',
    key: 'hilight-dict-settings',
    format: 'json',
    clean: (v) =>
      cleanMap(v, (e) =>
        isObject(e) && isText(e.urlTemplate) && (e.provider === undefined || e.provider === 'custom')
          ? { provider: 'custom', urlTemplate: e.urlTemplate }
          : undefined,
      ),
    backupOnly: true,
  },
  // "Share anonymous usage data" turned off goes with the reader's words to a new device or a restore (promise
  // N-Settings-01). Only the choice travels, not the day last counted, and a restore never turns counting back on.
  {
    name: 'visitCount',
    said: 'sharing anonymous usage data (turned off)',
    key: VISIT_COUNT_KEY,
    format: 'json',
    read: () => (visitCountOn.peek() ? undefined : { off: true }),
    clean: (v) => (isObject(v) && v.off === true ? { off: true } : undefined),
    merge: () => setVisitCount(false),
    wouldChange: () => visitCountOn.peek(),
  },
  {
    name: 'fontSize',
    said: 'text size',
    key: FONT_SIZE_KEY,
    format: 'text',
    clean: (v) => {
      const n = typeof v === 'string' ? Number.parseFloat(v) : v;
      return typeof n === 'number' && Number.isFinite(n) ? Math.min(FONT_SIZE.max, Math.max(FONT_SIZE.min, n)) : undefined;
    },
    apply: (v) => {
      fontSize.value = v as number;
    },
  },
  {
    name: 'lineSpacing',
    said: 'line spacing',
    key: 'hilight-line-spacing',
    format: 'text',
    clean: (v) => (isLineSpacing(v) ? v : undefined),
    apply: (v) => {
      lineSpacing.value = v as LineSpacing;
    },
  },
  {
    name: 'justify',
    said: 'justify text',
    key: 'hilight-justify',
    format: 'text',
    clean: (v) => (isJustify(v) ? v : undefined),
    apply: (v) => {
      justify.value = v as Justify;
    },
  },
  {
    // Still kept in a backup (and written by this version) so that an older version restores the same look; the
    // Unknown level's style says it now, so a restored value is applied to the configuration after the loop below.
    name: 'markUnknown',
    key: MARK_UNKNOWN_KEY,
    format: 'text',
    clean: (v) => (v === 'on' || v === 'off' ? v : undefined),
  },
  {
    // A preference: a restored configuration replaces this device's. Words keep their ids either way (see levels/config.ts).
    name: 'levels',
    said: 'levels and how they look',
    key: LEVELS_KEY,
    format: 'json',
    clean: (v) => validLevels(v) ?? undefined,
    apply: (v) => {
      levels.value = v as LevelConfig;
    },
  },
  {
    name: 'theme',
    said: 'colours',
    key: THEME_KEY,
    format: 'text',
    clean: (v) => (isTheme(v) ? v : undefined),
    apply: (v) => {
      theme.value = v as Theme;
    },
  },
  {
    name: 'fetchAhead',
    said: 'download definitions ahead',
    key: FETCH_AHEAD_KEY,
    format: 'text',
    clean: (v) => (isFetchAheadValue(v) ? v : undefined),
    apply: (v) => {
      fetchAheadSetting.value = v as FetchAheadValue;
    },
  },
  {
    // The open book was read in the current language, so a different one waits for a reload.
    name: 'wordModeAllWords',
    said: 'go to every word, Known words too',
    key: STOP_AT_KNOWN_KEY,
    format: 'text',
    clean: (v) => (v === 'on' || v === 'off' ? v : undefined),
    apply: (v) => {
      stopAtKnown.value = v === 'on';
    },
  },
  {
    name: 'wordModeMoveOn',
    said: 'move on to the next word',
    key: MOVE_AFTER_MARK_KEY,
    format: 'text',
    clean: (v) => (v === 'on' || v === 'off' ? v : undefined),
    apply: (v) => {
      moveAfterMark.value = v === 'on';
    },
  },
  {
    name: 'wordSheetDefinition',
    said: 'show the definition',
    key: DEFINITION_SHOWN_KEY,
    format: 'text',
    clean: (v) => (v === 'always' || v === 'tap' ? v : undefined),
    apply: (v) => {
      definitionShown.value = v === 'tap' ? 'tap' : 'always';
    },
  },
  {
    name: 'readingHand',
    said: 'the hand you read with',
    key: READING_HAND_KEY,
    format: 'text',
    clean: (v) => (v === 'right' || v === 'left' ? v : undefined),
    apply: (v) => {
      readingHand.value = v === 'left' ? 'left' : 'right';
    },
  },
  {
    name: 'practiceStartSteps',
    said: 'how practice starts',
    key: START_STEPS_KEY,
    format: 'json',
    clean: (v) => {
      // Kept as stored, each step under its code (steps.ts, storedStep).
      const steps = cleanStartSteps(v);
      return Object.keys(steps).length > 0 ? storedStartSteps(steps) : undefined;
    },
    apply: (v) => {
      chosenStartSteps.value = cleanStartSteps(v);
    },
  },
  {
    name: 'practicePhrases',
    said: 'saved phrases in practice',
    key: PRACTICE_PHRASES_KEY,
    format: 'text',
    clean: (v) => readPhraseOrder(v),
    apply: (v) => {
      practicePhrases.value = readPhraseOrder(v) ?? 'mixed';
    },
  },
  {
    name: 'practiceMovesLevels',
    said: 'let Practice move words between levels',
    key: PRACTICE_MOVES_LEVELS_KEY,
    format: 'text',
    clean: (v) => (v === 'on' || v === 'off' ? v : undefined),
    apply: (v) => {
      practiceMovesLevels.value = v !== 'off';
    },
  },
  {
    name: 'showLastLookup',
    said: 'the sentence where you last looked a word up',
    key: 'hilight-last-seen',
    format: 'text',
    clean: (v) => (v === 'on' || v === 'off' ? v : undefined),
    apply: (v) => {
      showLastSeen.value = v === 'on';
    },
  },
  {
    name: 'wordParts',
    said: 'the parts of long words',
    key: WORD_PARTS_KEY,
    format: 'text',
    clean: (v) => (v === 'on' || v === 'off' ? v : undefined),
    apply: (v) => {
      showsWordParts.value = v === 'on';
    },
  },
  {
    name: 'showHanja',
    said: 'Hanja behind Korean words',
    key: SHOW_HANJA_KEY,
    format: 'text',
    clean: (v) => (v === 'yes' || v === 'no' ? v : undefined),
    apply: (v) => {
      showsHanja.value = v === 'yes';
    },
  },
  {
    name: 'bottomBar',
    said: 'the bottom bar',
    key: BOTTOM_BAR_KEY,
    format: 'text',
    clean: (v) => (isBottomBarShows(v) ? v : undefined),
    apply: (v) => {
      bottomBarShows.value = v as BottomBarShows;
    },
  },
  {
    name: 'bottomBarKnown',
    // Its own name, as Settings gives it: a change to both bottom bar settings is said as two (D-025).
    said: 'how much of the book you know in the bottom bar',
    key: BOTTOM_BAR_KNOWN_KEY,
    format: 'text',
    clean: (v) => (isBottomBarKnown(v) ? v : undefined),
    apply: (v) => {
      if (isBottomBarKnown(v)) bottomBarKnown.value = v;
    },
  },
  {
    name: 'topStrip',
    said: 'the strip at the top of the page',
    key: TOP_STRIP_KEY,
    format: 'text',
    clean: (v) => (isTopStrip(v) ? v : undefined),
    apply: (v) => {
      if (isTopStrip(v)) topStrip.value = v;
    },
  },
  {
    name: 'coverLearning',
    said: 'cover the definition of Learning words',
    key: COVER_LEARNING_KEY,
    format: 'text',
    clean: (v) => (v === 'on' || v === 'off' ? v : undefined),
    apply: (v) => {
      coverLearning.value = v === 'on';
    },
  },
  {
    name: 'strongerMarks',
    said: 'thicker underlines',
    key: STRONGER_MARKS_KEY,
    format: 'text',
    clean: (v) => (v === 'on' || v === 'off' ? v : undefined),
    apply: (v) => {
      chosenStrongerMarks.value = v === 'on';
    },
  },
  {
    name: 'tapChangesLevel',
    said: 'when you click a word',
    key: TAP_CHANGES_LEVEL_KEY,
    format: 'text',
    clean: (v) => (v === 'on' || v === 'off' ? v : undefined),
    apply: (v) => {
      clickChangesLevel.value = v === 'on';
    },
  },
  {
    // Languages whose table of word forms is turned off, { "es": "off" }. A restore turns off the languages it lists and
    // leaves the others as they are on this device. A table in use stops being used when the page is loaded again.
    name: 'wordForms',
    said: 'word forms',
    key: FORM_TABLES_KEY,
    format: 'json',
    clean: cleanFormTables,
    merge: (v) => writeStored(FORM_TABLES_KEY, JSON.stringify({ ...(cleanFormTables(readJson(FORM_TABLES_KEY)) ?? {}), ...(v as Record<string, 'off'>) })),
    wouldChange: (v) => Object.keys(v as object).some((code) => cleanFormTables(readJson(FORM_TABLES_KEY))?.[code] !== 'off'),
    apply: (v) => {
      const off = Object.fromEntries(Object.keys(v as object).map((code) => [code, true as const]));
      formTablesOff.value = { ...formTablesOff.value, ...off };
      return true;
    },
  },
  // Added 14 Dec 2026 (launch checklist 1.7): the reader's choices and picks that a backup did not hold yet.
  { name: 'sensePicks', said: 'the definitions you picked', record: true, key: SENSE_PICKS_KEY, format: 'json', clean: cleanSensePicks, merge: (v) => mergeSensePicks(v as Record<string, string>) },
  { name: 'bookTitles', said: 'the titles you gave books', record: true, key: BOOK_TITLES_KEY, format: 'json', clean: cleanBookTitles, merge: (v) => mergeBookTitles(v as Record<string, string>) },
  {
    name: 'formsLeft',
    said: 'the words whose forms you left as they are',
    record: true,
    key: FORMS_LEFT_KEY,
    format: 'json',
    read: () => allFormsLeft(LANGUAGES.map(({ code }) => code)),
    clean: cleanFormsLeft,
    merge: (v) => mergeFormsLeft(v as Record<string, string[]>),
  },
  { name: 'sortedByHand', key: SORTED_KEY, format: 'json', clean: cleanSorted, merge: (v) => mergeSorted(v as Record<string, string[]>) },
  {
    name: 'sounds',
    said: 'sound',
    key: SOUNDS_KEY,
    format: 'text',
    clean: (v) => (v === 'on' || v === 'off' ? v : undefined),
    apply: (v) => {
      soundsOn.value = v === 'on';
    },
  },
  {
    name: 'vibration',
    said: 'vibration',
    key: VIBRATION_KEY,
    format: 'text',
    clean: (v) => (v === 'on' || v === 'off' ? v : undefined),
    apply: (v) => {
      vibrationOn.value = v === 'on';
    },
  },
  {
    name: 'readAloud',
    said: 'reading words aloud when you open them',
    key: READ_ALOUD_KEY,
    format: 'text',
    clean: (v) => (v === 'on' || v === 'off' ? v : undefined),
    apply: (v) => {
      readsAloud.value = v === 'on';
    },
  },
  {
    name: 'listenVoice',
    said: 'your choice of voice for reading aloud',
    key: LISTEN_VOICE_KEY,
    format: 'text',
    clean: (v) => (v === 'device' || v === 'hilight' ? v : undefined),
    apply: (v) => {
      listenVoiceChoice.value = v as 'device' | 'hilight';
    },
  },
  {
    name: 'chineseVariant',
    said: 'the characters Chinese is written in',
    key: CHINESE_VARIANT_KEY,
    format: 'text',
    clean: (v) => (v === 'tw' || v === 'cn' ? v : undefined),
    apply: (v) => {
      chineseVariant.value = v as 'tw' | 'cn';
    },
  },
  {
    name: 'chineseReadings',
    said: 'how Chinese readings are written',
    key: CHINESE_READING_KEY,
    format: 'text',
    clean: (v) => (v === 'pinyin' || v === 'zhuyin' || v === 'both' ? v : undefined),
    apply: (v) => {
      chineseReadingStyle.value = v as 'pinyin' | 'zhuyin' | 'both';
    },
  },
  {
    name: 'defaultBookLanguage',
    said: 'the language for books whose file does not name one',
    key: DEFAULT_BOOK_LANGUAGE_KEY,
    format: 'text',
    clean: (v) => (isLanguage(v) ? v : undefined),
    apply: (v) => {
      defaultBookLanguage.value = v as string;
    },
  },
  {
    name: 'touchGestures',
    said: 'when you tap a word',
    key: GESTURE_SCHEME_KEY,
    format: 'text',
    clean: (v) => (OFFERED_SCHEMES.includes(v as GestureScheme) ? v : undefined),
    apply: (v) => {
      gestureScheme.value = v as GestureScheme;
    },
  },
  {
    name: 'practiceSize',
    said: 'how many words each practice has',
    key: SESSION_SIZE_KEY,
    format: 'text',
    clean: (v) => (v === 'all' || SESSION_SIZES.includes(Number(v) as SessionSize) ? v : undefined),
    apply: (v) => {
      sessionSize.value = readPracticeSize(v);
    },
  },
  {
    name: 'sortSize',
    said: 'how many words you sort at a time',
    key: SORT_SIZE_KEY,
    format: 'text',
    clean: (v) => (SESSION_SIZES.includes(Number(v) as SessionSize) ? v : undefined),
    apply: (v) => {
      sortSize.value = readSessionSize(v);
    },
  },
  {
    name: 'readPastKnown',
    said: 'mark the underlined words on a page Known when you turn it',
    key: READ_PAST_KEY,
    format: 'text',
    clean: (v) => (v === 'on' || v === 'off' ? v : undefined),
    apply: (v) => {
      readPastKnown.value = v === 'on';
    },
  },
  {
    name: 'backupReminder',
    said: 'remind me to back up',
    key: BACKUP_REMIND_KEY,
    format: 'text',
    clean: (v) => (v === 'on' || v === 'off' ? v : undefined),
    apply: (v) => {
      backupRemind.value = v === 'on';
    },
  },
  {
    name: 'backupNotes',
    said: 'include my notes in backups',
    key: BACKUP_NOTES_KEY,
    format: 'text',
    clean: (v) => (v === 'on' || v === 'off' ? v : undefined),
    apply: (v) => {
      backupNotes.value = v === 'on';
    },
  },
  {
    name: 'backupTimes',
    said: 'include my reading log in backups',
    key: BACKUP_TIMES_KEY,
    format: 'text',
    clean: (v) => (v === 'on' || v === 'off' ? v : undefined),
    apply: (v) => {
      backupTimes.value = v === 'on';
    },
  },
  {
    // Not applied here: the open book was read in the current language. The summary carries it (see restoreBackupFile).
    name: 'language',
    said: 'book language',
    key: 'hilight-lang',
    format: 'text',
    clean: (v) => (isLanguage(v) ? v : undefined),
  },
  {
    name: 'learningLanguage',
    said: 'the language you are learning',
    key: 'hilight-learning',
    format: 'text',
    clean: (v) => (isLanguage(v) ? v : undefined),
  },
];

/** The localStorage keys a backup holds: each setting's, and those of the records kept in the file's own fields. */
/** The names of the settings in a backup's `settings`, as the file holds them. */
export const BACKED_UP_SETTINGS: readonly string[] = SETTINGS.map(({ name }) => name);

export const BACKED_UP_KEYS: readonly string[] = [...SETTINGS.map(({ key }) => key), ...RECORD_KEYS];

/** The stored values a file saved by the safe start screen holds (index.html): HiLight's own keys with string values. */
function rawStorage(value: unknown): Record<string, string> {
  if (!isObject(value)) return {};
  return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] => entry[0].startsWith('hilight') && typeof entry[1] === 'string'));
}

/** JSON text read, or undefined where it is not JSON. */
function parsed(text: string | undefined): unknown {
  if (text === undefined) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

/** Each setting by its name in a backup, read from stored values as they were; each is cleaned as any setting is. */
function settingsFrom(raw: Record<string, string>): Record<string, unknown> {
  const settings: Record<string, unknown> = {};
  for (const { name, key, format } of SETTINGS) {
    if (raw[key] === undefined) continue;
    const value = format === 'json' ? parsed(raw[key]) : raw[key];
    if (value !== undefined) settings[name] = value;
  }
  return settings;
}

/** A backup's settings by name: those of a file saved by the safe start screen under `storage`, then its own. */
function givenSettings(data: Record<string, unknown>): Record<string, unknown> {
  return { ...settingsFrom(rawStorage(data.storage)), ...(isObject(data.settings) ? data.settings : {}) };
}

/**
 * The settings Add would change here, by the names Settings gives them (D-054): only those the backup holds with
 * another value than this device's. Records (places in books...) and settings that are never restored are left out.
 */
export function settingsThatChange(data: unknown): string[] {
  if (!isObject(data) || data.app !== 'hilight') return [];
  const given = givenSettings(data);
  const names: string[] = [];
  for (const setting of SETTINGS) {
    if (!setting.said || setting.record || setting.backupOnly) continue;
    const value = setting.clean(given[setting.name]);
    if (value === undefined) continue;
    const changes =
      setting.name === 'language'
        ? value !== language.peek()
        : setting.merge
          ? (setting.wouldChange?.(value) ?? false)
          : (setting.format === 'json' ? JSON.stringify(value) : String(value)) !== readStored(setting.key);
    if (changes && !names.includes(setting.said)) names.push(setting.said);
  }
  return names;
}

/** Rows in one of the app's languages; the vocabulary drops the rest of what is malformed (see importRows). */
function inKnownLanguage(rows: unknown[]): unknown[] {
  return rows.filter((row) => isObject(row) && isLanguage(row.language));
}

/**
 * Import word rows from a file: how many words were stored, and in how many
 * languages. Rows of a word's forms (from a file made before levels followed
 * dictionary forms) are joined under it as the languages load, and count once.
 */
/**
 * Merge a file's words: for each word, the level that changed last stays (story KW1, see vocab/newer-wins.ts).
 * `words` counts the words the file gave a level (new here, or newer in the file); `kept` those it held another level
 * for that changed later here, and stay.
 */
async function importWords(rows: unknown[], answer?: CopyAnswer): Promise<{ words: number; languages: number; kept: number }> {
  const valid = inKnownLanguage(rows).filter((row): row is VocabRow => isObject(row) && typeof row.word === 'string' && isStoredLevel(row.level));
  const byLanguage = new Map<string, VocabRow[]>();
  for (const row of valid) {
    const clean: VocabRow = { language: row.language, word: row.word, level: row.level, ...(typeof row.changed === 'number' && { changed: row.changed }) };
    addToGroup(byLanguage, row.language, clean);
  }
  let words = 0;
  let kept = 0;
  const languages = new Set<string>();
  const now = Date.now();
  for (const [language, languageRows] of byLanguage) {
    await vocabulary.load(language);
    // An older file may have "don’t" or Arabic كَتَبَ where words are now kept as "don't" and كتب (src/vocab/same-word.ts).
    for (const row of languageRows) rememberShownForm(language, spellingKeyOf(row.word, language), row.word);
    const straight = withWordKeys(languageRows, language, levelOrder).map((row): VocabRow => ({ language, ...row }));
    if (answer?.kind === 'replace' && answer.language === language) {
      const replace = planReplace(straight, wordsHere(language), vocabulary.saved(language), now);
      if (replace.entries.length === 0) continue;
      await vocabulary.set(language, replace.entries, { exact: true, dated: true });
      words += replace.added + replace.changeLevel;
      languages.add(language);
      continue;
    }
    // Replace touches one language: the others in the file are left as they are.
    if (answer?.kind === 'replace') continue;
    const picks = answer?.picks?.get(language);
    const plan = picks ? withPicks(language, planImport(language, straight, wordsHere(language), now), picks) : planImport(language, straight, wordsHere(language), now);
    kept += plan.keptHere;
    if (plan.rows.length === 0) continue;
    await vocabulary.importRows(plan.rows);
    words += plan.added + plan.newer;
    languages.add(language);
  }
  return { words, languages: languages.size, kept };
}

/** The languages of a file's word rows. */
function languagesOf(rows: unknown): string[] {
  return Array.isArray(rows) ? [...new Set(inKnownLanguage(rows).map((row) => (row as VocabRow).language))] : [];
}

/** This device's words of a language, as planImport reads them. */
export function wordsHere(language: string): WordsHere {
  // Rows are compared with rows: "dør", saved here for a door, is not what a page shows for "dør" ("dies", a form of dø).
  const levels = new Map(vocabulary.saved(language).map(({ word, level }) => [word, level]));
  return {
    level: (word) => levels.get(word) ?? 0,
    changedAt: (word) => vocabulary.changedAt(language, word),
    // A Chinese word's row may be its spelling in the other script (both-scripts.ts).
    key: (word) => (sharesScripts(language) ? vocabulary.levelWord(language, word) : levelForms.rowOf(language, word)),
  };
}

function readSetting({ key, format, read }: Setting): unknown {
  if (read) return read();
  try {
    const raw = readStored(key);
    if (raw === null) return undefined;
    return format === 'json' ? (JSON.parse(raw) as unknown) : raw;
  } catch {
    return undefined;
  }
}

/**
 * Every saved word for a backup, each with the date its level was set, so that a copy opened elsewhere keeps the newer
 * change (story KW1). A language in memory gives its words with this visit's changes on top, those the database
 * refused included (a forgotten word too). Any other is taken as stored, a language at a time, and not read into
 * memory: a backup (also the one made before each update) read every language's words in at once and kept them there
 * (Ane, 20 Dec 2026: "think of ways to avoid those crashes way before we reach the limit").
 */
async function backupWordRows(codes: ReadonlySet<string>): Promise<VocabRow[]> {
  const stored = await storedLanguages().catch(() => [...codes]);
  const rows: VocabRow[] = [];
  for (const language of new Set([...stored, ...[...codes].filter((code) => vocabulary.inMemory(code))])) {
    if (vocabulary.inMemory(language)) rows.push(...vocabulary.exportRows(language));
    else rows.push(...(await getWords(language).catch(() => [])));
  }
  return rows;
}

export async function makeBackup({ withBooks = false }: BackupOptions = {}): Promise<Backup> {
  await loadSittings();
  const settings: Record<string, unknown> = {};
  for (const setting of SETTINGS) {
    // The reading log's times stay on this device when the reader chose so (story KW15).
    if (setting.name === 'diary' && !backupTimes.peek()) continue;
    const value = setting.clean(readSetting(setting));
    if (value !== undefined) settings[setting.name] = value;
  }
  const codes = new Set<string>(LANGUAGES.map(({ code }) => code));
  const words = (await backupWordRows(codes)).map(({ language, word, level, changed, how }) => ({ language, word, level, ...(changed !== undefined && { changed }), ...(how !== undefined && { how }) }));
  // The same for phrases.
  const phraseRows = (await storedPhrases().catch(() => [])).filter((row) => !codes.has(row.language));
  await Promise.all([...codes].map((code) => phraseStore.load(code)));
  for (const code of codes) phraseRows.push(...phraseStore.exportRows(code));
  // And for notes.
  const noteRows = (await storedNotes().catch(() => [])).filter((row) => !codes.has(row.language));
  await Promise.all([...codes].map((code) => notes.load(code)));
  for (const code of codes) noteRows.push(...notes.exportRows(code));
  await loadPractice();
  // Notes stay on this device when the reader chose so (story KW15): word notes, and the notes on phrases.
  const withNotes = backupNotes.peek();
  return {
    app: 'hilight',
    backup: 1,
    created: new Date().toISOString(),
    device: thisDevice(),
    words,
    phrases: withNotes ? phraseRows : phraseRows.map(({ note: _note, ...row }) => row),
    notes: withNotes ? noteRows : [],
    lookups: storedLookups(),
    lookedUpForms: await lookedUpFormsFor(words),
    practice: storedPractice(),
    phrasePractice: storedPhrasePractice(),
    ...(withBooks ? { books: await backupBooks() } : {}),
    settings,
  };
}

/**
 * Put a parsed file back: words are merged (a restored level replaces the
 * stored one for the same word, other words stay), phrases likewise (a restored
 * phrase replaces the stored one with the same words, its note joined to the
 * stored one's), notes on words are joined to the notes here (both texts kept
 * when they differ), corrections and the
 * books' languages and reading places are merged likewise (see their
 * `merge`), last lookups and practice records are merged word by word and the
 * newer one stays (see backup-records.ts), each other setting present in the file replaces the stored one,
 * and custom dictionary addresses are left out. Throws BackupError for a file that is neither.
 */
export function restoreBackup(data: unknown, answer?: CopyAnswer): Promise<RestoreSummary> {
  // What a restore changes is not the reader's own use (see use-record.ts).
  return withoutCounting(() => restore(data, answer));
}

async function restore(data: unknown, answer?: CopyAnswer): Promise<RestoreSummary> {
  const replaced = answer?.kind === 'replace' ? { replaced: answer.language } : {};
  if (Array.isArray(data)) {
    return { kind: 'words', ...(await importWords(data, answer)), ...replaced, phrases: 0, notes: 0, lookups: 0, practice: 0, corrections: 0, settings: 0, reload: false, dictionariesSkipped: false };
  }
  if (!isObject(data) || data.app !== 'hilight' || typeof data.backup !== 'number') throw new BackupError(NOT_A_BACKUP);
  if (data.backup !== 1) throw new BackupError(NEWER_BACKUP);

  // A file saved by the safe start screen (index.html) holds the stored values as they were, under `storage`.
  // Replace is about one language's words (D-028, D-057): phrases, notes, practice records, books and settings stay
  // as they are here, so that Undo under Recent changes puts back all that Replace changed.
  if (answer?.kind === 'replace') {
    const words = await importWords(Array.isArray(data.words) ? data.words : [], answer);
    return { kind: 'backup', ...words, ...replaced, phrases: 0, notes: 0, lookups: 0, practice: 0, corrections: 0, settings: 0, reload: false, dictionariesSkipped: false };
  }
  const raw = rawStorage(data.storage);
  const given = givenSettings(data);
  await loadSittings();
  await takeLookedUpForms(data.lookedUpForms, isLanguage);
  const summary: RestoreSummary = {
    kind: 'backup',
    ...(await importWords(Array.isArray(data.words) ? data.words : [], answer)),
    ...replaced,
    // A file made before phrases existed has no field: nothing to merge.
    phrases: await phraseStore.importRows(Array.isArray(data.phrases) ? data.phrases : []),
    // Notes are joined to the notes here: a word with a different note keeps both texts.
    notes: await notes.importRows(Array.isArray(data.notes) ? inKnownLanguage(data.notes) : []),
    // Likewise for what was kept later: a file without the field has nothing to merge.
    lookups: mergeLookups(cleanLookups(data.lookups ?? parsed(raw[LOOKUPS_KEY]), isLanguage)),
    practice:
      (await mergeRecords(cleanPractice(data.practice ?? parsed(raw[PRACTICE_KEY]), isLanguage), PRACTICE_KEY)) +
      (await mergeRecords(cleanPractice(data.phrasePractice ?? parsed(raw[PHRASE_PRACTICE_KEY]), isLanguage), PHRASE_PRACTICE_KEY)),
    ...(await restoreShelf(cleanBackupBooks(data.books, isLanguage))),
    corrections: 0,
    settings: 0,
    settingNames: [],
    recordNames: [],
    reload: false,
    dictionariesSkipped: false,
  };
  if (summary.books) refreshShelf();
  for (const setting of SETTINGS) {
    const value = setting.clean(given[setting.name]);
    if (value === undefined) continue;
    if (setting.backupOnly) {
      summary.dictionariesSkipped = true;
      continue;
    }
    if (setting.name === 'language' && value !== language.value) summary.language = value as string;
    const was = readStored(setting.key);
    try {
      if (setting.merge) setting.merge(value);
      else writeStored(setting.key, setting.format === 'json' ? JSON.stringify(value) : String(value));
    } catch {
      continue;
    }
    if (setting.name === 'corrections') summary.corrections = countCorrections(value as Record<string, Corrections>);
    // A setting the file holds with the value it has here changed nothing, and is not said to (R22, stefan-6).
    // The book language in use already is no change either, whatever was stored.
    if (readStored(setting.key) === was || (setting.name === 'language' && value === language.value)) continue;
    if (setting.record) {
      if (setting.said) summary.recordNames!.push(setting.said);
    } else if (setting.name !== 'corrections') {
      summary.settings++;
      if (setting.said && !summary.settingNames!.includes(setting.said)) summary.settingNames!.push(setting.said);
    }
    if (setting.apply?.(value) === true) summary.reload = true;
  }
  restoreUnknownMark(given);
  if (Array.isArray(data.words)) takeInPackWords(inKnownLanguage(data.words) as VocabRow[], given);
  const goneThrough = cleanKeptShown(given.levelsKeptShown) ?? {};
  forgetKeptShown(languagesOf(data.words).filter((code) => !(code in goneThrough)));
  return summary;
}

/**
 * The file's books on the shelf, as many as it keeps (SHELF_MAX). The others are named in the message (R22 mats-3), and
 * their places kept with the other books' places, so that opening the file again goes on where the reader was.
 */
async function restoreShelf(books: BackupBook[]): Promise<Pick<RestoreSummary, 'books' | 'booksLeft'>> {
  const { added, left } = await restoreBackupBooks(books);
  if (left.length === 0) return { books: added };
  const places = left.map((b) => ({ book: b.id.replace(/\n\d+$/, ''), sectionIndex: b.sectionIndex, scrollFraction: b.scrollFraction }));
  const known = new Set((cleanBookPositions(readJson(BOOK_POSITIONS_KEY)) ?? []).map((e) => e.book));
  // A place this device has already for the book (read here since) stays.
  const missing = places.filter((p) => !known.has(p.book));
  if (missing.length > 0) mergeBookPositions(missing);
  return { books: added, booksLeft: left.map((b) => b.title || b.name) };
}

/**
 * A backup from before the Unknown level could be "No mark" holds the old switch ('off') and a configuration
 * that still underlines unknown words (or none): after restoring, unknown words must look as they did. A
 * backup from this version agrees with itself and is left as it is; one with the switch on and no
 * configuration of its own marks unknown words again on a device where they had no mark.
 */
function restoreUnknownMark(given: Record<string, unknown>): void {
  const mark = given.markUnknown;
  if (mark !== 'on' && mark !== 'off') return;
  if (mark === 'off') levels.value = migrateUnderlineSwitch(levels.value, 'off');
  else if (validLevels(given.levels) === null) levels.value = withUnknownMark(levels.value, true);
  writeStored(MARK_UNKNOWN_KEY, markUnknown.value ? 'on' : 'off');
}

/**
 * The books of the file not put back (R22 mats-3): which, why, and that their words and places are kept. " 7 books were
 * not put back, as HiLight keeps 6 books on a device: Niebla, Marianela, Pepita Jiménez and 4 more. Their words and your
 * places in them are kept: open their files again to read them."
 */
function booksLeftText(left: readonly string[] | undefined): string {
  if (!left || left.length === 0) return '';
  const named = left.length <= 3 ? left.map((t) => `“${t}”`) : [...left.slice(0, 3).map((t) => `“${t}”`), `${formatCount(left.length - 3)} more`];
  const list = named.length === 1 ? named[0] : `${named.slice(0, -1).join(', ')} and ${named.at(-1)}`;
  const books = left.length === 1 ? '1 book was' : `${formatCount(left.length)} books were`;
  const one = left.length === 1;
  return ` ${books} not restored (${list}), because HiLight keeps only ${SHELF_MAX} books on a device. Your words and your place in ${one ? 'it are' : 'them are'} kept. To read ${one ? 'it' : 'them'}, open ${one ? 'its file' : 'their files'} again.`;
}

/** "your places in books" as "Your places in books". */
function capitalised(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "a", "a and b", "a, b and c". */
function joinAnd(items: readonly string[]): string {
  return items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

/**
 * A finished restore in short, with the whole account (describeRestore) behind Details (nightly clutter review, 16 Dec:
 * seven grey lines on the start page's Backups card): "Added from the backup: 4,000 words." A short account stays whole.
 */
export function restoreMessage(summary: RestoreSummary): { message: string; detail?: string } {
  const whole = describeRestore(summary);
  if (whole.length <= SHORT_ENOUGH || summary.kind === 'words' || summary.replaced !== undefined || !whole.startsWith('Added from the backup: ')) return { message: whole };
  const plural = (n: number, noun: string) => `${formatCount(n)} ${noun}${n === 1 ? '' : 's'}`;
  const what = summary.words > 0 ? plural(summary.words, 'word') : whole.slice('Added from the backup: '.length).split(/,| and |\./)[0];
  const reload = whole.includes(' Reload the page to apply settings.') ? ' Reload the page to apply settings.' : '';
  const left = summary.booksLeft?.length ?? 0;
  const booksLeft = left === 0 ? '' : left === 1 ? ' 1 book was not restored.' : ` ${formatCount(left)} books were not restored.`;
  return { message: `Added from the backup: ${what}.${booksLeft}${reload}`, detail: whole };
}

/** A restore said in no more than this many characters, about two lines on a phone, is said whole. */
const SHORT_ENOUGH = 90;

/** The notice for a finished restore. */
export function describeRestore(summary: RestoreSummary): string {
  const plural = (n: number, noun: string) => `${formatCount(n)} ${noun}${n === 1 ? '' : 's'}`;
  if (summary.kind === 'words') {
    return summary.words === 0 ? 'No new words were found in that file.' : `Imported ${plural(summary.words, 'word')}.`;
  }
  if (summary.replaced !== undefined) return `Your ${languageName(summary.replaced)} words now match the backup. You can undo this under Recent changes.`;
  const parts: string[] = [];
  if (summary.words > 0) parts.push(`${plural(summary.words, 'word')} in ${plural(summary.languages, 'language')}`);
  if (summary.phrases > 0) parts.push(plural(summary.phrases, 'phrase'));
  if (summary.notes) parts.push(plural(summary.notes, 'note'));
  if (summary.books) parts.push(plural(summary.books, 'book'));
  if (summary.lookups > 0) parts.push(plural(summary.lookups, 'lookup'));
  if (summary.practice > 0) parts.push(plural(summary.practice, 'practice record'));
  if (summary.corrections > 0) parts.push(plural(summary.corrections, 'correction'));
  // Which settings changed, by the names Settings gives them; none is said when none changed (R22, stefan-6).
  const names = summary.settingNames ?? [];
  // Places in books and the chapters read are not settings, and are said apart from them (D-025).
  const records = summary.recordNames ?? [];
  const recordText = records.length > 0 ? ` ${capitalised(joinAnd(records))} were restored from the backup.` : '';
  const settings = recordText + (names.length > 0 ? ` Settings changed to match the backup: ${joinAnd(names)}.` : '');
  const skipped = (summary.dictionariesSkipped ? ' Your own dictionary links were not restored. To use them here, add them again in Settings.' : '') + booksLeftText(summary.booksLeft);
  const reload = (summary.reload || summary.language !== undefined) && (names.length > 0 || summary.settings > 0) ? ' Reload the page to apply settings.' : '';
  if (parts.length === 0) {
    if (settings) return settings.trimStart() + reload + skipped;
    return `Nothing new to add from this backup.${summary.kept ? ` ${plural(summary.kept, 'word')} you changed here after this backup was made stay as they are.` : ''}${skipped}`;
  }
  const kept = summary.kept ? ` ${plural(summary.kept, 'word')} you changed here after this backup was made ${summary.kept === 1 ? 'stays as it is' : 'stay as they are'}.` : '';
  return `Added from the backup: ${joinAnd(parts)}.` + kept + settings + reload + skipped;
}

/**
 * "HiLight words, iPhone, 9 Dec 2026, 20.15.json": the kind of device, the day and the time, so that copies from two
 * devices are told apart in a folder, and two made on one day neither overwrite each other nor look alike (R22,
 * stefan-5); never a person's name (story KW8). The time has a full stop, not a colon, which file names cannot hold.
 */
export function backupFileName(device: DeviceKind, at: Date): string {
  const day = at.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const time = `${String(at.getHours()).padStart(2, '0')}.${String(at.getMinutes()).padStart(2, '0')}`;
  // Every copy saved from Copies of your words holds the books too: one name for all of them.
  return `HiLight words, ${device}, ${day}, ${time}.json`;
}

/**
 * What a backup just made holds, said once it is handed to the browser:
 * "HiLight words, iPhone, 30 Nov 2026, 20.15.json holds 25 words, 1 phrase and 2 notes."
 * It does not say the file was saved: Safari on an iPhone still asks, and
 * the reader can say no. Words count every language's saved words; phrases
 * and notes likewise.
 */
export function describeBackup(backup: Pick<Backup, 'words' | 'phrases' | 'notes' | 'books'>, file: string | null): string {
  const plural = (n: number, noun: string) => `${formatCount(n)} ${noun}${n === 1 ? '' : 's'}`;
  // Each word once, as Vocabulary and Practice count them (src/vocab/word-count.ts): forms of one word kept apart are one.
  const byLanguage = new Map<string, VocabRow[]>();
  for (const row of backup.words) addToGroup(byLanguage, row.language, row);
  const counts = [...byLanguage].map(([language, rows]) => ({ language, n: rowsWordCount(language, rows) })).filter(({ n }) => n > 0);
  // With words in more than one language, each is named with its count, the most first (R23 nina-5: a reader of three
  // languages added the counts up in her head to trust that the newest one was in it).
  const parts = [wordsInLanguages(counts.sort((a, b) => b.n - a.n)), plural(backup.phrases.length, 'phrase'), plural(backup.notes?.length ?? 0, 'note')];
  if (backup.books) parts.push(plural(backup.books.length, 'book'));
  return `${file ?? 'It'} holds ${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}.`;
}

/** Where a backup's result is said: under its button in Settings → Data (MA4, MA7), or as a toast elsewhere. */
type MessageAt = { place: MessagePlace; key: string };

/**
 * The file's name as the result says it: not on the chapter end's card, which says the result in the room its question
 * took (press in place). With the file's dated name it ran to five lines on a phone, and Go on to … slid down from
 * under the finger (chapter-end:phoneBackUpAtTheChapterEndSaysWhatItSavedInPlace, 14 Dec). Settings names the file.
 */
function fileSaid(file: File, at?: MessageAt): string | null {
  return at?.place === 'request' ? null : file.name;
}

function notice(said: string | { message: string; detail?: string }, at?: MessageAt): void {
  const { message, detail } = typeof said === 'string' ? { message: said, detail: undefined } : said;
  if (at) sayInPlace(at.place, at.key, message, undefined, detail);
  else showNotice(message, detail);
}

function failure(message: string, at?: MessageAt): void {
  if (at) sayErrorInPlace(at.place, at.key, message);
  else showError(message);
}

/** Make a backup and hand it to the browser as a download, and say what it holds; the backup reminder starts counting again. */
export async function downloadBackup(options: BackupOptions = { withBooks: true }, at?: MessageAt): Promise<void> {
  try {
    const { backup, file } = await copyFile(options);
    download(file);
    backupMade();
    notice(`${downloadsHere()} ${describeBackup(backup, fileSaid(file, at))}`, at);
  } catch (error) {
    console.error('[vocab] backup failed:', error);
    failure(BACKUP_FAILED, at);
  }
}

async function copyFile(options: BackupOptions): Promise<{ backup: Backup; file: File }> {
  const backup = await sealBackup(await makeBackup(options));
  const name = backupFileName(thisDevice(), new Date());
  return { backup, file: new File([JSON.stringify(backup)], name, { type: 'application/json' }) };
}

function download(file: File): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
  // Withdrawn a minute later, not at once: some browsers read the file only after the click has returned, and Safari
  // only once the reader has tapped Download in its question.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * Save a copy of the words (story KW5). On a phone or tablet it goes straight on to the share sheet, since a copy left
 * in the same phone's Downloads is not safe; where the browser cannot send files, and on a computer, it downloads.
 */
export async function saveCopy(at?: MessageAt): Promise<void> {
  let made: { backup: Backup; file: File };
  try {
    // With the books, so that a cleared browser gets its shelf and reading places back too (step 1 walk, Gwen).
    made = await copyFile({ withBooks: true });
  } catch (error) {
    console.error('[vocab] backup failed:', error);
    failure(BACKUP_FAILED, at);
    return;
  }
  const { backup, file } = made;
  if (sendsCopies() && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      // The file alone: with a title, iPhone's Save to Files also saved a small text file holding the name
      // ("text 3.txt" beside the backup, Ane's iPhone, 18 Dec).
      await navigator.share({ files: [file] });
      backupMade();
      notice(`Sent. ${withSize(describeBackup(backup, fileSaid(file, at)), file.size)}`, at);
      return;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        // Earlier backups stay where they were sent: only with none is this device the only place (promise D-034).
        notice(lastCopySaved() === undefined ? `Nothing was sent. Your words are still only on ${deviceHere()}.` : 'Nothing was sent, so no new backup was made.', at);
        return;
      }
      // Sending failed: the copy is downloaded instead.
    }
  }
  download(file);
  backupMade();
  // Where it went (R16 D3), then what it holds.
  notice(`${downloadsHere()} ${withSize(describeBackup(backup, fileSaid(file, at)), file.size)}`, at);
}

/** "… holds 25 words, 1 phrase, 2 notes and 6 books (4.2 MB)." */
function withSize(said: string, bytes: number): string {
  return `${said.replace(/\.$/, '')} (${fileSize(bytes)}).`;
}

/** "4.2 MB", "380 KB": how big a copy is, since one with books can be too big for some email. */
export function fileSize(bytes: number): string {
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1000))} KB`;
}

/** What a copy holds for one language, and what opening it would do here (story KW3). */
export interface LanguagePreview {
  language: string;
  /** Words with a level in the copy. */
  inCopy: number;
  /** Words with a level on this device. */
  here: number;
  /** Words this device has no level for: added. */
  added: number;
  /** Words whose change in the copy is newer: they take its level. */
  newer: number;
  /** Words changed later here (or undated in the copy): they stay as they are. */
  keptHere: number;
  /** Known words here before and after. */
  knownBefore: number;
  knownAfter: number;
  /** Words with another level in the backup than here, each with both sides (KW10): the reader may pick per word. */
  clashes: Clash[];
  /** What replacing this language's words with the backup's would do (KW9). */
  replace: { changeLevel: number; added: number; removed: number; knownAfter: number };
}

/** What a copy is and what opening it would do, shown before anything changes (story KW3). */
export interface CopyPreview {
  /** When it was saved (ms), from the file. */
  savedAt?: number;
  /** The kind of device it was saved on, from the file. */
  device?: DeviceKind;
  /** An older word list holds words only. */
  kind: 'backup' | 'words';
  languages: LanguagePreview[];
  /** The latest change of a level here, in the copy's languages (ms). */
  lastChangeHere?: number;
  /** Saved phrases and books in the copy that are not on this device, which Add brings (promise D-052). */
  phrasesNew?: number;
  booksNew?: number;
  /** The settings Add would change to the backup's, by name (D-054); absent counts as none. */
  settingsChange?: string[];
}

/** The reader's answer to a preview: how to open it, or null to leave it. */
export type AskToOpen = (preview: CopyPreview) => Promise<CopyAnswer | null>;

function wordRowsOf(data: unknown): VocabRow[] {
  const rows = Array.isArray(data) ? data : isObject(data) && Array.isArray(data.words) ? data.words : [];
  return inKnownLanguage(rows).filter((row): row is VocabRow => isObject(row) && typeof row.word === 'string' && isStoredLevel(row.level));
}

/** The longest a restore's preview waits for a language's table of word forms before it counts without it. */
const TABLE_WAIT_MS = 5000;

/**
 * The language's table of word forms in use, or TABLE_WAIT_MS gone: the preview counts words as the screens will once
 * the table joins a form and its dictionary form. Restored on the start page, before any book opened the table, the
 * plan counted "durmiendo" here and "dormir" in the copy as two new words and promised Known 9 → 13; the screens then
 * showed 10 (walk of 21 Dec 2026). Only where this device has words of its own in the language: with none, nothing here
 * can be joined to the copy, and the table (with the level moves it starts) stays for the first book, not stacked on a
 * big restore (WebKit memory check: 30,000 words went over the restore's budget).
 */
async function tableOrWait(language: string): Promise<void> {
  if (!vocabulary.saved(language).some((w) => w.level !== 0)) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([offerFormTable(language).catch(() => {}), new Promise<void>((done) => (timer = setTimeout(done, TABLE_WAIT_MS)))]);
  clearTimeout(timer);
}

/** Plan a parsed copy against this device's words, changing nothing. */
export async function previewCopy(data: unknown, now = Date.now()): Promise<CopyPreview> {
  const rows = wordRowsOf(data);
  const byLanguage = new Map<string, VocabRow[]>();
  for (const row of rows) {
    const clean: VocabRow = { language: row.language, word: row.word, level: row.level, ...(typeof row.changed === 'number' && { changed: row.changed }) };
    addToGroup(byLanguage, row.language, clean);
  }
  const config = levels.peek();
  const known = config.at(-1)!.id;
  const languages: LanguagePreview[] = [];
  let lastChangeHere: number | undefined;
  for (const [language, languageRows] of byLanguage) {
    await vocabulary.load(language);
    await tableOrWait(language);
    const here = wordsHere(language);
    const plan = planImport(language, languageRows, here, now);
    const saved = vocabulary.saved(language).filter((w) => w.level !== 0);
    for (const { word } of saved) {
      const at = vocabulary.changedAt(language, word);
      if (at !== undefined && at > (lastChangeHere ?? 0)) lastChangeHere = at;
    }
    // Known words as every screen counts them (rule 8): each word once, names left out, before and after the plan.
    const knownIn = (rows: readonly WordLevel[]) => rowsWordCounts(language, rows, config).byLevel.get(known) ?? 0;
    const knownBefore = knownIn(saved);
    const knownAfter = knownIn(rowsAfter(saved, plan.rows));
    const replace = planReplace(languageRows, here, saved, now);
    const knownReplaced = knownIn(rowsAfter(saved, replace.entries));
    languages.push({
      language,
      inCopy: rowsWordCount(language, languageRows),
      // Each word once, as Vocabulary counts them (R22 mats-5: "Words on this iPhone 19,574" beside 19,575 elsewhere).
      here: rowsWordCount(language, saved),
      // New words as Vocabulary will count them: a form here and its dictionary form in the copy are one word.
      added: Math.max(0, rowsWordCount(language, rowsAfter(saved, plan.rows)) - rowsWordCount(language, saved)),
      newer: plan.newer,
      keptHere: plan.keptHere,
      knownBefore,
      knownAfter,
      clashes: plan.clashes,
      replace: { changeLevel: replace.changeLevel, added: replace.added, removed: replace.removed, knownAfter: knownReplaced },
    });
  }
  const created = isObject(data) && typeof data.created === 'string' ? Date.parse(data.created) : NaN;
  const device = isObject(data) && isDeviceKind(data.device) ? data.device : undefined;
  const settingsChange = settingsThatChange(data);
  return {
    kind: Array.isArray(data) ? 'words' : 'backup',
    languages,
    ...(Number.isFinite(created) && { savedAt: created }),
    ...(device && { device }),
    ...(lastChangeHere !== undefined && { lastChangeHere }),
    ...(await notHereYet(data)),
    ...(settingsChange.length > 0 && { settingsChange }),
  };
}

/** How many of the copy's saved phrases and books this device does not have yet. */
async function notHereYet(data: unknown): Promise<Pick<CopyPreview, 'phrasesNew' | 'booksNew'>> {
  if (!isObject(data)) return {};
  const rows: unknown[] = Array.isArray(data.phrases) ? data.phrases : [];
  const phrases = rows.flatMap((row) => {
    const clean = cleanPhrase(row);
    return clean && LANGUAGES.some(({ code }) => code === clean.language) ? [clean] : [];
  });
  await Promise.all([...new Set(phrases.map((row) => row.language))].map((code) => phraseStore.load(code)));
  const phrasesNew = phrases.filter((row) => !phraseStore.get(row.language, row.id)).length;
  const books = Array.isArray(data.books) ? data.books.filter(isObject) : [];
  const onShelf = books.length > 0 ? new Set((await shelfBooks().catch(() => [])).map((b) => b.id)) : new Set<string>();
  const booksNew = new Set(books.map((b) => b.id).filter((id) => typeof id === 'string' && !onShelf.has(id))).size;
  return { ...(phrasesNew > 0 && { phrasesNew }), ...(booksNew > 0 && { booksNew }) };
}

/** How every backup HiLight saves begins (see makeBackup): a file that begins so and does not parse was cut short. */
const BACKUP_START = /^\s*\{\s*"app"\s*:\s*"hilight"/;

/**
 * Whether a parsed word list or backup holds anything a restore could take: words that can be read, or for a backup,
 * its phrases, notes, lookups, practice, books or settings. One with none is refused before anything is offered.
 */
function holdsAnything(data: unknown): boolean {
  if (wordRowsOf(data).length > 0) return true;
  if (!isObject(data)) return false;
  const filled = (value: unknown) => (Array.isArray(value) ? value.length > 0 : isObject(value) && Object.keys(value).length > 0);
  return ['phrases', 'notes', 'lookups', 'practice', 'phrasePractice', 'books', 'settings'].some((field) => filled(data[field]));
}

/**
 * Restore the backup or word list the reader chose, and say what it brought
 * back, or why it could not. With `ask`, what it would do is shown first and
 * nothing changes unless the reader opens it (story KW3). Where no book is
 * open, `switchLanguage` (the app's own) switches to the language the file
 * chose at once, so that no reload is needed for it. Each language's changed
 * words are kept in Changes, where they can be undone for 30 days (KW4).
 * Returns whether the copy was opened.
 */
export async function restoreBackupFile(file: File, switchLanguage?: (code: string) => Promise<void>, at?: MessageAt, ask?: AskToOpen): Promise<boolean> {
  try {
    let data: unknown;
    const text = await file.text();
    try {
      data = JSON.parse(text);
    } catch {
      // A backup cut short (a download that stopped) is still a backup: it says so, not that it is another kind of file.
      throw new BackupError(BACKUP_START.test(text) ? DAMAGED_BACKUP : NOT_A_BACKUP);
    }
    if (!Array.isArray(data) && (!isObject(data) || data.app !== 'hilight' || typeof data.backup !== 'number')) throw new BackupError(NOT_A_BACKUP);
    // Checked before anything is shown: a newer backup was offered to Add from, as holding no words, and refused after.
    if (isObject(data) && data.backup !== 1) throw new BackupError(NEWER_BACKUP);
    if (isObject(data) && !(await backupIsWhole(data))) throw new BackupError(DAMAGED_BACKUP);
    if (!holdsAnything(data)) throw new BackupError(NOTHING_TO_RESTORE[Array.isArray(data) ? 'words' : 'backup']);
    const preview = ask ? await previewCopy(data) : null;
    const answer = ask && preview ? await ask(preview) : undefined;
    if (answer === null) return false;
    const before = await levelsBefore(data);
    let summary: RestoreSummary;
    try {
      summary = await restoreBackup(data, answer);
    } catch (error) {
      // A restore stopped halfway leaves no word changed.
      await putLevelsBack(before);
      throw error;
    }
    if (summary.language !== undefined && switchLanguage) {
      await switchLanguage(summary.language);
      delete summary.language;
    }
    const changed = levelsChangedSince(before);
    const said = restoreMessage(summary);
    // The undo puts word levels back; with none changed there is nothing for it to do.
    if (changed.length > 0) {
      const savedAt = isObject(data) && typeof data.created === 'string' ? Date.parse(data.created) : NaN;
      const device = isObject(data) && isDeviceKind(data.device) ? data.device : undefined;
      const cause = { kind: 'copy' as const, ...(Number.isFinite(savedAt) && { savedAt }), ...(device && { device }), ...(summary.replaced !== undefined && { replace: true }) };
      const ids = await Promise.all(
        changed.map(({ language, previous }) => {
          const now = new Map(vocabulary.saved(language).map(({ word, level }) => [word, level]));
          return recordChange(language, cause, previous, (word) => now.get(word) ?? 0);
        }),
      );
      // In Copies of your words, the line in Changes carries its Undo: one Undo, not two side by side.
      if (ask) notice(said, at);
      else showUndo(said.message, async () => {
        await putLevelsBack(before);
        for (const id of ids) if (id) await forgetChange(id);
      }, at, undefined, undefined, said.detail);
    } else notice(said, at);
    return true;
  } catch (error) {
    if (error instanceof BackupError) failure(error.message, at);
    else {
      console.error('[vocab] import failed:', error);
      failure('Could not restore that file. Your word levels are as they were, but phrases, notes or books from it may have been added. Try again, or choose another backup.', at);
    }
    return false;
  }
}

/** Each language's saved words (word to level and the date it was set), for the languages whose words a parsed file holds. */
type SavedLevels = Map<string, Map<string, { level: Level; changed?: number }>>;

async function levelsBefore(data: unknown): Promise<SavedLevels> {
  const rows = Array.isArray(data) ? data : isObject(data) && Array.isArray(data.words) ? data.words : [];
  const languages = new Set(inKnownLanguage(rows).map((row) => (row as VocabRow).language));
  const before: SavedLevels = new Map();
  for (const language of languages) {
    await vocabulary.load(language);
    before.set(
      language,
      new Map(
        vocabulary.saved(language).map(({ word, level }) => {
          const changed = vocabulary.changedAt(language, word);
          return [word, changed === undefined ? { level } : { level, changed }];
        }),
      ),
    );
  }
  return before;
}

/**
 * Put every word of those languages back to its level and date in `before`
 * (putBack): a word the restore added is forgotten again, a level it replaced
 * comes back with its own date. Phrases, notes, practice records and books it
 * added stay; they are merged (a phrase already here keeps its own level and definition), so nothing of the reader's
 * was lost to them.
 */
async function putLevelsBack(before: SavedLevels): Promise<void> {
  for (const { language, previous } of levelsChangedSince(before)) await putBack(vocabulary, language, previous);
}

/** Per language, the words whose level differs from `before`, each with its level there (0: not saved) and its date there. */
function levelsChangedSince(before: SavedLevels): { language: string; previous: { word: string; level: Level; changed?: number }[] }[] {
  return [...before].flatMap(([language, levels]) => {
    const now = vocabulary.saved(language);
    const was = (word: string): { word: string; level: Level; changed?: number } => ({ word, ...(levels.get(word) ?? { level: 0 }) });
    const previous = now.filter(({ word, level }) => levels.get(word)?.level !== level).map(({ word }) => was(word));
    // A word that is gone now (Replace removes words the backup does not hold) had its level before.
    const kept = new Set(now.map(({ word }) => word));
    for (const word of levels.keys()) if (!kept.has(word)) previous.push(was(word));
    return previous.length > 0 ? [{ language, previous }] : [];
  });
}
