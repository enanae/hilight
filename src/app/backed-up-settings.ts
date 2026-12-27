/** The settings and records a backup holds: how each is read, checked and put back. */
import { cleanShownForms, mergeShownForms, SHOWN_FORMS_KEY } from '../vocab/shown-forms';
import { DIARY_KEY, cleanSittings, mergeSittings, readSittings, writeSittings, type Sitting } from '../diary/sittings';
import { sittings } from './diary';
import { BOOK_DIRECTIONS_KEY, cleanDirections, mergeDirections } from './book-direction';
import { BOOK_READING_KEY, cleanBookReading, mergeBookReading } from './book-reading';
import { TOP_STRIP_KEY, isTopStrip, topStrip } from './top-strip';
import { BOTTOM_BAR_KEY, BOTTOM_BAR_KNOWN_KEY, bottomBarKnown, bottomBarShows, isBottomBarKnown, isBottomBarShows, type BottomBarShows } from './bottom-bar';
import { FETCH_AHEAD_KEY, fetchAheadSetting, isFetchAheadValue, type FetchAheadValue } from '../dictionary/settings';
import { readStored, writeStored } from '../storage';
import { cleanNotForMe, mergeNotForMe, NOT_FOR_ME_KEY } from '../vocab/not-for-me';
import { LEVELS_KEY, MARK_UNKNOWN_KEY, validLevels, type LevelConfig } from '../levels/config';
import type { Corrections } from '../text/corrections';
import { READ_AS_KEY, cleanReadings, mergeReadings } from '../phrases/forms';
import { mergeCorrections, parseAllCorrections } from './corrections';
import { RECORD_KEYS } from './backup-records';
import { moveAfterMark, MOVE_AFTER_MARK_KEY, stopAtKnown, STOP_AT_KNOWN_KEY } from './word-mode';
import { definitionShown, DEFINITION_SHOWN_KEY, readingHand, READING_HAND_KEY } from './word-sheet';
import { NEW_A_DAY_KEY, newADay, PAUSE_ABOVE_KEY, pauseAbove, readNewADay, readPauseAbove } from '../practice/new-words';
import { chosenStartSteps, cleanStartSteps, storedStartSteps, PRACTICE_MOVES_LEVELS_KEY, PRACTICE_PHRASES_KEY, practiceMovesLevels, practicePhrases, readPhraseOrder, readPracticeSize, readSessionSize, sessionSize, SESSION_SIZE_KEY, SESSION_SIZES, START_STEPS_KEY, type SessionSize } from '../practice/settings';
import { FORM_TABLES_KEY, formTablesOff } from './form-tables';
import { TAP_CHANGES_LEVEL_KEY, clickChangesLevel } from './level-ring';
import { STRONGER_MARKS_KEY, chosenStrongerMarks } from './mark-strength';
import { BACKUP_NOTES_KEY, BACKUP_REMIND_KEY, BACKUP_TIMES_KEY, backupNotes, backupRemind, backupTimes } from './backup-settings';
import { cleanSensePicks, mergeSensePicks, SENSE_PICKS_KEY } from './sense-picks';
import { BOOK_TITLES_KEY, cleanBookTitles, mergeBookTitles } from './book-titles';
import { allFormsLeft, cleanFormsLeft, FORMS_LEFT_KEY, mergeFormsLeft } from '../vocab/forms-left';
import { cleanSorted, mergeSorted, SORT_SIZE_KEY, sortSize, SORTED_KEY } from './sort';
import { LISTEN_VOICE_KEY, listenVoiceChoice, READ_ALOUD_KEY, readsAloud, SOUNDS_KEY, soundsOn, VIBRATION_KEY, vibrationOn } from '../sound/settings';
import { GESTURE_SCHEME_KEY, gestureScheme, OFFERED_SCHEMES } from './gesture-scheme';
import type { GestureScheme } from '../reader/gestures';
import { isStoredLevelNames, keepLevelNames, LEVEL_NAMES_KEY, type StoredLevelNames } from './level-names';
import { READ_PAST_KEY, readPastKnown } from './read-past';
import { mergeShown, SORT_FIRST_KEY } from './sort-first';
import { cleanQuickMarks, mergeQuickMarks, QUICK_MARKS_KEY } from '../vocab/quick-marks';
import { cleanWordLists, mergeWordLists, WORD_LISTS_KEY } from '../vocab/word-lists';
import { cleanSessions, mergeSessions, PRACTICE_SESSIONS_KEY } from '../practice/sessions';
import { cleanKeptShown, KEPT_SHOWN_KEY, mergeKeptShown } from './keep-shown-levels';
import { BOTH_JAPANESE_PACKS_KEY, bothPacksFromBackup, cleanBothPacks } from './both-japanese-packs';
import { cleanConverted, cleanMarkedWithoutPack, CONVERTED_KEY, MARKED_WITHOUT_PACK_KEY } from './marked-without-pack';
import { setVisitCount, visitCountOn, VISIT_COUNT_KEY } from './visit-count';
import {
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
  LANGUAGES,
  levels,
  lineSpacing,
  showLastSeen,
  showsHanja,
  SHOW_HANJA_KEY,
  showsWordParts,
  WORD_PARTS_KEY,
  coverLearning,
  COVER_LEARNING_KEY,
  theme,
  THEME_KEY,
  type BookPosition,
  type Justify,
  type LineSpacing,
  type Theme,
} from './state';
import { isObject, isText, isLanguage } from './backup-format';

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
export function cleanBookPositions(value: unknown): BookPosition[] | undefined {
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
export function mergeBookPositions(value: unknown): void {
  const restored = new Map((value as BookPosition[]).map((e) => [placeOf(e), e]));
  const stored = cleanBookPositions(readJson(BOOK_POSITIONS_KEY)) ?? [];
  const merged = stored.map((e) => restored.get(placeOf(e)) ?? e);
  const known = new Set(stored.map(placeOf));
  for (const [place, e] of restored) if (!known.has(place)) merged.push(e);
  writeStored(BOOK_POSITIONS_KEY, JSON.stringify(merged.slice(0, BOOK_POSITIONS_MAX)));
}

export function readJson(key: string): unknown {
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
export const SETTINGS: Setting[] = [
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
    name: 'levelNames',
    said: 'the names on the level buttons',
    key: LEVEL_NAMES_KEY,
    format: 'text',
    clean: (v) => (isStoredLevelNames(v) ? v : undefined),
    apply: (v) => keepLevelNames(v as StoredLevelNames),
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
    name: 'newWordsADay',
    said: 'how many new words are added to Practice each day',
    key: NEW_A_DAY_KEY,
    format: 'text',
    // Kept as stored: "0" is None.
    clean: (v) => (readNewADay(v) === undefined ? undefined : v),
    apply: (v) => {
      newADay.value = readNewADay(v) ?? newADay.value;
    },
  },
  {
    name: 'newWordsPauseAbove',
    said: 'when new words are paused in Practice',
    key: PAUSE_ABOVE_KEY,
    format: 'text',
    clean: (v) => (readPauseAbove(v) === undefined ? undefined : v),
    apply: (v) => {
      pauseAbove.value = readPauseAbove(v) ?? pauseAbove.value;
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
    said: 'the small bar beside ⋯ with the words in the book at each of your levels',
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

/** The names of the settings in a backup's `settings`, as the file holds them. */
export const BACKED_UP_SETTINGS: readonly string[] = SETTINGS.map(({ name }) => name);

/** The localStorage keys a backup holds: each setting's, and those of the records kept in the file's own fields. */
export const BACKED_UP_KEYS: readonly string[] = [...SETTINGS.map(({ key }) => key), ...RECORD_KEYS];

/** The stored values a file saved by the safe start screen holds (index.html): HiLight's own keys with string values. */
export function rawStorage(value: unknown): Record<string, string> {
  if (!isObject(value)) return {};
  return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] => entry[0].startsWith('hilight') && typeof entry[1] === 'string'));
}

/** JSON text read, or undefined where it is not JSON. */
export function parsed(text: string | undefined): unknown {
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
export function givenSettings(data: Record<string, unknown>): Record<string, unknown> {
  return { ...settingsFrom(rawStorage(data.storage)), ...(isObject(data.settings) ? data.settings : {}) };
}

export function readSetting({ key, format, read }: Setting): unknown {
  if (read) return read();
  try {
    const raw = readStored(key);
    if (raw === null) return undefined;
    return format === 'json' ? (JSON.parse(raw) as unknown) : raw;
  } catch {
    return undefined;
  }
}
