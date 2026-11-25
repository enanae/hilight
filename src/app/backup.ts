/**
 * A backup file: the saved words of every language and the reader's own
 * choices kept in localStorage, so that another browser or phone can pick up
 * where this one is. Device state (caches, the stored book, timings) is left
 * out. An older export file, a JSON array of word rows, also restores.
 */
import { getAllWords } from '../vocab/db';
import { vocabulary } from '../vocab/vocabulary';
import type { VocabRow } from '../types';
import { refreshCorrections } from './corrections';
import { fontSize, FONT_SIZE, language, verticalText } from './state';

export interface Backup {
  app: 'hilight';
  backup: 1;
  /** ISO date and time. */
  created: string;
  words: VocabRow[];
  /** Setting name (see SETTINGS) to its cleaned value. */
  settings: Record<string, unknown>;
}

export interface RestoreSummary {
  /** 'words' for an older word list, which holds nothing else. */
  kind: 'backup' | 'words';
  words: number;
  languages: number;
  corrections: number;
  /** Settings written. */
  settings: number;
  /** Something written only takes effect when the page is loaded again. */
  reload: boolean;
}

/** Thrown for a file that is not a backup or a word list; the message is for the reader. */
export class BackupError extends Error {}

export const NOT_A_BACKUP = 'That file is not a hilight backup or word list.';

interface Setting {
  /** Its name in the file. */
  name: string;
  /** The localStorage key. */
  key: string;
  /** Kept in storage as JSON ('json') or as the plain string a number or word makes ('text'). */
  format: 'json' | 'text';
  /** The value if it is well formed, else undefined, which drops it. */
  clean(value: unknown): unknown;
  /** Make the open page show a restored value, where that is cheap. Returns true when only a reload does. */
  apply?(value: unknown): boolean | void;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === 'string' && value !== '';

/** Keep the entries of an object whose value `clean` accepts; undefined when nothing is left. */
function cleanMap(value: unknown, clean: (entry: unknown) => unknown): Record<string, unknown> | undefined {
  if (!isObject(value)) return undefined;
  const result: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value)) {
    const cleaned = clean(entry);
    if (cleaned !== undefined) result[key] = cleaned;
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

/**
 * Every localStorage key a backup holds, and no other: add a setting here and
 * it is backed up and restored. Left out on purpose:
 *   hilight-analyser-timings            how long this device took to start an analyser
 *   hilight-analysers-converted         see below
 *   hilight-deleted-definition-sources  housekeeping for this device's definition cache
 *   hilight-ref-split                   the layout of this screen
 * The converted list says "this device's saved words were moved to the
 * analyser's keys". Restored words may be in either form, so each device
 * decides for itself: the move runs once on the first start of the analyser,
 * leaves words that are already in dictionary form alone, and offers an undo.
 */
const SETTINGS: Setting[] = [
  // Opaque: its shape belongs to corrections.ts. Restored through the same refresh a change from another tab uses.
  { name: 'corrections', key: 'hilight-corrections', format: 'json', clean: (v) => (isObject(v) ? v : undefined), apply: () => refreshCorrections() },
  {
    name: 'bookLanguages',
    key: 'hilight-book-languages',
    format: 'json',
    clean: (v) => {
      if (!Array.isArray(v)) return undefined;
      const entries = v
        .filter((e): e is { book: string; language: string } => isObject(e) && isText(e.book) && isText(e.language))
        .map((e) => ({ book: e.book, language: e.language }))
        .slice(0, 200);
      return entries.length > 0 ? entries : undefined;
    },
  },
  { name: 'analysers', key: 'hilight-analysers', format: 'json', clean: (v) => cleanMap(v, (e) => (e === 'yes' || e === 'no' ? e : undefined)) },
  {
    name: 'dictionaries',
    key: 'hilight-dict-settings',
    format: 'json',
    clean: (v) =>
      cleanMap(v, (e) =>
        isObject(e) && isText(e.urlTemplate) && (e.provider === undefined || e.provider === 'custom')
          ? { provider: 'custom', urlTemplate: e.urlTemplate }
          : undefined,
      ),
  },
  {
    name: 'fontSize',
    key: 'hilight-font-size',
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
    name: 'verticalText',
    key: 'hilight-vertical',
    format: 'text',
    clean: (v) => (v === 'book' || v === 'off' ? v : undefined),
    apply: (v) => {
      verticalText.value = v as 'book' | 'off';
    },
  },
  {
    // The open book was read in the current language, so a different one waits for a reload.
    name: 'language',
    key: 'hilight-lang',
    format: 'text',
    clean: (v) => (isText(v) && v.length <= 32 ? v : undefined),
    apply: (v) => v !== language.value,
  },
];

function isVocabRow(value: unknown): value is VocabRow {
  return isObject(value) && isText(value.language) && isText(value.word) && (value.level === 1 || value.level === 2);
}

function readSetting({ key, format }: Setting): unknown {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return undefined;
    return format === 'json' ? (JSON.parse(raw) as unknown) : raw;
  } catch {
    return undefined;
  }
}

export async function makeBackup(): Promise<Backup> {
  const settings: Record<string, unknown> = {};
  for (const setting of SETTINGS) {
    const value = setting.clean(readSetting(setting));
    if (value !== undefined) settings[setting.name] = value;
  }
  const rows = await getAllWords();
  const words = rows.filter(isVocabRow).map(({ language, word, level }) => ({ language, word, level }));
  return { app: 'hilight', backup: 1, created: new Date().toISOString(), words, settings };
}

/** Corrections held under every language, whatever kinds they come in: the entries of each list. */
function countCorrections(value: unknown): number {
  if (!isObject(value)) return 0;
  let count = 0;
  for (const perLanguage of Object.values(value)) {
    if (!isObject(perLanguage)) continue;
    for (const list of Object.values(perLanguage)) if (Array.isArray(list)) count += list.length;
  }
  return count;
}

/**
 * Put a parsed file back: words are merged (a restored level replaces the
 * stored one for the same word, other words stay), each setting present in the
 * file replaces the stored one. Throws BackupError for a file that is neither.
 */
export async function restoreBackup(data: unknown): Promise<RestoreSummary> {
  if (Array.isArray(data)) {
    const rows = data.filter(isVocabRow);
    await vocabulary.importRows(rows);
    return { kind: 'words', words: rows.length, languages: new Set(rows.map((r) => r.language)).size, corrections: 0, settings: 0, reload: false };
  }
  if (!isObject(data) || data.app !== 'hilight' || typeof data.backup !== 'number') throw new BackupError(NOT_A_BACKUP);
  if (data.backup !== 1) throw new BackupError('That backup was made by a different version of hilight.');

  const rows = Array.isArray(data.words) ? data.words.filter(isVocabRow) : [];
  await vocabulary.importRows(rows);

  const given = isObject(data.settings) ? data.settings : {};
  const summary: RestoreSummary = {
    kind: 'backup',
    words: rows.length,
    languages: new Set(rows.map((r) => r.language)).size,
    corrections: 0,
    settings: 0,
    reload: false,
  };
  for (const setting of SETTINGS) {
    const value = setting.clean(given[setting.name]);
    if (value === undefined) continue;
    try {
      localStorage.setItem(setting.key, setting.format === 'json' ? JSON.stringify(value) : String(value));
    } catch {
      continue;
    }
    if (setting.name === 'corrections') summary.corrections = countCorrections(value);
    else summary.settings++;
    if (setting.apply?.(value) === true) summary.reload = true;
  }
  return summary;
}

/** The notice for a finished restore. */
export function describeRestore(summary: RestoreSummary): string {
  const plural = (n: number, noun: string) => `${n.toLocaleString('en-US')} ${noun}${n === 1 ? '' : 's'}`;
  if (summary.kind === 'words') {
    return summary.words === 0 ? 'No words were imported' : `Imported ${plural(summary.words, 'word')}`;
  }
  const parts: string[] = [];
  if (summary.words > 0) parts.push(`${plural(summary.words, 'word')} in ${plural(summary.languages, 'language')}`);
  if (summary.corrections > 0) parts.push(plural(summary.corrections, 'correction'));
  if (summary.settings > 0) parts.push('your settings');
  if (parts.length === 0) return 'The backup held nothing to restore';
  const last = parts.pop();
  const list = parts.length > 0 ? `${parts.join(', ')} and ${last}` : last;
  return `Restored ${list}` + (summary.reload ? '. Reload to apply the settings.' : '');
}
