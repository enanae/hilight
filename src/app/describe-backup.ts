/** What the reader is told of a backup made or restored. */
import { addToGroup } from '../groups';
import { SHELF_MAX } from '../vocab/db';
import { rowsWordCount } from '../vocab/word-count';
import { wordsInLanguages } from './word-levels';
import type { DeviceKind } from '../device-kind';
import type { VocabRow } from '../types';
import { formatCount, joinAnd } from './format';
import {
  showError,
  showNotice,
  sayErrorInPlace,
  sayInPlace,
  type MessagePlace,
  languageName,
} from './state';
import type { Backup, RestoreSummary } from './backup-format';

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

/**
 * Said at the start after HiLight was closed while a backup was being added, once the rest of it is in. How much was
 * added is left out: the count would be of the rest only, and the reader knows the backup they chose.
 */
export function restMessage(summary: RestoreSummary): { message: string; detail?: string } {
  const detail = booksLeftText(summary.booksLeft).trim();
  return { message: 'HiLight was closed while your backup was being added. The rest has now been added.', ...(detail && { detail }) };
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

/** The notes on words and the notes on phrases, which are kept with their phrases. */
const noteCount = ({ notes = [], phrases }: Pick<Backup, 'notes' | 'phrases'>): number => notes.length + phrases.filter((phrase) => phrase.note).length;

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
  const parts = [wordsInLanguages(counts.sort((a, b) => b.n - a.n)), plural(backup.phrases.length, 'phrase'), plural(noteCount(backup), 'note')];
  if (backup.books) parts.push(plural(backup.books.length, 'book'));
  return `${file ?? 'It'} holds ${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}.`;
}

/** Where a backup's result is said: under its button in Settings → Data (MA4, MA7), or as a toast elsewhere. */
export type MessageAt = { place: MessagePlace; key: string };

/**
 * The file's name as the result says it: not on the chapter end's card, which says the result in the room its question
 * took (press in place). With the file's dated name it ran to five lines on a phone, and Go on to … slid down from
 * under the finger (chapter-end:phoneBackUpAtTheChapterEndSaysWhatItSavedInPlace, 14 Dec). Settings names the file.
 */
export function fileSaid(file: File, at?: MessageAt): string | null {
  return at?.place === 'request' ? null : file.name;
}

export function notice(said: string | { message: string; detail?: string }, at?: MessageAt): void {
  const { message, detail } = typeof said === 'string' ? { message: said, detail: undefined } : said;
  if (at) sayInPlace(at.place, at.key, message, undefined, detail);
  else showNotice(message, detail);
}

export function failure(message: string, at?: MessageAt): void {
  if (at) sayErrorInPlace(at.place, at.key, message);
  else showError(message);
}

/** "… holds 25 words, 1 phrase, 2 notes and 6 books (4.2 MB)." */
export function withSize(said: string, bytes: number): string {
  return `${said.replace(/\.$/, '')} (${fileSize(bytes)}).`;
}

/** "4.2 MB", "380 KB": how big a copy is, since one with books can be too big for some email. */
export function fileSize(bytes: number): string {
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1000))} KB`;
}
