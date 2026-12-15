/**
 * Once per language, when its table of word forms is in use: saved words that an earlier version joined under a
 * dictionary form they are not a form of are given back their own level. Norwegian "å" ("for å drikke", to drink) was
 * taken for a form of the rare verb åe, and the reader's saved "å" was listed under åe (Ane, 11 Dec 2026): one-letter
 * words were put after the table's other words, as if they were names of letters (see lettersLast in
 * forms/registry.ts). The joins are kept under Backups, Recent changes (changes.ts, kind "joined"), with each word's
 * level before; a word is given back where it is now its own dictionary form, has no level of its own, and another
 * dictionary form it could have holds a level. That form's level goes, unless the reader changed it after the join.
 */
import { formTable } from '../forms/registry';
import { forms } from '../phrases/forms';
import { readStored, writeStored } from '../storage';
import { listChanges } from '../vocab/changes';
import { undoSet, vocabulary, type DatedWordLevel } from '../vocab/vocabulary';
import { showUndo } from './state';

/** localStorage: the languages whose joins have been checked, { "nb": "2026-12-11T15:00:00.000Z" }. */
export const JOINED_BACK_KEY = 'hilight-joined-given-back';

function checked(): Record<string, string> {
  try {
    const parsed: unknown = JSON.parse(readStored(JOINED_BACK_KEY) ?? '{}');
    return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

/** Give back the language's wrongly joined words, once, if its table is in use. Returns how many got theirs back. */
export async function giveBackWronglyJoined(language: string): Promise<number> {
  if (!formTable(language) || checked()[language]) return 0;
  await vocabulary.load(language);
  const records = (await listChanges()).filter((record) => record.language === language && record.cause.kind === 'joined');
  writeStored(JOINED_BACK_KEY, JSON.stringify({ ...checked(), [language]: new Date().toISOString() }));
  const saved = new Map(vocabulary.saved(language).map(({ word, level }) => [word, level]));
  const entries: DatedWordLevel[] = [];
  const given = new Set<string>();
  const emptied = new Set<string>();
  for (const record of records.sort((a, b) => b.at - a.at)) {
    for (const { word, before } of record.words) {
      if (before === 0 || given.has(word) || saved.has(word) || vocabulary.levelWord(language, word) !== word) continue;
      const wentTo = forms.candidates(language, word).find((form) => form !== word && saved.has(form) && vocabulary.levelWord(language, form) === form);
      if (wentTo === undefined) continue;
      given.add(word);
      entries.push({ word, level: before });
      // The form it went to keeps its level where the reader set it after the join.
      const changed = vocabulary.changedAt(language, wentTo);
      if (!emptied.has(wentTo) && (changed === undefined || changed <= record.at)) {
        emptied.add(wentTo);
        entries.push({ word: wentTo, level: 0 });
      }
    }
  }
  if (given.size === 0) return 0;
  const previous = await vocabulary.set(language, entries, { exact: true });
  const words = [...given];
  const message =
    words.length === 1
      ? `“${words[0]}” is a word of its own again, with the level you gave it.`
      : `${words.length} words are words of their own again (${words.slice(0, 3).map((w) => `“${w}”`).join(', ')}), with the levels you gave them.`;
  showUndo(message, undoSet(vocabulary, language, previous), { place: 'what-changed', key: `${language}-joined-back` });
  return given.size;
}
