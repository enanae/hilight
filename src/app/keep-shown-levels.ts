/**
 * Once per language, when its table of word forms is in use: a word the reader has looked up or marked goes on showing
 * the level it showed before HiLight's rule for a spelling of several words changed (22 Dec 2026). Until then "fue"
 * showed the level of ser or of ir, whichever the reader had marked further along; now it stays with one of them,
 * whatever is marked later (src/phrases/forms.ts, rule (b)). Where the two rules give the word another level, the word
 * it followed is kept as the reader's reading of it. No saved level changes.
 *
 * The languages done are named in backups: a backup without them holds words marked under the earlier rule, and its
 * languages are gone through again when it is opened (forgetKeptShown).
 */
import { readSittings, loadSittings } from '../diary/sittings';
import { formTable } from '../forms/registry';
import { forms } from '../phrases/forms';
import { readStored, writeStored } from '../storage';
import { spellingKeyOf } from '../text/word-key';
import type { Level } from '../types';
import { levelOrder, vocabulary } from '../vocab/vocabulary';
import { allEncounters } from './encounters';

/** localStorage: the languages gone through, { "es": "2026-12-22T15:00:00.000Z" }. */
export const KEPT_SHOWN_KEY = 'hilight-levels-kept-shown';

/** A stored list of the languages gone through, cleaned of anything else; undefined when nothing is left. */
export function cleanKeptShown(value: unknown): Record<string, string> | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  const kept = Object.entries(value).filter((entry): entry is [string, string] => /^[a-z]{2,3}$/iu.test(entry[0]) && typeof entry[1] === 'string');
  return kept.length > 0 ? Object.fromEntries(kept) : undefined;
}

function done(): Record<string, string> {
  try {
    return cleanKeptShown(JSON.parse(readStored(KEPT_SHOWN_KEY) ?? 'null')) ?? {};
  } catch {
    return {};
  }
}

/** The languages another device had gone through: its words and readings, now here, need nothing more. */
export function mergeKeptShown(restored: Record<string, string>): void {
  writeStored(KEPT_SHOWN_KEY, JSON.stringify({ ...restored, ...done() }));
}

/** Words marked under the earlier rule were restored in these languages: they are gone through at the next book. */
export function forgetKeptShown(languages: Iterable<string>): void {
  const left = done();
  const again = [...languages].filter((language) => language in left);
  for (const language of again) delete left[language];
  if (again.length > 0) writeStored(KEPT_SHOWN_KEY, JSON.stringify(left));
}

/** The word a spelling followed by the earlier rule, where that was one the reader had given a level: the one furthest along, the first of them on a tie. */
export function followedBefore(language: string, word: string, candidates: readonly string[], levelOf: (word: string) => Level | undefined): string | undefined {
  if (candidates[0] === word) return undefined;
  let best: string | undefined;
  let furthest = -Infinity;
  for (const candidate of candidates) {
    const level = candidate === word ? undefined : levelOf(spellingKeyOf(candidate, language));
    if (level === undefined || levelOrder(level) <= furthest) continue;
    best = candidate;
    furthest = levelOrder(level);
  }
  return best;
}

/** The word a spelling followed by the earlier rule: a marked one, else the word it follows now. The one-time moves of 10 December (noun-readings.ts) look for words saved under it. */
export function earlierLevelWord(language: string, word: string): string {
  const before = followedBefore(language, word, forms.candidates(language, word), (form) => savedLevel(language, form));
  return before === undefined ? vocabulary.levelWord(language, word) : spellingKeyOf(before, language);
}

/** The level saved under the word itself. */
function savedLevel(language: string, word: string): Level | undefined {
  return vocabulary.levelWord(language, word) === word ? vocabulary.level(language, word) || undefined : undefined;
}

/** Keep what the reader's words show, once per language, if its table is in use. Returns how many words needed it. */
export async function keepShownLevels(language: string): Promise<number> {
  if (!formTable(language) || done()[language]) return 0;
  await Promise.all([vocabulary.load(language), loadSittings()]);
  const saved = new Map(vocabulary.saved(language).map(({ word, level }) => [word, level]));
  const met = new Set([...Object.keys(allEncounters(language)), ...readSittings().filter((s) => s.language === language).flatMap((s) => s.words.map(({ word }) => word))]);
  let kept = 0;
  for (const word of met) {
    if (saved.has(word) || forms.readingOf(language, word) !== undefined) continue;
    const before = followedBefore(language, word, forms.candidates(language, word), (form) => saved.get(form));
    if (before === undefined || saved.get(spellingKeyOf(before, language)) === vocabulary.level(language, word)) continue;
    forms.readAs(language, word, before);
    kept++;
  }
  writeStored(KEPT_SHOWN_KEY, JSON.stringify({ ...done(), [language]: new Date().toISOString() }));
  return kept;
}
