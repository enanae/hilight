/**
 * Levels that an earlier version moved from a word to the several words its dictionary names for it (oneWordForm), moved
 * back: German vorm was saved as "vor and dem" and showed no level in the book (29 Dec 2026). A level goes to the words
 * the reader's records name with one, else to every word that was looked up as that phrase. A backup of an earlier
 * version may bring such a row again, so this is done whenever a language's words are read; it costs nothing without one.
 */
import { loadSittings } from '../diary/sittings';
import { getLemmasAsStored } from '../vocab/db';
import { vocabulary, type DatedWordLevel } from '../vocab/vocabulary';
import { recordedLevels } from './give-back-levels';

/** Returns how many phrases' levels went back to their words. */
export async function moveLevelsBackFromPhrases(language: string): Promise<number> {
  await vocabulary.load(language);
  const saved = new Map(vocabulary.saved(language).map(({ word, level }) => [word, level]));
  const phrases = [...saved].filter(([word]) => word.includes(' '));
  if (phrases.length === 0) return 0;
  await loadSittings();
  const recorded = recordedLevels(language);
  const lemmas = [...(await getLemmasAsStored(language))].filter(([word]) => !word.includes(' '));
  const entries: DatedWordLevel[] = [];
  for (const [phrase, level] of phrases) {
    const words = lemmas.filter(([, lemma]) => lemma === phrase).map(([word]) => word);
    if (words.length === 0) continue;
    const given = words.filter((word) => recorded.get(word));
    const back = (given.length > 0 ? given : words).filter((word) => !saved.has(word));
    entries.push({ word: phrase, level: 0 }, ...back.map((word) => ({ word, level, changed: vocabulary.changedAt(language, phrase) })));
  }
  if (entries.length > 0) await vocabulary.set(language, entries, { exact: true, dated: true });
  return entries.filter(({ level }) => level === 0).length;
}
