/**
 * Once per language, when its table of word forms is in use: a word the reader has looked up or marked goes on showing
 * the level it showed before HiLight's rule for a spelling of several words changed (22 Dec 2026). Until then "fue"
 * showed the level of ser or of ir, whichever the reader had marked further along; now it stays with one of them,
 * whatever is marked later (src/phrases/forms.ts, rule (b)). Where the two rules give the word another level, the word
 * it followed is kept as the reader's reading of it. No saved level changes.
 *
 * The same once more whenever the language's list of usual words has changed (forms/usual-lists.ts), as that too leads
 * a spelling to another word: "أسباب", causes, followed itself until 23 Dec 2026, and follows "سبب", a cause, since.
 *
 * The languages done are named in backups: a backup without them holds words marked under the earlier rule, and its
 * languages are gone through again when it is opened (forgetKeptShown).
 */
import { readSittings, loadSittings } from '../diary/sittings';
import { spellingsToCheck } from '../forms/checked-at-update';
import { formTable } from '../forms/registry';
import { followedByLevels, type FormTable } from '../forms/table';
import { loadUsualForms, tableInUse, withUsualFirst } from '../forms/usual';
import { participlesUnderVerbsAt, tableReadAsAt, usualListAt, usualListNumber, wordPairsAt } from '../forms/usual-lists';
import { loadWordPairs, NO_PAIRS, wordPairsRead } from '../forms/word-pairs';
import { forms } from '../phrases/forms';
import { slicePauses } from '../reader/slices';
import { readStored, writeStored } from '../storage';
import { spellingKeyOf } from '../text/word-key';
import type { Level } from '../types';
import { bookWordsOf } from '../vocab/db';
import { storeSpellings } from '../vocab/level-forms';
import { levelOrder, vocabulary } from '../vocab/vocabulary';
import { allEncounters } from './encounters';
import { keepWhatLookupsShowed, tableCameLater } from './first-table';
import { wordsFollowed } from './words-followed';

/**
 * localStorage: the languages gone through, { "es": "2026-12-22T15:00:00.000Z" }, and after the date the number of the
 * language's list of usual words then, where it is not the first: { "ar": "2026-12-25T15:00:00.000Z list 1" }.
 */
export const KEPT_SHOWN_KEY = 'hilight-levels-kept-shown';

/** A stored list of the languages gone through, cleaned of anything else; undefined when nothing is left. */
export function cleanKeptShown(value: unknown): Record<string, string> | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  const kept = Object.entries(value).filter((entry): entry is [string, string] => /^[a-z]{2,3}$/iu.test(entry[0]) && typeof entry[1] === 'string');
  return kept.length > 0 ? Object.fromEntries(kept) : undefined;
}

/** Whether what the language's words show has been gone through on this device, or in the backup its words came from. */
export const keptShownLevels = (language: string): boolean => done()[language] !== undefined;

function done(): Record<string, string> {
  try {
    return cleanKeptShown(JSON.parse(readStored(KEPT_SHOWN_KEY) ?? 'null')) ?? {};
  } catch {
    return {};
  }
}

/** The number of the list of usual words a language was gone through with. */
const listOf = (entry: string): number => Number(/ list (\d+)$/u.exec(entry)?.[1] ?? 0);

function noteDone(language: string): void {
  const list = usualListNumber(language);
  writeStored(KEPT_SHOWN_KEY, JSON.stringify({ ...done(), [language]: `${new Date().toISOString()}${list > 0 ? ` list ${list}` : ''}` }));
}

/**
 * The languages another device had gone through: its words and readings, now here, need nothing more, unless it had an
 * earlier list of usual words: then the language is gone through again from that list at the next book.
 */
export function mergeKeptShown(restored: Record<string, string>): void {
  const merged = { ...restored, ...done() };
  for (const [language, entry] of Object.entries(restored)) if (listOf(entry) < listOf(merged[language]!)) merged[language] = entry;
  writeStored(KEPT_SHOWN_KEY, JSON.stringify(merged));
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

/** The words the reader has looked up or marked one by one, as printed. */
const wordsMet = (language: string): Set<string> =>
  new Set([...Object.keys(allEncounters(language)), ...readSittings().filter((s) => s.language === language).flatMap((s) => s.words.map(({ word }) => word))]);

/** The words marked many at once, under the word whose level was set. */
const wordsMarkedTogether = (language: string): Set<string> =>
  new Set(readSittings().filter((s) => s.language === language).flatMap((s) => (s.bulk ?? []).flatMap((mark) => mark.words)));

/**
 * Keep what the reader's words show, if the language's table is in use: once per language, and once more after a change
 * of its list of usual words. Returns how many words needed it.
 */
export async function keepShownLevels(language: string): Promise<number> {
  const table = formTable(language);
  const entry = done()[language];
  if (!table || (entry !== undefined && listOf(entry) >= usualListNumber(language))) return 0;
  // Today's list could not be read (offline, first opened after an update): nothing has changed yet, so it waits for the list.
  if (usualListNumber(language) > 0 && (!table.withoutUsual || !wordPairsRead(language))) return 0;
  await Promise.all([vocabulary.load(language), loadSittings()]);
  if (entry === undefined && tableCameLater(language)) {
    const kept = keepWhatLookupsShowed(language);
    noteDone(language);
    return kept;
  }
  const saved = levelsSaved(language);
  const unlisted = await spellingsToCheck(language);
  if (!unlisted) return 0;
  const kept = entry === undefined ? keepFromEarlierRule(language, saved) : await keepFromEarlierList(language, table, { list: listOf(entry), saved, unlisted });
  noteDone(language);
  return kept;
}

const levelsSaved = (language: string): Map<string, Level> => new Map(vocabulary.saved(language).map(({ word, level }) => [word, level]));

/** The words of the reader's books that `wanted` picks, looked through with pauses: a shelf can hold tens of thousands. */
async function formsInBooks(language: string, wanted: (word: string) => boolean): Promise<string[]> {
  const pause = slicePauses();
  const found: string[] = [];
  for (const words of (await bookWordsOf(language)).values())
    for (const word of words.keys()) {
      if (wanted(word)) found.push(word);
      await pause();
    }
  return found;
}

/** Words that showed the level furthest along of the words they could be a form of. */
function keepFromEarlierRule(language: string, saved: ReadonlyMap<string, Level>): number {
  let kept = 0;
  for (const word of wordsMet(language)) {
    if (saved.has(word) || forms.readingOf(language, word) !== undefined) continue;
    const before = followedBefore(language, word, forms.candidates(language, word), (form) => saved.get(form));
    if (before === undefined || saved.get(spellingKeyOf(before, language)) === vocabulary.level(language, word)) continue;
    forms.readAs(language, word, before);
    kept++;
  }
  return kept;
}

/**
 * Words that followed another word with an earlier list of usual words. A spelling the reader has not met by itself is
 * kept too where the word it followed was marked with many others at once: the marks name that word, not the spelling.
 * So is a form of a word that has since been paired with another (forms/word-pairs.ts), and `unlisted` are the spellings
 * that no table names as forms of such a word (forms/checked-at-update.ts). No list can hold every word a language makes
 * (Turkish "uyandırıldığı", that one was woken), so the words of the reader's books are gone through too.
 */
async function keepFromEarlierList(language: string, table: FormTable, { list, saved, unlisted }: { list: number; saved: ReadonlyMap<string, Level>; unlisted: readonly string[] }): Promise<number> {
  const today = await loadUsualForms(language);
  const earlier = usualListAt(language, list, today);
  const base = table.withoutUsual!;
  const pairsToday = await loadWordPairs(language);
  const pairs = wordPairsAt(language, list) ? pairsToday : NO_PAIRS;
  const tableThen = tableReadAsAt(language, list, participlesUnderVerbsAt(language, list) ? tableInUse(base, language, earlier, pairs) : withUsualFirst(base, earlier));
  const followed = await wordsFollowed(language, tableThen, saved);
  const met = wordsMet(language);
  // "niña" was a word of its own before it was put under niño: the level given to it stays on "niñas" too.
  const newlyPaired = pairs === pairsToday ? [] : [...saved.keys()].filter((word) => pairsToday.partners.has(word));
  const named = new Set([...wordsMarkedTogether(language), ...newlyPaired]);
  let kept = 0;
  // Forms by either table: "Hauptfrau", which has a level of its own now, is a form of "Hauptmann" only by the earlier one.
  const tables = [table, tableThen].map(followedByLevels);
  const formsOfMarked = [...named]
    .flatMap((word) => storeSpellings(language, word))
    .flatMap((word) => tables.flatMap((either) => either.formsOf(word)))
    .map((form) => spellingKeyOf(form, language));
  const inBooks = await formsInBooks(language, (word) => named.has(followed(word)));
  // Read after the last pause: a word marked meanwhile has the level it was given.
  const levels = levelsSaved(language);
  for (const word of new Set([...met, ...today.keys(), ...earlier.keys(), ...formsOfMarked, ...unlisted, ...inBooks])) {
    if (levels.has(word) || forms.readingOf(language, word) !== undefined) continue;
    const before = followed(word);
    const level = levels.get(before);
    if (level === undefined || level === vocabulary.level(language, word)) continue;
    if (!met.has(word) && !named.has(before)) continue;
    forms.readAs(language, word, before);
    kept++;
  }
  return kept;
}
