/** A copy of a language's saved words as they were before levels moved from printed forms to dictionary forms. */
import { readStored, storedLength, writeStored } from '../storage';
import type { VocabRow } from '../types';
import type { WordForms } from './vocabulary';

/** localStorage key prefix (one per language) of the rows kept before levels moved to dictionary forms. */
export const BEFORE_FORMS_KEY = 'hilight-words-before-forms';

/**
 * The most localStorage may hold (characters) with a safety copy written. It holds about 5 MB for the whole site,
 * settings and place in the book included: a copy of 200,000 words took 2.9 MB, so a second language that size left no
 * room for them, and every setting written after it failed with "This device is full" (20 Dec 2026). A copy that
 * would pass this is not kept; the words stay in the database as they are.
 */
export const MOST_STORED_WITH_BEFORE_FORMS = 2_000_000;

/**
 * The longest safety copy kept (characters, about 4,000 words): nothing in localStorage may grow with the number of
 * saved words (e2e/long-book-memory.e2e.mjs). A larger Vocabulary keeps its safety in the backups made before each
 * update (src/app/update-copy.ts), which are kept in the database.
 */
export const LONGEST_BEFORE_FORMS_COPY = 60_000;

/**
 * The language's rows as they were the first time this version read them,
 * before any level moved from a printed form to its dictionary form: kept
 * once, in localStorage, so that the earlier state can be brought back by
 * hand if the move turns out wrong for someone's data (src/app/give-back-levels.ts reads it). Only a short one.
 */
export function keepBeforeForms(forms: WordForms | undefined, language: string, rows: VocabRow[]): void {
  if (!forms || rows.length === 0) return;
  const key = `${BEFORE_FORMS_KEY}:${language}`;
  if (readStored(key) !== null) return;
  const copy = JSON.stringify({ kept: new Date().toISOString(), words: rows.map((row) => [row.word, row.level]) });
  if (copy.length > LONGEST_BEFORE_FORMS_COPY) return;
  if (storedLength() + key.length + copy.length <= MOST_STORED_WITH_BEFORE_FORMS) writeStored(key, copy);
}
