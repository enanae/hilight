/** Making a backup of the words and the reader's own choices, and handing the file over. */
import { loadPractice } from '../practice/store';
import { loadSittings } from '../diary/sittings';
import { getWords, storedLanguages } from '../vocab/db';
import { phraseStore, storedPhrases } from '../phrases/store';
import { vocabulary } from '../vocab/vocabulary';
import { deviceHere, downloadsHere, sendsCopies, thisDevice } from '../device-kind';
import { notes } from '../notes/notes';
import { storedNotes } from '../notes/store';
import type { VocabRow } from '../types';
import { storedLookups, storedPhrasePractice, storedPractice } from './backup-records';
import { backupMade } from './backup-reminder';
import { lastCopySaved } from './backup-tally';
import { backupNotes, backupTimes } from './backup-settings';
import { lookedUpFormsFor } from './backup-looked-up';
import { backupBooks } from './backup-books';
import { sealBackup } from './backup-check';
import { LANGUAGES } from './state';
import type { Backup, BackupOptions } from './backup-format';
import { withWorkingNotice } from './working-notice';
import { SETTINGS, readSetting } from './backed-up-settings';
import { backupFileName, describeBackup, type MessageAt, fileSaid, notice, failure, withSize } from './describe-backup';

/** Shown while a backup is made: with the books in it, that can take a few seconds. */
export const MAKING_BACKUP = 'Making the backup file…';

/** When a backup file could not be made, on every button that makes one. */
export const BACKUP_FAILED = 'HiLight could not make the backup file. Your words here are not changed. Reload the page and try again. If it still fails, please use Report a problem in Help.';

/** Under a backup file made while the browser could not read all that is saved. */
export const BACKUP_NOT_WHOLE = 'HiLight could not read everything you have saved, so this backup file is not complete. Reload the page and make another one.';

/** Rows for a backup, and whether some of those stored could not be read. */
interface BackupRows<T> {
  rows: T[];
  notWhole: boolean;
}

/** A store of phrases or notes, as a backup reads it. */
interface RowStore<T> {
  load(language: string): Promise<void>;
  exportRows(language: string): T[];
  couldNotRead(language: string): boolean;
}

/** The phrases or notes of the app's languages (`codes`), with this visit's changes, and those stored under any other code. */
async function backupRowsOf<T extends { language: string }>(store: RowStore<T>, stored: () => Promise<T[]>, codes: ReadonlySet<string>): Promise<BackupRows<T>> {
  const all = await stored().catch(() => null);
  await Promise.all([...codes].map((code) => store.load(code)));
  const others = (all ?? []).filter((row) => !codes.has(row.language));
  return {
    rows: [...others, ...[...codes].flatMap((code) => store.exportRows(code))],
    notWhole: all === null || [...codes].some((code) => store.couldNotRead(code)),
  };
}

/**
 * Every saved word for a backup, each with the date its level was set, so that a copy opened elsewhere keeps the newer
 * change (story KW1). A language in memory gives its words with this visit's changes on top, those the database
 * refused included (a forgotten word too). Any other is taken as stored, a language at a time, and not read into
 * memory: a backup (also the one made before each update) read every language's words in at once and kept them there
 * (Ane, 20 Dec 2026: "think of ways to avoid those crashes way before we reach the limit").
 */
async function backupWordRows(codes: ReadonlySet<string>): Promise<BackupRows<VocabRow>> {
  const stored = await storedLanguages().catch(() => [...codes]);
  const rows: VocabRow[] = [];
  let notWhole = false;
  for (const language of new Set([...stored, ...[...codes].filter((code) => vocabulary.inMemory(code))])) {
    if (vocabulary.inMemory(language)) {
      // Read again where the first read failed; at once where it did not.
      await vocabulary.load(language);
      rows.push(...vocabulary.exportRows(language));
      notWhole ||= vocabulary.couldNotRead(language);
    } else {
      const read = await getWords(language).catch(() => null);
      rows.push(...(read ?? []));
      notWhole ||= read === null;
    }
  }
  return { rows, notWhole };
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
  const saved = await backupWordRows(codes);
  const words = saved.rows.map(({ language, word, level, changed, how }) => ({ language, word, level, ...(changed !== undefined && { changed }), ...(how !== undefined && { how }) }));
  const { rows: phraseRows, notWhole: phrasesNotWhole } = await backupRowsOf(phraseStore, storedPhrases, codes);
  const { rows: noteRows, notWhole: notesNotWhole } = await backupRowsOf(notes, storedNotes, codes);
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
    ...((saved.notWhole || phrasesNotWhole || (withNotes && notesNotWhole)) && { notWhole: true as const }),
  };
}

/** How long after a backup is handed over a press still counts as the second of a double press, ms. A short list is backed up in about 30. */
export const SECOND_PRESS_MS = 500;

/** The backup being made or only just handed over. */
let latest: Promise<void> | undefined;

/**
 * One backup for one press or two. A press while a backup is being made, or just after it is handed over, on this
 * button or another, gets that backup: a second quick press made a second file, and on a phone, where only one share
 * sheet can be open, that one was downloaded instead. `backUp` says when it hands the file over. The wait does not
 * last until the share sheet reports back: were a browser never to do so, no backup could be made any more.
 */
function oneAtATime(backUp: (handedOver: () => void) => Promise<void>): Promise<void> {
  if (latest) return latest;
  const letNextIn = () => {
    setTimeout(() => {
      if (latest === backup) latest = undefined;
    }, SECOND_PRESS_MS);
  };
  const backup = backUp(letNextIn).finally(letNextIn);
  latest = backup;
  return backup;
}

/** Make a backup and hand it to the browser as a download, and say what it holds; the backup reminder starts counting again. */
export function downloadBackup(options: BackupOptions = { withBooks: true }, at?: MessageAt): Promise<void> {
  return oneAtATime(() => makeAndDownload(options, at));
}

async function makeAndDownload(options: BackupOptions, at?: MessageAt): Promise<void> {
  try {
    const { backup, file } = await withWorkingNotice(MAKING_BACKUP, () => copyFile(options), at);
    download(file);
    sayMade(backup, `${downloadsHere()} ${describeBackup(backup, fileSaid(file, at))}`, at);
  } catch (error) {
    console.error('[vocab] backup failed:', error);
    failure(BACKUP_FAILED, at);
  }
}

/** Say what was made; the backup reminder starts counting again, unless the file is not whole. */
function sayMade(backup: Backup, said: string, at?: MessageAt): void {
  if (backup.notWhole) {
    failure(BACKUP_NOT_WHOLE, at);
    return;
  }
  backupMade();
  notice(said, at);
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
export function saveCopy(at?: MessageAt): Promise<void> {
  return oneAtATime((handedOver) => makeAndSend(handedOver, at));
}

async function makeAndSend(handedOver: () => void, at?: MessageAt): Promise<void> {
  let made: { backup: Backup; file: File };
  try {
    // With the books, so that a cleared browser gets its shelf and reading places back too (step 1 walk, Gwen).
    made = await withWorkingNotice(MAKING_BACKUP, () => copyFile({ withBooks: true }), at);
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
      const sent = navigator.share({ files: [file] });
      handedOver();
      await sent;
      sayMade(backup, `Sent. ${withSize(describeBackup(backup, fileSaid(file, at)), file.size)}`, at);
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
  // Where it went (R16 D3), then what it holds.
  sayMade(backup, `${downloadsHere()} ${withSize(describeBackup(backup, fileSaid(file, at)), file.size)}`, at);
}
