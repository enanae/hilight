/** Restoring a backup or a word list. */
import { settleLevelNamesAfterRestore } from './level-names';
import { mergeRecords, practiceStored, PHRASE_PRACTICE_KEY, PRACTICE_KEY } from '../practice/store';
import { rememberShownForm } from '../vocab/shown-forms';
import { spellingKeyOf } from '../text/word-key';
import { loadSittings, sittingsStored } from '../diary/sittings';
import { takeOverStored } from '../kept-setting';
import { readStored, writeLaterNow, writeStored } from '../storage';
import { addToGroup } from '../groups';
import { phraseStore } from '../phrases/store';
import { levelOrder, putBack, vocabulary } from '../vocab/vocabulary';
import { withWordKeys } from '../vocab/same-word';
import { planImport, planReplace, withPicks } from '../vocab/newer-wins';
import { isDeviceKind } from '../device-kind';
import { forgetChange, recordChange } from '../vocab/changes';
import { notes } from '../notes/notes';
import { MARK_UNKNOWN_KEY, migrateUnderlineSwitch, validLevels, withUnknownMark } from '../levels/config';
import type { Corrections } from '../text/corrections';
import { isStoredLevel, type Level, type VocabRow } from '../types';
import { countCorrections } from './corrections';
import { cleanLookups, cleanPractice, mergeLookups, LOOKUPS_KEY } from './backup-records';
import { takeLookedUpForms } from './backup-looked-up';
import { cleanBackupBooks, restoreBackupBooks, type BackupBook } from './backup-books';
import { backupIsWhole } from './backup-check';
import { cleanKeptShown, forgetKeptShown } from './keep-shown-levels';
import { forgetThaiParts } from './thai-words-apart';
import { takeInPackWords } from './marked-without-pack';
import { refreshShelf } from './shelf';
import { withoutCounting } from './use-record';
import { BOOK_POSITIONS_KEY, language, levels, markUnknown, showUndo } from './state';
import { type RestoreSummary, type CopyAnswer, BackupError, NOT_A_BACKUP, DAMAGED_BACKUP, NEWER_BACKUP, NOTHING_TO_RESTORE, isObject, isLanguage } from './backup-format';
import { cleanBookPositions, mergeBookPositions, readJson, SETTINGS, rawStorage, parsed, givenSettings, withoutSettings } from './backed-up-settings';
import { inKnownLanguage, wordRowsOf, languagesOf, wordsHere } from './backup-words';
import { restoreMessage, restMessage, type MessageAt, notice, failure } from './describe-backup';
import { type AskToOpen, previewCopy } from './preview-backup';
import { addingAlone, backupAdded, keepBackupUnderWay, takeUpBackup, type SavedLevels } from './backup-under-way';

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
    // Marked as the backup's with the words themselves: marked afterwards (recordChange), every word was written twice.
    await vocabulary.importRows(plan.rows, 'copy');
    words += plan.added + plan.newer;
    languages.add(language);
  }
  return { words, languages: languages.size, kept };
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
 * unless the reader keeps the settings here (`keepSettings`), and custom dictionary addresses are left out. Throws BackupError for a file that is neither.
 */
export async function restoreBackup(data: unknown, answer?: CopyAnswer): Promise<RestoreSummary> {
  // What vocabulary.importRows fetches is here before anything is changed: a lost connection cannot stop it halfway.
  await import('../vocab/import-rows');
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
  const keepSettings = answer?.keepSettings === true;
  const given = keepSettings ? withoutSettings(givenSettings(data)) : givenSettings(data);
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
    takeOverStored(setting.key);
    if (setting.apply?.(value) === true) summary.reload = true;
  }
  await settleLevelNamesAfterRestore(keepSettings || given.levelNames !== undefined);
  restoreUnknownMark(given);
  if (Array.isArray(data.words)) takeInPackWords(inKnownLanguage(data.words) as VocabRow[], given);
  const goneThrough = cleanKeptShown(given.levelsKeptShown) ?? {};
  forgetKeptShown(languagesOf(data.words).filter((code) => !(code in goneThrough)));
  forgetThaiParts(languagesOf(data.words));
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

/** The backup or word list in the file, checked; throws BackupError for one that cannot be restored. */
async function readBackupFile(file: File): Promise<unknown> {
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
  return data;
}

type SwitchLanguage = (code: string) => Promise<void>;

/**
 * Restore the backup or word list the reader chose, and say what it brought
 * back, or why it could not. With `ask`, what it would do is shown first and
 * nothing changes unless the reader opens it (story KW3). Where no book is
 * open, `switchLanguage` (the app's own) switches to the language the file
 * chose at once, so that no reload is needed for it. Each language's changed
 * words are kept in Changes, where they can be undone for 30 days (KW4).
 * Returns whether the copy was opened.
 */
export async function restoreBackupFile(file: File, switchLanguage?: SwitchLanguage, at?: MessageAt, ask?: AskToOpen): Promise<boolean> {
  try {
    const data = await readBackupFile(file);
    const preview = ask ? await previewCopy(data) : null;
    const answer = ask && preview ? await ask(preview) : undefined;
    if (answer === null) return false;
    await addingAlone(async () => {
      const before = await levelsBefore(data);
      await keepBackupUnderWay({ file, before, ...(answer && { answer }) });
      // In Copies of your words, the line in Changes carries its Undo: one Undo, not two side by side.
      await addBackup({ data, answer, before, switchLanguage, say: (summary, undo) => sayAdded(restoreMessage(summary), ask ? null : undo, at) });
    });
    return true;
  } catch (error) {
    sayNotAdded(error, at);
    return false;
  }
}

const NOT_ALL_ADDED = 'Not all of your backup could be added. To add the rest, open the backup file again on the Backups page.';

/**
 * At a start after HiLight was closed while a backup was being added: add it again from the beginning, before the
 * reader can change anything. What is in already is not added twice. A second try that is cut short too is not
 * repeated, as adding it may be what closes HiLight: the reader is told instead.
 */
export async function finishBackup(switchLanguage: SwitchLanguage): Promise<void> {
  try {
    await addingAlone(
      async () => {
        const kept = await takeUpBackup();
        if (kept === null) return;
        const data = kept === 'lost' ? null : await readBackupFile(kept.file);
        const answer = kept === 'lost' ? undefined : kept.answer;
        const markedSince = kept !== 'lost' && (await wordsMarkedSince(kept.at, data));
        // To replace the words now would take away what the reader has marked since, in another tab.
        if (kept === 'lost' || (answer?.kind === 'replace' && markedSince)) {
          await backupAdded();
          failure(NOT_ALL_ADDED);
          return;
        }
        const before = markedSince ? await levelsBefore(data) : kept.before;
        await addBackup({ data, answer, before, switchLanguage, say: (summary, undo) => sayAdded(restMessage(summary), undo) });
      },
      { orLeaveIt: true },
    );
  } catch (error) {
    sayNotAdded(error);
  }
}

interface Adding {
  data: unknown;
  answer: CopyAnswer | undefined;
  before: SavedLevels;
  switchLanguage: SwitchLanguage | undefined;
  /** Say what was added; `undo` puts the word levels back, and is null when none changed. */
  say(summary: RestoreSummary, undo: (() => Promise<void>) | null): void;
}

/** Add the backup, and forget what was kept of it (backup-under-way.ts) once every part of it is stored. */
async function addBackup({ data, answer, before, switchLanguage, say }: Adding): Promise<void> {
  let summary: RestoreSummary;
  try {
    summary = await restoreBackup(data, answer);
  } catch (error) {
    // A restore stopped halfway leaves no word changed.
    await putLevelsBack(before);
    await backupAdded();
    throw error;
  }
  if (summary.language !== undefined && switchLanguage) {
    await switchLanguage(summary.language);
    delete summary.language;
  }
  const undo = await recordChangedLevels(data, summary, before);
  await everythingStored();
  await backupAdded();
  say(summary, undo);
}

/** Resolves once what is written after a restore returns is stored too, or was refused (storage.ts says so). */
async function everythingStored(): Promise<void> {
  writeLaterNow();
  await Promise.all([practiceStored(), sittingsStored()]);
}

/** Keep each language's changed words in Changes. Returns how to put them back, or null when no level changed. */
async function recordChangedLevels(data: unknown, summary: RestoreSummary, before: SavedLevels): Promise<(() => Promise<void>) | null> {
  const changed = levelsChangedSince(before);
  if (changed.length === 0) return null;
  const savedAt = isObject(data) && typeof data.created === 'string' ? Date.parse(data.created) : NaN;
  const device = isObject(data) && isDeviceKind(data.device) ? data.device : undefined;
  const cause = { kind: 'copy' as const, ...(Number.isFinite(savedAt) && { savedAt }), ...(device && { device }), ...(summary.replaced !== undefined && { replace: true }) };
  const ids = await Promise.all(
    changed.map(({ language, previous }) => {
      const now = new Map(vocabulary.saved(language).map(({ word, level }) => [word, level]));
      return recordChange(language, cause, previous, (word) => now.get(word) ?? 0);
    }),
  );
  return async () => {
    await putLevelsBack(before);
    for (const id of ids) if (id) await forgetChange(id);
  };
}

function sayAdded(said: { message: string; detail?: string }, undo: (() => Promise<void>) | null, at?: MessageAt): void {
  if (undo) showUndo(said.message, undo, at, undefined, undefined, said.detail);
  else notice(said, at);
}

function sayNotAdded(error: unknown, at?: MessageAt): void {
  if (error instanceof BackupError) failure(error.message, at);
  else {
    console.error('[vocab] import failed:', error);
    failure('Could not restore that file. Your word levels are as they were, but phrases, notes or books from it may have been added. Try again, or choose another backup.', at);
  }
}

/** The saved words of the languages whose words a parsed file holds. */
async function levelsBefore(data: unknown): Promise<SavedLevels> {
  const languages = wordLanguagesOf(data);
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

/** The languages whose words a parsed file holds. */
function wordLanguagesOf(data: unknown): Set<string> {
  return new Set(inKnownLanguage(wordRowsOf(data)).map((row) => (row as VocabRow).language));
}

/** Whether a word of the file's languages has a level set after `at`: words from a backup keep the dates they had. */
async function wordsMarkedSince(at: number, data: unknown): Promise<boolean> {
  for (const language of wordLanguagesOf(data)) {
    await vocabulary.load(language);
    if (vocabulary.saved(language).some(({ word }) => (vocabulary.changedAt(language, word) ?? 0) > at)) return true;
  }
  return false;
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
