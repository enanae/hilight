/** What opening a backup would do here, worked out before anything changes. */
import { readStored } from '../storage';
import { addToGroup } from '../groups';
import { shelfBooks } from '../vocab/db';
import { cleanPhrase, phraseStore } from '../phrases/store';
import { vocabulary } from '../vocab/vocabulary';
import { rowsAfter, rowsWordCount, rowsWordCounts } from '../vocab/word-count';
import { planImport, planReplace, type Clash } from '../vocab/newer-wins';
import { isDeviceKind, type DeviceKind } from '../device-kind';
import type { VocabRow, WordLevel } from '../types';
import { offerFormTable } from './form-tables';
import { language, LANGUAGES, levels } from './state';
import { type CopyAnswer, isObject } from './backup-format';
import { SETTINGS, givenSettings } from './backed-up-settings';
import { wordRowsOf, wordsHere } from './backup-words';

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
