/**
 * Once per language on this device and per version of its same-word rule (src/text/word-key.ts, keyVersion): words
 * saved under spellings the rule now makes one word ("don’t" and "don't", Arabic كَتَبَ and كتب) are moved to the
 * key's spelling, with their notes, practice, saved phrases, places on the reader's lists and picked definitions, with
 * one undo. Where several spellings had a level, the one the reader set last wins, else the one further along
 * (src/vocab/same-word.ts); the level it replaced is kept under Recent changes too.
 *
 * Closed in the middle, nothing is lost and the next opening finishes the work: what goes with a word is moved before
 * its level, each part is written under the new spelling no later than it leaves the old one, and the version is noted
 * only once all of it is stored. Done again, it finds nothing left to move.
 */
import { notes } from '../notes/notes';
import { getNotes } from '../notes/db';
import { joinNotes, type NoteRow } from '../notes/store';
import { getPhrases } from '../phrases/db';
import { phraseStore, withKeyedWords, type SavedPhrase } from '../phrases/store';
import { loadPractice, PHRASE_PRACTICE_KEY, PRACTICE_KEY, practiceStored, records, restoreRecord, type RecordsKey } from '../practice/store';
import { HISTORY_LENGTH, type PracticeRecord } from '../practice/schedule';
import { readStored, writeStored } from '../storage';
import { hasTypographicApostrophe } from '../text/apostrophes';
import { capitalisesNouns, keyVersion, primaryLanguage, spellingKeyOf } from '../text/word-key';
import { forgetChange, recordChange } from '../vocab/changes';
import { getWords } from '../vocab/db';
import { keptLevel, wordJoins, type DatedLevel, type WordJoin } from '../vocab/same-word';
import { levelForms } from '../vocab/level-forms';
import { rememberNounCapital, rememberShownForm, restoreShownForm, shownForm, storedShownForm } from '../vocab/shown-forms';
import { levelOrder, undoSet, vocabulary } from '../vocab/vocabulary';
import { keyWordsOnLists } from '../vocab/word-lists';
import { keyPickedWords } from './sense-picks';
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
  const joined: Joined = { version: keyVersion(), at: new Date().toISOString() };
  writeStored(WORDS_JOINED_KEY, JSON.stringify({ ...readObject(WORDS_JOINED_KEY), [language]: joined }));
}

type Undo = () => Promise<unknown>;

/**
 * Whether what is kept now is still what the joining stored. An undo leaves the rest as it is: a note, an answer in
 * Practice or a place on a list that the reader gave a word since is newer than the joining.
 */
const unchanged = (now: unknown, stored: unknown): boolean => JSON.stringify(now ?? null) === JSON.stringify(stored ?? null);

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
  const changes: { word: string; before: PracticeRecord | undefined; after: PracticeRecord | undefined }[] = [];
  for (const { to, from, first } of moves) {
    const spellings = [...new Set([first, to, ...from])];
    const found = spellings.map((word) => current[word]).filter((record): record is PracticeRecord => record !== undefined);
    const [kept, ...others] = found;
    if (!kept) continue;
    const record = joinedRecord(kept, others);
    for (const word of new Set([to, ...from])) changes.push({ word, before: current[word], after: word === to ? record : undefined });
    restoreRecord(language, to, record, key);
    for (const word of from) if (word !== to) restoreRecord(language, word, undefined, key);
  }
  return async () => {
    const now = records(language, key);
    for (const { word, before } of changes.filter(({ word, after }) => unchanged(now[word], after))) restoreRecord(language, word, before, key);
  };
}

/** Each joined word is shown as the spelling whose level was kept, else the first other (its vowel marks, see src/vocab/shown-forms.ts). */
function keepShownForms(language: string, joins: readonly WordJoin[]): () => void {
  const before = joins.map(({ word }) => [word, storedShownForm(language, word)] as const);
  for (const { word, from, keptFrom } of joins) {
    const shown = keptFrom === word ? from[0]! : keptFrom;
    rememberShownForm(language, word, shown);
    rememberNounCapital(language, word, shown);
  }
  return () => {
    for (const [word, shown] of before) restoreShownForm(language, word, shown);
  };
}

/** The practice records under spellings that are not their key's, each moved to it: of words joined, and any whose level was joined before HiLight was closed. */
function practiceMoves(language: string, joins: readonly WordJoin[]): RecordMove[] {
  const keptFrom = new Map(joins.map((join) => [join.word, join.keptFrom]));
  const moves = new Map<string, RecordMove>();
  for (const word of Object.keys(records(language, PRACTICE_KEY))) {
    const to = spellingKeyOf(word, language);
    if (to === word) continue;
    const move = moves.get(to) ?? { to, from: [], first: keptFrom.get(to) ?? to };
    move.from.push(word);
    moves.set(to, move);
  }
  return [...moves.values()];
}

/** The language's saved words, each with the date its level was set where that is known. */
function datedLevels(language: string): DatedLevel[] {
  return vocabulary.saved(language).map(({ word, level }) => {
    const changed = vocabulary.changedAt(language, word);
    return changed === undefined ? { word, level } : { word, level, changed };
  });
}

/** Levels of saved words, and the undo. The levels replaced by another are kept under Recent changes. */
async function joinLevels(language: string, joins: readonly WordJoin[], saved: readonly DatedLevel[]): Promise<Undo> {
  const byWord = new Map(saved.map((row) => [row.word, row]));
  const replaced = joins.flatMap((join) => {
    const others = [join.word, ...join.from].filter((word) => word !== join.keptFrom).flatMap((word) => byWord.get(word) ?? []);
    const lost = others.filter((row) => row.level !== join.row.level);
    return lost.length === 0 ? [] : [{ ...keptLevel(lost, levelOrder), word: join.word, set: byWord.get(join.keptFrom)!.changed !== undefined }];
  });
  const setLast = replaced.filter((row) => row.set).length;
  const kept = setLast === replaced.length ? 'set' : setLast === 0 ? 'further' : 'both';
  const levelNow = new Map(joins.map(({ row }) => [row.word, row.level]));
  // Kept before the levels are joined: closed in between, no level is lost.
  const recorded = await recordChange(language, { kind: 'spellings', kept }, replaced, (word) => levelNow.get(word) ?? 0);
  // Joined from the levels as they are at this moment: one the reader gave while the rest was stored is the one set last.
  const entries = wordJoins(datedLevels(language), language, levelOrder).flatMap(({ row, from }) => [row, ...from.map((word) => ({ word, level: 0 as const }))]);
  const previous = await vocabulary.set(language, entries, { exact: true, dated: true });
  const undoLevels = undoSet(vocabulary, language, previous);
  return async () => {
    await undoLevels();
    if (recorded) await forgetChange(recorded);
  };
}

/** Whether every level is stored under its new spelling, and none under an old one (the database may have refused the write). */
async function joinsStored(language: string, joins: readonly WordJoin[]): Promise<boolean> {
  if (joins.length === 0) return true;
  const stored = new Set((await getWords(language)).map(({ word }) => word));
  return joins.every(({ word, from }) => stored.has(word) && from.every((other) => !stored.has(other)));
}

/** Rows by the word or phrase they are kept under; null where none is. */
type Rows<T> = [string, T | null][];

/**
 * Put rows under their new spellings, and take them from the old ones only once the database holds the new: refused
 * (a full device) or closed in between, both are there, and the next opening goes on from them. All in two writes,
 * as one for each row held a phone for seconds. Returns the undo.
 */
async function respell<T>(
  next: ReadonlyMap<string, T>,
  old: readonly string[],
  { now, restore, stored }: { now(key: string): T | null; restore(rows: Rows<T>): Promise<void>; stored(): Promise<ReadonlySet<string>> },
): Promise<Undo> {
  const gone = old.filter((key) => !next.has(key));
  if (next.size === 0 && gone.length === 0) return async () => {};
  const before = [...new Set([...next.keys(), ...gone])].map((key): [string, T | null] => [key, now(key)]);
  await restore([...next]);
  const kept = await stored();
  if (![...next.keys()].every((key) => kept.has(key))) throw new Error('the joined rows could not be stored');
  await restore(gone.map((key) => [key, null]));
  return () => restore(before.filter(([key]) => unchanged(now(key), next.get(key))));
}

/** Notes kept under another spelling move to the key's, joined to a note there. Returns the undo. */
async function moveNotes(language: string): Promise<Undo> {
  const byWord = new Map(notes.list(language).map((note) => [note.word, note]));
  const next = new Map<string, NoteRow>();
  const old: string[] = [];
  for (const note of byWord.values()) {
    const word = notes.keyOf(language, spellingKeyOf(note.word, language));
    if (spellingKeyOf(note.word, language) === note.word || word === note.word) continue;
    const there = next.get(word) ?? byWord.get(word);
    next.set(word, { language, word, text: there ? joinNotes(there.text, note.text) : note.text, updated: there && there.updated > note.updated ? there.updated : note.updated });
    old.push(note.word);
  }
  return respell(next, old, {
    now: (word) => notes.list(language).find((note) => note.word === word) ?? null,
    restore: (rows) => notes.restore(language, rows),
    stored: async () => new Set((await getNotes(language)).map(({ word }) => word)),
  });
}

/** Saved phrases with other spellings in their words: under the keys' spellings, the level further along kept where both were saved. */
async function joinPhrases(language: string): Promise<{ joined: number; undo: Undo }> {
  const byId = new Map(phraseStore.list(language).map((row) => [row.id, row]));
  const groups = new Map<string, SavedPhrase[]>();
  for (const row of byId.values()) {
    const keyed = withKeyedWords(row);
    if (keyed !== row) groups.set(keyed.id, [...(groups.get(keyed.id) ?? []), row]);
  }
  const next = new Map<string, SavedPhrase>();
  const recordMoves: RecordMove[] = [];
  let joined = 0;
  for (const [id, rows] of groups) {
    const there = byId.get(id);
    // A phrase whose variants alone are spelled otherwise stays under its own id.
    const all = there ? [there, ...rows.filter((row) => row.id !== id)] : rows;
    if (all.length > 1) joined++;
    const kept = keptLevel(all.map((row) => ({ word: row.id, level: row.level })), levelOrder).word;
    const note = all.reduce((text, row) => (row.note ? joinNotes(text, row.note) : text), '');
    const row = withKeyedWords({ ...byId.get(kept)! });
    if (note) row.note = note;
    next.set(id, row);
    recordMoves.push({ to: id, from: rows.map((other) => other.id), first: kept });
  }
  // Practice first: a phrase forgotten under its old spelling with its record still there would lose the record.
  const undoPractice = await moveRecords(language, recordMoves, PHRASE_PRACTICE_KEY);
  await practiceStored();
  const undoPhrases = await respell(next, [...groups.values()].flat().map((row) => row.id), {
    now: (id) => phraseStore.get(language, id) ?? null,
    restore: (rows) => phraseStore.restore(language, rows),
    stored: async () => new Set((await getPhrases(language)).map(({ id }) => id)),
  });
  return {
    joined,
    undo: async () => {
      await undoPhrases();
      await undoPractice();
    },
  };
}

/** What the joined spellings differed in, for the message: their apostrophes, else the marks the language's key leaves out. */
const MARKS: Readonly<Record<string, string>> = { ar: 'vowel marks', ru: 'stress marks', uk: 'stress marks' };

/** How the spellings joined differed, said after "written with different": apostrophes, the language's marks, or spellings. */
function differentWhat(language: string, spellings: readonly string[]): string {
  if (spellings.some(hasTypographicApostrophe)) return 'apostrophes';
  if (capitalisesNouns(language)) return 'capitals';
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
  const example = words.slice(0, 3).map((word) => `“${capitalisesNouns(language) ? shownForm(language, word) : word}”`).join(', ');
  if (what === 'capitals') return `Joined ${joined} that ${words.length + phrases === 1 ? 'was' : 'were'} saved twice, with and without a capital letter${example ? ` (${example})` : ''}`;
  return `Joined ${joined} written with different ${what}${example ? ` (${example})` : ''}`;
}

/**
 * Join the language's words saved under spellings that are not their key's to the key's spelling, once per version of
 * the language's same-word rule, when its dictionary forms are settled (no level moves before then, see
 * vocabulary.ts). Returns how many words and phrases had several spellings saved, which the reader is told of with an
 * undo; a word saved under one spelling only just moves.
 */
export async function joinSameWords(language: string): Promise<number> {
  if (joinedVersion(language) >= keyVersion() || levelForms.settled?.(language) === false) return 0;
  await Promise.all([vocabulary.load(language), notes.load(language), phraseStore.load(language)]);
  const saved = datedLevels(language);
  const joins = wordJoins(saved, language, levelOrder);
  await loadPractice();
  const undoPractice = await moveRecords(language, practiceMoves(language, joins), PRACTICE_KEY);
  const undoNotes = await moveNotes(language);
  const phrases = await joinPhrases(language);
  const undoLists = keyWordsOnLists(language);
  const undoPicks = keyPickedWords(language, joins.map(({ keptFrom }) => keptFrom));
  const undoShown = keepShownForms(language, joins);
  await practiceStored();
  const undoLevels = await joinLevels(language, joins, saved);
  if (await joinsStored(language, joins)) markJoined(language);
  const joinedWords = joins.filter(({ word, from }) => from.length > 1 || saved.some((row) => row.word === word)).map(({ word }) => word);
  const joined = joinedWords.length + phrases.joined;
  if (joined === 0) return 0;
  const undo = async () => {
    await undoLevels();
    undoShown();
    undoPicks();
    undoLists();
    await phrases.undo();
    await undoNotes();
    await undoPractice();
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
