/**
 * Once per language on this device and per version of its same-word rule (src/text/word-key.ts, keyVersion): words
 * saved under spellings the rule now makes one word ("don’t" and "don't", Arabic كَتَبَ and كتب) are moved to the
 * key's spelling, with their notes, practice and saved phrases, with one undo. Where several spellings had a level,
 * the one the reader set last wins, else the one further along (src/vocab/same-word.ts).
 */
import { notes } from '../notes/notes';
import { joinNotes, type NoteRow } from '../notes/store';
import { phraseStore, withKeyedWords, type SavedPhrase } from '../phrases/store';
import { loadPractice, PHRASE_PRACTICE_KEY, PRACTICE_KEY, records, restoreRecord, type RecordsKey } from '../practice/store';
import { HISTORY_LENGTH, type PracticeRecord } from '../practice/schedule';
import { readStored, writeStored } from '../storage';
import { hasTypographicApostrophe } from '../text/apostrophes';
import { keyVersion, primaryLanguage, spellingKeyOf } from '../text/word-key';
import { keptLevel, wordJoins, type WordJoin } from '../vocab/same-word';
import { levelForms } from '../vocab/level-forms';
import { rememberShownForm, restoreShownForm, storedShownForm } from '../vocab/shown-forms';
import { levelOrder, undoSet, vocabulary } from '../vocab/vocabulary';
import { languageName, showUndo } from './state';

/**
 * localStorage, before 8 Dec 2026: the languages whose words were joined when apostrophes became one (version 1 of
 * the same-word rule), { "fr": "2026-12-07T13:50:00.000Z" }. Read, never written: it stands for version 1.
 */
export const APOSTROPHES_JOINED_KEY = 'hilight-apostrophes-joined';
/** localStorage: per language, the version of the same-word rule its words were last joined by, { "ar": { "version": 2, "at": "…" } }. */
export const WORDS_JOINED_KEY = 'hilight-words-joined';

interface Joined {
  version: number;
  at: string;
}

function readObject(key: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(readStored(key) ?? '{}');
    return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** The version of the same-word rule the language's words were last joined by: 0 when never. */
export function joinedVersion(language: string): number {
  const joined = readObject(WORDS_JOINED_KEY)[language] as Partial<Joined> | undefined;
  if (typeof joined?.version === 'number') return joined.version;
  return readObject(APOSTROPHES_JOINED_KEY)[language] ? 1 : 0;
}

function markJoined(language: string): void {
  const joined: Joined = { version: keyVersion(language), at: new Date().toISOString() };
  writeStored(WORDS_JOINED_KEY, JSON.stringify({ ...readObject(WORDS_JOINED_KEY), [language]: joined }));
}

type Undo = () => Promise<unknown>;

/** A practice record moved from other spellings to the key's: each spelling's record before, for the undo. */
export interface RecordMove {
  to: string;
  from: string[];
  /** The spelling whose record goes first (the one whose level was kept). */
  first: string;
}

/**
 * One practice record for spellings joined into one word: the kept spelling's schedule (`kept`), with the answers of
 * the others before its own, so that the word's history of answers keeps them all (the last HISTORY_LENGTH).
 */
export function joinedRecord(kept: PracticeRecord, others: readonly PracticeRecord[]): PracticeRecord {
  const answers = [...others.map((record) => record.answers ?? ''), kept.answers ?? ''].join('').slice(-HISTORY_LENGTH);
  return answers ? { ...kept, answers } : kept;
}

/** Move practice records (under `key`) to the keys' spellings: the first spelling's record, else any other's, with every spelling's answers. */
export async function moveRecords(language: string, moves: readonly RecordMove[], key: RecordsKey): Promise<Undo> {
  await loadPractice();
  const current = { ...records(language, key) };
  const before: [string, PracticeRecord | undefined][] = [];
  for (const { to, from, first } of moves) {
    const spellings = [...new Set([first, to, ...from])];
    const found = spellings.map((word) => current[word]).filter((record): record is PracticeRecord => record !== undefined);
    const [kept, ...others] = found;
    if (!kept) continue;
    const record = joinedRecord(kept, others);
    for (const word of new Set([to, ...from])) before.push([word, current[word]]);
    restoreRecord(language, to, record, key);
    for (const word of from) if (word !== to) restoreRecord(language, word, undefined, key);
  }
  return async () => {
    for (const [word, record] of before) restoreRecord(language, word, record, key);
  };
}

/** Each joined word is shown as the spelling whose level was kept, else the first other (its vowel marks, see src/vocab/shown-forms.ts). */
function keepShownForms(language: string, joins: readonly WordJoin[]): () => void {
  const before = joins.map(({ word }) => [word, storedShownForm(language, word)] as const);
  for (const { word, from, keptFrom } of joins) rememberShownForm(language, word, keptFrom === word ? from[0]! : keptFrom);
  return () => {
    for (const [word, shown] of before) restoreShownForm(language, word, shown);
  };
}

/** Levels and practice of saved words: the words joined (both spellings had a level), and the undo. */
async function joinLevels(language: string, joins: readonly WordJoin[]): Promise<Undo> {
  const entries = joins.flatMap(({ row, from }) => [row, ...from.map((word) => ({ word, level: 0 as const }))]);
  const previous = await vocabulary.set(language, entries, { exact: true, dated: true });
  const undoLevels = undoSet(vocabulary, language, previous);
  const undoPractice = await moveRecords(language, joins.map(({ word, from, keptFrom }) => ({ to: word, from, first: keptFrom })), PRACTICE_KEY);
  const undoShown = keepShownForms(language, joins);
  return async () => {
    await undoLevels();
    await undoPractice();
    undoShown();
  };
}

/** Notes kept under another spelling move to the key's, joined to a note there. Returns the undo. */
async function moveNotes(language: string): Promise<Undo> {
  const moving = notes.list(language).filter((note) => spellingKeyOf(note.word, language) !== note.word);
  const before = new Map<string, NoteRow | null>();
  for (const note of moving) {
    const to = notes.keyOf(language, spellingKeyOf(note.word, language));
    for (const word of [note.word, to]) if (!before.has(word)) before.set(word, notes.list(language).find((n) => n.word === word) ?? null);
    await notes.move(language, note.word, to);
  }
  return () => notes.restore(language, [...before]);
}

/** Saved phrases with other spellings in their words: under the keys' spellings, the level further along kept where both were saved. */
async function joinPhrases(language: string): Promise<{ joined: number; undo: Undo }> {
  const changed = phraseStore.list(language).filter((row) => withKeyedWords(row) !== row);
  const groups = new Map<string, SavedPhrase[]>();
  for (const row of changed) {
    const id = withKeyedWords(row).id;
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
    const next = withKeyedWords({ ...keptRow });
    if (note) next.note = note;
    before.push([id, there], ...rows.map((row): [string, SavedPhrase] => [row.id, row]));
    for (const row of rows) await phraseStore.remove(language, row.id);
    await phraseStore.put(next);
    recordMoves.push({ to: id, from: rows.map((row) => row.id), first: kept });
  }
  const undoPractice = await moveRecords(language, recordMoves, PHRASE_PRACTICE_KEY);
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

/** What the joined spellings differed in, for the message: their apostrophes, else the marks the language's key leaves out. */
const MARKS: Readonly<Record<string, string>> = { ar: 'vowel marks', ru: 'stress marks', uk: 'stress marks' };

/** How the spellings joined differed, said after "written with different": apostrophes, the language's marks, or spellings. */
function differentWhat(language: string, spellings: readonly string[]): string {
  if (spellings.some(hasTypographicApostrophe)) return 'apostrophes';
  return MARKS[primaryLanguage(language)] ?? 'spellings';
}

/**
 * The message for the What changed card: "Joined 12 Arabic words written with different vowel marks (“كتب”)".
 * The language is named where the difference is its own (marks).
 */
export function joinedMessage(words: string[], phrases: number, language = '', spellings: readonly string[] = []): string {
  const what = differentWhat(language, spellings);
  const kind = MARKS[primaryLanguage(language)] === what ? `${languageName(language)} ` : '';
  const count = (n: number, one: string, many: string) => (n === 1 ? `1 ${kind}${one}` : `${n} ${kind}${many}`);
  const joined = [words.length > 0 && count(words.length, 'word', 'words'), phrases > 0 && count(phrases, 'phrase', 'phrases')].filter(Boolean).join(' and ');
  const example = words.slice(0, 3).map((word) => `“${word}”`).join(', ');
  return `Joined ${joined} written with different ${what}${example ? ` (${example})` : ''}`;
}

/**
 * Join the language's words saved under spellings that are not their key's to the key's spelling, once per version of
 * the language's same-word rule, when its dictionary forms are settled (no level moves before then, see
 * vocabulary.ts). Returns how many words and phrases had several spellings saved, which the reader is told of with an
 * undo; a word saved under one spelling only just moves.
 */
export async function joinSameWords(language: string): Promise<number> {
  if (joinedVersion(language) >= keyVersion(language) || levelForms.settled?.(language) === false) return 0;
  await Promise.all([vocabulary.load(language), notes.load(language), phraseStore.load(language)]);
  const saved = vocabulary.saved(language).map(({ word, level }) => {
    const changed = vocabulary.changedAt(language, word);
    return changed === undefined ? { word, level } : { word, level, changed };
  });
  markJoined(language);
  const joins = wordJoins(saved, language, levelOrder);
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
  const spellings = joins.flatMap(({ from }) => from);
  showUndo(joinedMessage(joinedWords, phrases.joined, language, spellings), undo, { place: 'what-changed', key: `${language}-same-words` });
  return joined;
}

/** How long after a word is saved its joining under its dictionary form goes without a message. */
export const JUST_SAVED_MS = 20_000;

/**
 * Whether every word joined under its dictionary form was saved moments ago (`changedAt`: when a word's level was set,
 * ms). The reader tapped it before the book's table of forms was ready, and the join only puts it where it would have
 * gone: a message would be news about nothing they did (coordinator as product owner, 14 Dec 2026). The words still
 * join, and their practice records move with them.
 */
export function allJustSaved(moved: readonly { from: string; to: string }[], changedAt: (word: string) => number | undefined, now: number): boolean {
  return moved.every(({ from, to }) => {
    const at = changedAt(to) ?? changedAt(from);
    return at !== undefined && now - at < JUST_SAVED_MS;
  });
}
