/**
 * Once per language, when its table of word forms is in use: levels that HiLight moved to another word by itself when it
 * was opened again are given back (Ane, 22 Dec 2026: "Give them back, with Undo"). A mark on "могу", I can, was saved
 * under its dictionary form мочь. The spelling мочь alone is usually listed under смочь, so the next time the words were
 * read the level was moved there, and могу showed none. Now a saved dictionary form is a word of its own (rule (b) in
 * src/phrases/forms.ts), and no level is moved again; this is for the levels moved before.
 *
 * The moves are kept for 30 days under Backups, Recent changes (changes.ts, kind "joined"). A word is given its level
 * back where all of this holds:
 * - it is a dictionary form, has no level now, and a word the reader has met is a form of it ("могу");
 * - the word its level went to is known, and has not been given another level since: a newer level is left alone.
 * The word the level went to loses it only where the reader has met no form of it, and their diary covers the time the
 * level was given and names no mark on that word; else it is kept, as the reader may have given it.
 */
import { loadSittings, readSittings } from '../diary/sittings';
import { formTable } from '../forms/registry';
import { forms } from '../phrases/forms';
import { readStored, writeStored } from '../storage';
import { spellingKeyOf } from '../text/word-key';
import { listChanges } from '../vocab/changes';
import { getLemmas } from '../vocab/db';
import { levelForms } from '../vocab/level-forms';
import { putBack, undoSet, vocabulary, type DatedWordLevel } from '../vocab/vocabulary';
import { allEncounters } from './encounters';
import { formatCount } from './format';
import { recordedLevels } from './give-back-levels';
import { showUndo } from './state';

/** localStorage: the languages gone through, { "ru": "2026-12-22T15:00:00.000Z" }. */
export const MOVED_ON_REOPENING_KEY = 'hilight-moved-on-reopening';
/** At most this many words are named in the message. */
const NAMED = 6;

function done(): Record<string, string> {
  try {
    const parsed: unknown = JSON.parse(readStored(MOVED_ON_REOPENING_KEY) ?? '{}');
    return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

/** The words the reader has met, looked up or marked, each with the dictionary form it has now. */
async function wordsMet(language: string): Promise<Map<string, string>> {
  const lemmas = await getLemmas(language).catch(() => new Map<string, string | null>());
  const met = new Set([...Object.keys(allEncounters(language)), ...lemmas.keys()]);
  return new Map([...met].map((word) => [word, spellingKeyOf(forms.formOf(language, word), language)]));
}

/** The word a level went to: one the moved word could be a form of, whose level is no newer than the move; the one its spelling is usually listed under comes first, and without that only the single one there is. */
function wordItWentTo(language: string, word: string, movedAt: number, saved: ReadonlyMap<string, unknown>): string | undefined {
  const could = [...new Set(forms.candidates(language, word).map((form) => spellingKeyOf(form, language)))].filter((form) => form !== word && saved.has(form));
  if (could.some((form) => (vocabulary.changedAt(language, form) ?? 0) > movedAt)) return undefined;
  const usual = vocabulary.levelWord(language, word);
  return could.includes(usual) ? usual : could.length === 1 ? could[0] : undefined;
}

/** What the message says of the words given their levels back. */
export function givenBackMessage(moves: readonly { word: string; wentTo: string }[]): string {
  const [first] = moves;
  if (moves.length === 1) return `An earlier version of HiLight moved the level you gave “${first!.word}” to “${first!.wentTo}” by mistake. HiLight has put it back.`;
  const names = moves.slice(0, NAMED).map(({ word }) => `“${word}”`).join(', ');
  const more = moves.length > NAMED ? ` and ${formatCount(moves.length - NAMED)} more` : '';
  return `An earlier version of HiLight moved the levels you gave ${formatCount(moves.length)} words to other words by mistake: ${names}${more}. HiLight has put them back.`;
}

/** Give back the language's levels moved on reopening, once, if its table is in use. Returns how many words got theirs back. */
export async function giveBackLevelsMovedOnReopening(language: string): Promise<number> {
  if (!formTable(language) || done()[language]) return 0;
  await Promise.all([vocabulary.load(language), loadSittings()]);
  const records = (await listChanges()).filter((record) => record.language === language && record.cause.kind === 'joined');
  const saved = new Map(vocabulary.saved(language).map(({ word, level }) => [word, level]));
  const met = records.length > 0 ? await wordsMet(language) : new Map<string, string>();
  const formsMet = new Set([...met].flatMap(([word, form]) => (word === form ? [] : [form])));
  const recorded = recordedLevels(language);
  const sittings = readSittings().filter((sitting) => sitting.language === language);
  const inDiary = (at: number | undefined) => at !== undefined && sittings.some(({ start, end }) => start <= at && at <= end);
  const moves = new Map<string, { word: string; wentTo: string }>();
  const entries = new Map<string, DatedWordLevel>();
  for (const record of records.sort((a, b) => b.at - a.at)) {
    for (const { word } of record.words) {
      if (moves.has(word) || saved.has(word) || !formsMet.has(word) || levelForms.rowOf(language, word) !== word) continue;
      const wentTo = wordItWentTo(language, word, record.at, saved);
      if (wentTo === undefined) continue;
      const changed = vocabulary.changedAt(language, wentTo);
      moves.set(word, { word, wentTo });
      // A level moved with no other in its way is the one the other word has now.
      entries.set(word, { word, level: recorded.get(word) ?? saved.get(wentTo)!, ...(changed !== undefined && { changed }) });
      if (!recorded.has(wentTo) && !met.has(wentTo) && !formsMet.has(wentTo) && inDiary(changed)) entries.set(wentTo, { word: wentTo, level: 0 });
    }
  }
  writeStored(MOVED_ON_REOPENING_KEY, JSON.stringify({ ...done(), [language]: new Date().toISOString() }));
  if (moves.size === 0) return 0;
  const previous = await putBack(vocabulary, language, [...entries.values()]);
  showUndo(givenBackMessage([...moves.values()]), undoSet(vocabulary, language, previous), { place: 'what-changed', key: `${language}-moved-on-reopening` });
  return moves.size;
}
