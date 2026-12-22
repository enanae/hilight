/**
 * Phrases saved before the app knew their grammar pattern ("voy a comer" before ir a + infinitive) are folded into the
 * pattern, once per language and per list of its patterns (pattern panel round, 17 Dec 2026: 9 of 17 readers wanted
 * it done for them, 7 wanted to be told once; nobody wanted the phrases left apart). A phrase is folded only when the
 * pattern takes all its words, so "tratando de mantener la calma" stays a phrase of its own. The pattern keeps its
 * level where the reader saved it, else the level further along; notes are joined, practice records move, the first
 * phrase's sentence and book become the pattern's, and the What changed card says what moved, with one Undo.
 */
import { joinNotes } from '../notes/store';
import { isSavedPattern } from '../phrases/chunks';
import { expressionAt, expressionsSettled, loadExpressions } from '../phrases/expressions';
import { forms } from '../phrases/forms';
import { loadPatterns, patternDefinition, patternsIn, patternWords, patternWordsBefore, type GrammarPattern, type PatternWord } from '../phrases/grammar-patterns';
import { phraseId, phraseStore, type SavedPhrase } from '../phrases/store';
import { PHRASE_PRACTICE_KEY } from '../practice/store';
import { readStored, writeStored } from '../storage';
import { levelForms } from '../vocab/level-forms';
import { keptLevel } from '../vocab/same-word';
import { levelOrder } from '../vocab/vocabulary';
import { moveRecords, type RecordMove } from './join-words';
import { savedAsList } from './noun-readings';
import { showUndo } from './state';

/**
 * localStorage: per language, the list of patterns its saved phrases were last folded by, and the phrases the reader
 * kept apart with Undo, never folded again: { "es": { "patterns": "1f3a…", "at": "…", "apart": ["voy a leer"] } }.
 */
export const PATTERNS_FOLDED_KEY = 'hilight-phrases-in-patterns';

type Folded = Record<string, { patterns?: unknown; apart?: unknown }>;

/** The ids of the language's phrases the reader kept apart from their patterns with Undo. */
function keptApart(language: string): Set<string> {
  const apart = foldedBefore()[language]?.apart;
  return new Set(Array.isArray(apart) ? apart.filter((id): id is string => typeof id === 'string') : []);
}

function rememberApart(language: string, ids: readonly string[]): void {
  const all = foldedBefore();
  writeStored(PATTERNS_FOLDED_KEY, JSON.stringify({ ...all, [language]: { ...all[language], apart: [...new Set([...keptApart(language), ...ids])] } }));
}

/**
 * A phrase the reader selected by hand inside a grammar pattern is kept as selected ("he vuelto a perder"), never
 * folded into the pattern later (interviews of 21 Dec 2026).
 */
export function keepApartFromPatterns(language: string, id: string): void {
  rememberApart(language, [id]);
}

/**
 * Raised when the fold does more, so that it runs again with the same patterns: 2, saved patterns follow their
 * pattern; 3, patterns saved as only words ("bin gegangen") follow it to their words with a "…".
 */
const FOLD_VERSION = 3;

function foldedBefore(): Folded {
  try {
    const parsed: unknown = JSON.parse(readStored(PATTERNS_FOLDED_KEY) ?? '{}');
    return typeof parsed === 'object' && parsed !== null ? (parsed as Folded) : {};
  } catch {
    return {};
  }
}

/** A short fingerprint of a language's patterns: a new pattern in an update folds the phrases it now takes. */
export function patternsFingerprint(patterns: readonly GrammarPattern[]): string {
  let hash = 5381;
  for (const char of patterns.map((pattern) => `${pattern.shown}\t${patternWords(pattern).join(' ')}`).join('\n')) hash = ((hash * 33) ^ char.charCodeAt(0)) >>> 0;
  return `${patterns.length}-${hash.toString(16)}`;
}

/**
 * A saved phrase's words as the page reads them for patterns (chunks.ts chunkBlock): each as printed in the phrase's
 * text where it can be found there, with its dictionary form and the text before it.
 */
export function phraseAsPatternWords(row: Pick<SavedPhrase, 'text' | 'words'>, formOf: (word: string) => string): PatternWord[] {
  const text = row.text;
  const lower = text.toLowerCase();
  let at = 0;
  return row.words.map((word, k) => {
    const found = lower.indexOf(word.toLowerCase(), at);
    const before = found < 0 ? (k === 0 ? '' : ' ') : text.slice(at, found);
    const printed = found < 0 ? word : text.slice(found, found + word.length);
    if (found >= 0) at = found + word.length;
    return { printed, forms: [word, formOf(word)], before: k === 0 ? '' : before };
  });
}

/**
 * The pattern that takes all of a saved phrase's words, or null (also for a saved pattern). A set phrase (어이가 없다,
 * 一緒に) is never one: it opens and is saved as the phrase of its words (expression-here.ts), so there is nothing to
 * fold, and its saved words may be the set phrase's own, the very row a fold would put and then remove. A phrase
 * the reader wrote a definition for stays its own too: the pattern's row has the pattern's definition, and the
 * reader's would be lost.
 */
export function patternOfPhrase(row: SavedPhrase, patterns: readonly GrammarPattern[], formOf: (word: string) => string): GrammarPattern | null {
  if (isSavedPattern(row) || row.definition?.from === 'yours') return null;
  const words = phraseAsPatternWords(row, formOf);
  const found = patternsIn(words, patterns);
  const only = found.length === 1 ? found[0]! : null;
  return only && !only.pattern.setPhrase && only.first === 0 && only.last === words.length - 1 ? only.pattern : null;
}

/**
 * Whether a saved phrase's words, all of them, are one of the language's fixed expressions ("as soon as", "pour
 * l'heure", "så gott som"): the page opens those as the expression, not as a pattern that also takes their words ("as …
 * as", "pour + infinitive", expression-here.ts), so the reader's expression stays saved as it is, with its meaning.
 */
export function isWholeExpression(row: Pick<SavedPhrase, 'language' | 'text' | 'words'>, expressions: ReadonlyMap<string, string>): boolean {
  if (expressions.size === 0) return false;
  const printed = row.text.split(/\s+/u).filter(Boolean);
  if (printed.length < 2) return false;
  const savedAs = new Map(printed.map((word, i) => [word.toLocaleLowerCase(row.language), row.words[i]]));
  const formsOf = (word: string) => {
    const as = savedAs.get(word);
    return [...new Set([...forms.candidates(row.language, word), ...(as ? [as] : [])])];
  };
  const found = expressionAt(printed, 0, row.language, expressions, formsOf);
  return found !== null && found.first === 0 && found.last === printed.length - 1;
}

/** The pattern's row once the phrases are folded into it (`there`: the pattern as saved, if it was). */
export function foldedRow(pattern: GrammarPattern, rows: readonly SavedPhrase[], there: SavedPhrase | null): SavedPhrase {
  const all = there ? [there, ...rows] : rows;
  const level = there ? there.level : keptLevel(rows.map((row) => ({ word: row.id, level: row.level })), levelOrder).level;
  const note = all.reduce((text, row) => (row.note ? joinNotes(text, row.note) : text), '');
  const oldest = [...rows].sort((a, b) => (a.saved < b.saved ? -1 : a.saved > b.saved ? 1 : 0))[0]!;
  const words = patternWords(pattern);
  const next: SavedPhrase = there
    ? { ...there }
    : { language: oldest.language, id: phraseId(words), text: pattern.shown, words, translation: null, definition: patternDefinition(pattern), sentence: oldest.sentence, book: oldest.book, level, saved: oldest.saved };
  next.level = level;
  if (note) next.note = note;
  return next;
}

/**
 * The pattern a saved pattern is now, when an update wrote that pattern with other words (〜ことがある was saved as
 * "… こと ある", now "〜る こと ある") or gave it another name (將 + object + verb, now 將 (will, or like 把)); null
 * when it is as saved, or cannot be told. Its words find it first, as the page does (chunks.ts), then its name.
 */
export function patternNow(row: SavedPhrase, patterns: readonly GrammarPattern[]): GrammarPattern | null {
  if (!isSavedPattern(row)) return patternSavedAsWords(row, patterns);
  const same = patterns.filter((pattern) => phraseId(patternWords(pattern)) === row.id);
  if (same.some((pattern) => pattern.shown === row.text)) return null;
  if (same.length > 0) return same.length === 1 ? same[0]! : null;
  const named = patterns.filter((pattern) => pattern.shown === row.text);
  return named.length === 1 ? named[0]! : null;
}

/**
 * The pattern a row of plain words is, when it was saved as one before a pattern of only words was kept with its "…"
 * (grammar-patterns.ts patternWords; sein + participle was "bin gegangen", أقل … من "أقل من"): it is saved under the
 * pattern's words of then and named as the pattern. A phrase or expression of the same words is the reader's and
 * stays: its text is as printed ("أقل من", the expression "less than"). Where the pattern's name is its words too
 * ("der er", "il y a"), the row is the pattern only with the pattern's own definition, as the pattern is saved.
 */
function patternSavedAsWords(row: SavedPhrase, patterns: readonly GrammarPattern[]): GrammarPattern | null {
  const found = patterns.filter((pattern) => {
    const before = patternWordsBefore(pattern);
    if (!before || phraseId(before) !== row.id || row.text !== pattern.shown) return false;
    return !namedAsWords(pattern.shown, row.id) || row.definition?.text === pattern.definition;
  });
  return found.length === 1 ? found[0]! : null;
}

/**
 * Whether a pattern's name is the words it was saved under, as a phrase of the page could be printed ("sen jälkeen,
 * kun", 怎麼也不): no place for a word ("…", "〜", "+") and the same letters.
 */
function namedAsWords(shown: string, id: string): boolean {
  const letters = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '');
  return !/[…〜～+]/u.test(shown) && letters(shown) === letters(id);
}

/**
 * Saved patterns follow their pattern to its words and name of today, with their level, note and practice, so that
 * the page draws them and their panel shows them saved. A pattern saved again under its new words keeps its level.
 */
async function followPatterns(language: string, patterns: readonly GrammarPattern[]): Promise<void> {
  const recordMoves: RecordMove[] = [];
  for (const row of phraseStore.list(language)) {
    const pattern = patternNow(row, patterns);
    if (!pattern) continue;
    const words = patternWords(pattern);
    const id = phraseId(words);
    if (id === row.id) {
      await phraseStore.put({ ...row, text: pattern.shown });
      continue;
    }
    const there = phraseStore.get(language, id) ?? null;
    const note = there?.note && row.note ? joinNotes(there.note, row.note) : (there?.note ?? row.note);
    // Saved under both: the row of today keeps its level; the translation and sentence of the other are kept where it has none.
    const next: SavedPhrase = there ? { ...there, translation: there.translation ?? row.translation, sentence: there.sentence ?? row.sentence, book: there.book ?? row.book } : { ...row, id, words, text: pattern.shown };
    if (note) next.note = note;
    await phraseStore.put(next);
    await phraseStore.remove(language, row.id);
    recordMoves.push({ to: id, from: [row.id], first: there ? id : row.id });
  }
  await moveRecords(language, recordMoves, PHRASE_PRACTICE_KEY);
}

/** The fold running for each language: a book opened as the language changes starts a second, which waits for it. */
const folding = new Map<string, Promise<number>>();

/** Fold the language's saved phrases into the grammar patterns that take all their words. Returns how many phrases moved. */
export function foldPhrasesIntoPatterns(language: string): Promise<number> {
  const running = folding.get(language);
  const run = (running ?? Promise.resolve(0)).catch(() => 0).then(() => foldOnce(language));
  const next = run.finally(() => {
    if (folding.get(language) === next) folding.delete(language);
  });
  folding.set(language, next);
  return next;
}

async function foldOnce(language: string): Promise<number> {
  if (levelForms.settled?.(language) === false) return 0;
  const patterns = await loadPatterns(language);
  if (patterns.length === 0) return 0;
  // With what the fold does as of this version: a device that folded before saved patterns followed their pattern does it again.
  const fingerprint = `${patternsFingerprint(patterns)}/${FOLD_VERSION}`;
  if (foldedBefore()[language]?.patterns === fingerprint) return 0;
  const [expressions] = await Promise.all([loadExpressions(language), phraseStore.load(language), forms.load(language)]);
  // Once only, so not without the expressions: a phrase that is one is not folded into a pattern.
  if (!expressionsSettled(language)) return 0;
  writeStored(PATTERNS_FOLDED_KEY, JSON.stringify({ ...foldedBefore(), [language]: { ...foldedBefore()[language], patterns: fingerprint, at: new Date().toISOString() } }));
  const apart = keptApart(language);
  await followPatterns(language, patterns);
  // A phrase still saved under a pattern's words of before its "…" is the reader's own phrase or expression ("أقل من",
  // "less than"; "der er" after a comma, "who is"), which was never folded, as it was the pattern's id: it stays so.
  const ownWords = new Set(patterns.flatMap((pattern) => {
    const before = patternWordsBefore(pattern);
    return before ? [phraseId(before)] : [];
  }));
  const formOf = (word: string) => forms.formOf(language, word);
  const groups = new Map<string, { pattern: GrammarPattern; rows: SavedPhrase[] }>();
  for (const row of phraseStore.list(language)) {
    const pattern = apart.has(row.id) || ownWords.has(row.id) || isWholeExpression(row, expressions) ? null : patternOfPhrase(row, patterns, formOf);
    if (!pattern) continue;
    const id = phraseId(patternWords(pattern));
    // Never the pattern's own row: folding it would put it and then remove it.
    if (id === row.id) continue;
    const group = groups.get(id);
    if (group) group.rows.push(row);
    else groups.set(id, { pattern, rows: [row] });
  }
  if (groups.size === 0) return 0;
  const before: [string, SavedPhrase | null][] = [];
  const recordMoves: RecordMove[] = [];
  const moved: [string, string][] = [];
  for (const [id, { pattern, rows }] of groups) {
    const there = phraseStore.get(language, id) ?? null;
    const next = foldedRow(pattern, rows, there);
    before.push([id, there], ...rows.map((row): [string, SavedPhrase] => [row.id, row]));
    await phraseStore.put(next);
    for (const row of rows) await phraseStore.remove(language, row.id);
    const first = there ? id : keptLevel(rows.map((row) => ({ word: row.id, level: row.level })), levelOrder).word;
    recordMoves.push({ to: id, from: rows.map((row) => row.id), first });
    for (const row of rows) moved.push([row.text, pattern.shown]);
  }
  const undoPractice = await moveRecords(language, recordMoves, PHRASE_PRACTICE_KEY);
  const folded = [...groups.values()].flatMap(({ rows }) => rows.map((row) => row.id));
  const undo = async () => {
    for (const [id, row] of before) {
      if (row) await phraseStore.put(row);
      else await phraseStore.remove(language, id);
    }
    await undoPractice();
    rememberApart(language, folded);
  };
  showUndo(`${savedAsList(moved, '', ['phrase', 'phrases'])}.`, undo, { place: 'what-changed', key: `${language}-patterns` });
  return moved.length;
}
