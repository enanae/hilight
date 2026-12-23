/** The word rows of a backup or word list, and the words here they are compared with. */
import { sharesScripts } from '../vocab/both-scripts';
import { levelForms } from '../vocab/level-forms';
import { vocabulary } from '../vocab/vocabulary';
import type { WordsHere } from '../vocab/newer-wins';
import { isStoredLevel, type VocabRow } from '../types';
import { isObject, isLanguage } from './backup-format';

/** Rows in one of the app's languages; the vocabulary drops the rest of what is malformed (see importRows). */
export function inKnownLanguage(rows: unknown[]): unknown[] {
  return rows.filter((row) => isObject(row) && isLanguage(row.language));
}

export function wordRowsOf(data: unknown): VocabRow[] {
  const rows = Array.isArray(data) ? data : isObject(data) && Array.isArray(data.words) ? data.words : [];
  return inKnownLanguage(rows).filter((row): row is VocabRow => isObject(row) && typeof row.word === 'string' && isStoredLevel(row.level));
}

/** The languages of a file's word rows. */
export function languagesOf(rows: unknown): string[] {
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
