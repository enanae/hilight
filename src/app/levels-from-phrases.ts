/**
 * Levels that an earlier version moved from a word to the several words its dictionary names for it (oneWordForm), moved
 * back: German vorm was saved as "vor and dem" and showed no level in the book (29 Dec 2026). A level goes to the words
 * the reader's records name with one, else to every word that was looked up as that phrase. A backup of an earlier
 * version may bring such a row again, so this is done whenever a language's words are read; the reading history is read only when a look-up names several words.
 */
import { loadSittings } from '../diary/sittings';
import { moveRecords } from '../practice/store';
import type { Level } from '../types';
import { oneWordForm } from '../text/word-key';
import { recordChange } from '../vocab/changes';
import { getLemmasAsStored } from '../vocab/db';
import { vocabulary, type DatedWordLevel } from '../vocab/vocabulary';
import { recordedLevels } from './give-back-levels';

/** Returns how many phrases' levels went back to their words. */
export async function moveLevelsBackFromPhrases(language: string): Promise<number> {
  await vocabulary.load(language);
  const saved = new Map(vocabulary.saved(language).map(({ word, level }) => [word, level]));
  const phrases = [...saved].filter(([word]) => word.includes(' '));
  if (phrases.length === 0) return 0;
  const lemmas = [...(await getLemmasAsStored(language))].filter(([word, lemma]) => lemma !== null && oneWordForm(language, word, lemma) !== lemma);
  if (lemmas.length === 0) return 0;
  await loadSittings();
  const recorded = recordedLevels(language);
  const dated = (word: string, level: Level): DatedWordLevel => ({ word, level, changed: vocabulary.changedAt(language, word) });
  const entries: DatedWordLevel[] = [];
  const practice: { from: string; to: string }[] = [];
  const replaced: DatedWordLevel[] = [];
  for (const [phrase, level] of phrases) {
    const words = lemmas.filter(([, lemma]) => lemma === phrase).map(([word]) => word);
    if (words.length === 0) continue;
    const given = words.filter((word) => recorded.get(word));
    const owners = given.length > 0 ? given : words;
    practice.push({ from: phrase, to: owners[0]! });
    entries.push({ word: phrase, level: 0 });
    for (const word of owners) {
      // A word marked again since the update has two levels: the one set last stays, the other is kept under Recent changes.
      const levels = [dated(phrase, level), ...(saved.has(word) ? [dated(word, saved.get(word)!)] : [])].sort((a, b) => (b.changed ?? 0) - (a.changed ?? 0));
      entries.push({ ...levels[0]!, word });
      replaced.push(...levels.slice(1).map((other) => ({ ...other, word })));
    }
  }
  if (entries.length === 0) return 0;
  // Before the levels: closed in between, neither a word's place in Practice nor a level is lost.
  await moveRecords(language, practice);
  const levelNow = new Map(entries.map(({ word, level }) => [word, level]));
  await recordChange(language, { kind: 'spellings', kept: 'set' }, replaced, (word) => levelNow.get(word) ?? 0);
  await vocabulary.set(language, entries, { exact: true, dated: true });
  return entries.filter(({ level }) => level === 0).length;
}
