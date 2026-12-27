/**
 * Once per language, when its table of word forms is in use: words whose level an earlier version moved to a
 * wrong dictionary form get it back (src/vocab/restore-moved.ts), with one undo.
 */
import { loadSittings, readSittings } from '../diary/sittings';
import { formTable } from '../forms/registry';
import { forms } from '../phrases/forms';
import { readStored, writeStored } from '../storage';
import { isStoredLevel, type Level } from '../types';
import { getLemmas } from '../vocab/db';
import { movedLevels } from '../vocab/restore-moved';
import { BEFORE_FORMS_KEY } from '../vocab/before-forms';
import { levelOrder, undoSet, vocabulary } from '../vocab/vocabulary';
import { showUndo } from './state';

/** localStorage: the languages whose levels have been given back, { "es": "2026-12-04T13:50:00.000Z" }. */
export const GIVEN_BACK_KEY = 'hilight-levels-given-back';

function givenBack(): Record<string, string> {
  try {
    const parsed: unknown = JSON.parse(readStored(GIVEN_BACK_KEY) ?? '{}');
    return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

/** The level each word last had in the reader's records: the rows kept before levels followed forms, then the diary. */
export function recordedLevels(language: string): Map<string, Level> {
  const recorded = new Map<string, Level>();
  try {
    const before: unknown = JSON.parse(readStored(`${BEFORE_FORMS_KEY}:${language}`) ?? 'null');
    const rows = typeof before === 'object' && before !== null ? (before as { words?: unknown }).words : null;
    if (Array.isArray(rows)) {
      for (const row of rows) if (Array.isArray(row) && typeof row[0] === 'string' && isStoredLevel(row[1])) recorded.set(row[0], row[1]);
    }
  } catch {
    // No rows kept: the diary alone.
  }
  const sittings = readSittings().filter((s) => s.language === language).sort((a, b) => a.start - b.start);
  for (const sitting of sittings) {
    // A bulk mark's words are in its notes, not among the sitting's words (withoutBulkLevels).
    for (const mark of sitting.bulk ?? []) for (const word of mark.words) recorded.set(word, mark.level);
    for (const { word, to } of sitting.words) if (to !== undefined) recorded.set(word, to);
  }
  return recorded;
}

/** Give back the language's moved levels, once, if its table is in use. Returns how many words got theirs back. */
export async function giveBackMovedLevels(language: string): Promise<number> {
  if (!formTable(language) || givenBack()[language]) return 0;
  await Promise.all([vocabulary.load(language), loadSittings()]);
  const lemmas = await getLemmas(language).catch(() => new Map<string, string | null>());
  const recorded = recordedLevels(language);
  const entries = movedLevels({
    saved: new Map(vocabulary.saved(language).map(({ word, level }) => [word, level])),
    recorded,
    isOwnForm: (word) => vocabulary.levelWord(language, word) === word,
    otherForms: (word) => forms.candidates(language, word).filter((form) => form !== word),
    words: [...lemmas.keys(), ...recorded.keys()],
    rank: levelOrder,
  });
  writeStored(GIVEN_BACK_KEY, JSON.stringify({ ...givenBack(), [language]: new Date().toISOString() }));
  if (entries.length === 0) return 0;
  const previous = await vocabulary.set(language, entries, { exact: true });
  const example = entries.slice(0, 3).map((e) => `“${e.word}”`).join(', ');
  const count = entries.length === 1 ? '1 word' : `${entries.length} words`;
  // Said in the What changed card, with its Undo (MA4).
  showUndo(`After an update to HiLight, the level of ${count} (${example}) had changed. HiLight has put back the level you gave ${entries.length === 1 ? 'it' : 'them'}.`, undoSet(vocabulary, language, previous), { place: 'what-changed', key: `${language}-levels-given-back` });
  return entries.length;
}
