/**
 * Once per language on this device: words saved before "don’t" and "don't" were one word (src/text/apostrophes.ts)
 * are moved to the straight spelling, with their notes, practice and saved phrases, with one undo. Where both
 * spellings had a level, the one the reader set last wins, else the one further along (src/vocab/apostrophes.ts).
 */
import { notes } from '../notes/notes';
import { joinNotes, type NoteRow } from '../notes/store';
import { phraseStore, withStraightWords, type SavedPhrase } from '../phrases/store';
import { PHRASE_PRACTICE_KEY, PRACTICE_KEY, records, restoreRecord } from '../practice/store';
import type { PracticeRecord } from '../practice/schedule';
import { readStored, writeStored } from '../storage';
import { hasTypographicApostrophe, straightApostrophes } from '../text/apostrophes';
import { apostropheJoins, keptLevel, type ApostropheJoin } from '../vocab/apostrophes';
import { levelForms } from '../vocab/level-forms';
import { levelOrder, undoSet, vocabulary } from '../vocab/vocabulary';
import { showUndo } from './state';

/** localStorage: the languages whose words have been joined, { "fr": "2026-12-07T13:50:00.000Z" }. */
export const APOSTROPHES_JOINED_KEY = 'hilight-apostrophes-joined';

function joinedLanguages(): Record<string, string> {
  try {
    const parsed: unknown = JSON.parse(readStored(APOSTROPHES_JOINED_KEY) ?? '{}');
    return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

type Undo = () => Promise<unknown>;

/** A practice record moved from other spellings to the straight one: each spelling's record before, for the undo. */
interface RecordMove {
  to: string;
  from: string[];
  /** The spelling whose record goes first (the one whose level was kept). */
  first: string;
}

/** Move practice records (under `key`) to the straight spellings: the first spelling's record, else any other's. */
function moveRecords(language: string, moves: readonly RecordMove[], key: string): Undo {
  const current = records(language, key);
  const before: [string, PracticeRecord | undefined][] = [];
  for (const { to, from, first } of moves) {
    const record = [first, to, ...from].map((word) => current[word]).find(Boolean);
    if (!record) continue;
    for (const word of new Set([to, ...from])) before.push([word, current[word]]);
    restoreRecord(language, to, record, key);
    for (const word of from) if (word !== to) restoreRecord(language, word, undefined, key);
  }
  return async () => {
    for (const [word, record] of before) restoreRecord(language, word, record, key);
  };
}

/** Levels and practice of saved words: the words joined (both spellings had a level), and the undo. */
async function joinLevels(language: string, joins: readonly ApostropheJoin[]): Promise<Undo> {
  const entries = joins.flatMap(({ row, from }) => [row, ...from.map((word) => ({ word, level: 0 as const }))]);
  const previous = await vocabulary.set(language, entries, { exact: true, dated: true });
  const undoLevels = undoSet(vocabulary, language, previous, { dated: true });
  const undoPractice = moveRecords(language, joins.map(({ word, from, keptFrom }) => ({ to: word, from, first: keptFrom })), PRACTICE_KEY);
  return async () => {
    await undoLevels();
    await undoPractice();
  };
}

/** Notes kept under another apostrophe move to the straight spelling, joined to a note there. Returns the undo. */
async function moveNotes(language: string): Promise<Undo> {
  const moving = notes.list(language).filter((note) => hasTypographicApostrophe(note.word));
  const before = new Map<string, NoteRow | null>();
  for (const note of moving) {
    const to = notes.keyOf(language, straightApostrophes(note.word));
    for (const word of [note.word, to]) if (!before.has(word)) before.set(word, notes.list(language).find((n) => n.word === word) ?? null);
    await notes.move(language, note.word, to);
  }
  return () => notes.restore(language, [...before]);
}

/** Saved phrases with another apostrophe in their words: under the straight words, the level further along kept where both were saved. */
async function joinPhrases(language: string): Promise<{ joined: number; undo: Undo }> {
  const changed = phraseStore.list(language).filter((row) => withStraightWords(row) !== row);
  const groups = new Map<string, SavedPhrase[]>();
  for (const row of changed) {
    const id = withStraightWords(row).id;
    groups.set(id, [...(groups.get(id) ?? []), row]);
  }
  const before: [string, SavedPhrase | null][] = [];
  const recordMoves: RecordMove[] = [];
  let joined = 0;
  for (const [id, rows] of groups) {
    const there = phraseStore.get(language, id) ?? null;
    const all = there ? [there, ...rows] : rows;
    if (all.length > 1) joined++;
    const kept = keptLevel(all.map((row) => ({ word: row.id, level: row.level })), levelOrder).word;
    const keptRow = all.find((row) => row.id === kept)!;
    const note = all.reduce((text, row) => (row.note ? joinNotes(text, row.note) : text), '');
    const next = withStraightWords({ ...keptRow });
    if (note) next.note = note;
    before.push([id, there], ...rows.map((row): [string, SavedPhrase] => [row.id, row]));
    for (const row of rows) await phraseStore.remove(language, row.id);
    await phraseStore.put(next);
    recordMoves.push({ to: id, from: rows.map((row) => row.id), first: kept });
  }
  const undoPractice = moveRecords(language, recordMoves, PHRASE_PRACTICE_KEY);
  return {
    joined,
    undo: async () => {
      for (const [id, row] of before) {
        if (row) await phraseStore.put(row);
        else await phraseStore.remove(language, id);
      }
      await undoPractice();
    },
  };
}

/** The message for the What changed card. */
export function joinedMessage(words: string[], phrases: number): string {
  const count = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n} ${many}`);
  const what = [words.length > 0 && count(words.length, 'word', 'words'), phrases > 0 && count(phrases, 'phrase', 'phrases')].filter(Boolean).join(' and ');
  const example = words.slice(0, 3).map((word) => `“${word}”`).join(', ');
  return `Joined ${what} written with different apostrophes${example ? ` (${example})` : ''}`;
}

/**
 * Join the language's words saved under another apostrophe to their straight spelling, once, when its dictionary
 * forms are settled (no level moves before then, see vocabulary.ts). Returns how many words and phrases had both
 * spellings saved, which the reader is told of with an undo; a word saved under one spelling only just moves.
 */
export async function joinApostropheSpellings(language: string): Promise<number> {
  if (joinedLanguages()[language] || levelForms.settled?.(language) === false) return 0;
  await Promise.all([vocabulary.load(language), notes.load(language), phraseStore.load(language)]);
  const saved = vocabulary.saved(language).map(({ word, level }) => {
    const changed = vocabulary.changedAt(language, word);
    return changed === undefined ? { word, level } : { word, level, changed };
  });
  writeStored(APOSTROPHES_JOINED_KEY, JSON.stringify({ ...joinedLanguages(), [language]: new Date().toISOString() }));
  const joins = apostropheJoins(saved, levelOrder);
  const undoLevels = await joinLevels(language, joins);
  const undoNotes = await moveNotes(language);
  const phrases = await joinPhrases(language);
  const joinedWords = joins.filter(({ word, from }) => from.length > 1 || saved.some((row) => row.word === word)).map(({ word }) => word);
  const joined = joinedWords.length + phrases.joined;
  if (joined === 0) return 0;
  const undo = async () => {
    await phrases.undo();
    await undoNotes();
    await undoLevels();
  };
  // Said in the What changed card, with its Undo (MA4).
  showUndo(joinedMessage(joinedWords, phrases.joined), undo, { place: 'what-changed', key: language });
  return joined;
}
