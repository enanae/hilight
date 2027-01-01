/**
 * The first time a table of word forms is used in a language whose words readers had marked without one. English had none
 * until 28 Dec 2026: HiLight learned that "is" and "are" are both "be" only when it looked them up, so "are", marked
 * Learning, changed "is" from Known to Learning when the app was opened the next day. With the table both are known to be
 * "be" before either is marked.
 *
 * No level a reader gave before is changed by the table:
 * - forms of one word that were given different levels ("is" Known, "are" Learning) each keep their own, as forms do that
 *   the reader left as they are at a chapter's end (vocab/forms-left.ts), until one of them is given a level again;
 * - a word that showed another word's level because it was looked up ("hidden" that of "hide") goes on showing it, where
 *   the table would lead it to a word without that level.
 */
import { formTable } from '../forms/registry';
import type { FormTable } from '../forms/table';
import { forms } from '../phrases/forms';
import { getLemmas } from '../vocab/db';
import { leaveForms } from '../vocab/forms-left';
import type { Level } from '../types';
import { vocabulary } from '../vocab/vocabulary';
import { wordsFollowed } from './words-followed';

/** The languages that got a table after readers had marked words in them. */
const TABLE_CAME_LATER: ReadonlySet<string> = new Set(['en']);

/** Whether an earlier version of HiLight never had a table for the language: nothing that a table did has to be put right. */
export const tableCameLater = (language: string): boolean => TABLE_CAME_LATER.has(language);

/** A word that showed another word's level, and which. */
interface Shown {
  word: string;
  as: string;
  level: Level;
}

/** Per language, what looked-up words showed before the table was put to use, until keepWhatLookupsShowed has gone through them. */
const shownBefore = new Map<string, Shown[]>();

/** The saved words with their levels. */
const savedLevels = (language: string): Map<string, Level> => new Map(vocabulary.saved(language).map(({ word, level }) => [word, level]));

/** The dictionary forms of words that are saved with different levels. */
function wordsWithSeveralLevels(saved: ReadonlyMap<string, Level>, followed: (word: string) => string): string[] {
  const levels = new Map<string, Set<Level>>();
  for (const [word, level] of saved) {
    const form = followed(word);
    levels.set(form, (levels.get(form) ?? new Set<Level>()).add(level));
  }
  return [...levels].filter(([, given]) => given.size > 1).map(([form]) => form);
}

/** Before the table is put to use for the first time: note what the reader's words show without it. */
export async function beforeFirstTable(language: string, table: FormTable): Promise<void> {
  if (!tableCameLater(language)) return;
  await vocabulary.load(language);
  const saved = savedLevels(language);
  if (saved.size === 0) return;
  leaveForms(language, wordsWithSeveralLevels(saved, await wordsFollowed(language, table, saved)));
  const lookedUp = await getLemmas(language).catch(() => new Map<string, string | null>());
  const before = await wordsFollowed(language, null, saved);
  const shown = [...lookedUp.keys()].flatMap((word) => {
    const as = before(word);
    const level = saved.get(as);
    return level === undefined || as === word || saved.has(word) ? [] : [{ word, as, level }];
  });
  shownBefore.set(language, shown);
}

/** Once the table is in use: looked-up words that would show another level now are kept as the reader's reading of them. Returns how many. */
export function keepWhatLookupsShowed(language: string): number {
  if (!formTable(language)) return 0;
  const changed = (shownBefore.get(language) ?? []).filter(({ word, level }) => forms.readingOf(language, word) === undefined && vocabulary.level(language, word) !== level);
  for (const { word, as } of changed) forms.readAs(language, word, as);
  shownBefore.delete(language);
  return changed.length;
}
