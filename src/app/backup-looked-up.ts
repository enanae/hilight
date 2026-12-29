/**
 * The lookups that decide which level a word shows (src/phrases/looked-up.ts), in and out of a backup.
 */
import { forms } from '../phrases/forms';
import { cleanLookedUpForms, lookupsForSavedWords, lookupsToTake, type LookedUpForms } from '../phrases/looked-up';
import type { VocabRow } from '../types';
import { getLemmas, getLemmasAsStored, putLemmas } from '../vocab/db';
import { vocabulary } from '../vocab/vocabulary';

/** The lookups on this device that a backup with these saved words takes, per language. A language is not read into memory for it (make-backup.ts, backupWordRows). */
export async function lookedUpFormsFor(rows: readonly VocabRow[]): Promise<LookedUpForms> {
  const saved = new Map<string, Set<string>>();
  for (const { language, word } of rows) {
    const words = saved.get(language);
    if (words) words.add(word);
    else saved.set(language, new Set([word]));
  }
  const found: LookedUpForms = {};
  for (const [language, words] of saved) {
    // As stored: a level still saved under a phrase finds its word again by it (levels-from-phrases.ts).
    const lemmas = await getLemmasAsStored(language).catch(() => new Map<string, string | null>());
    if (lemmas.size === 0) continue;
    const known = { formWithoutLookups: forms.formWithoutLookups, levelWord: vocabulary.inMemory(language) ? vocabulary.levelWord : (_: string, word: string) => word };
    const lookups = lookupsForSavedWords(known, language, lemmas, words);
    if (Object.keys(lookups).length > 0) found[language] = lookups;
  }
  return found;
}

/**
 * Take in a backup's lookups, before its words: a level it adds must not decide what they are taken for. A word looked up
 * here, or showing a level here, stays as it is, so that opening a backup changes no level the reader sees.
 */
export async function takeLookedUpForms(value: unknown, isLanguage: (code: unknown) => boolean): Promise<void> {
  for (const [language, given] of Object.entries(cleanLookedUpForms(value, isLanguage))) {
    await vocabulary.load(language);
    const here = await getLemmas(language).catch(() => new Map<string, string | null>());
    const taken = lookupsToTake(given, here, (word) => vocabulary.level(language, word) !== 0);
    await putLemmas(language, taken).catch(() => {});
    await forms.load(language);
    for (const [word, form] of taken) forms.learn(language, word, form);
  }
}
