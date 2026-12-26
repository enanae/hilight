/**
 * Once per language, when its table of word forms is in use: a word saved as a verb where the reader met it after an
 * article, as a noun, is moved to the noun. Before 10 Dec 2026, "los pedidos" (orders) was saved as the verb pedir:
 * the spelling pedido alone is usually pedir's participle, so a level could not be kept on the noun (Ane). The
 * sentence the word was last looked up in (encounters.ts) tells where it stood; the word's stored dictionary entry
 * tells which noun it is a form of. The spelling is then read as that noun (forms.readAs), and the level goes with it.
 */
import { formTable, tableForm } from '../forms/registry';
import { cachedEntry, sourceOf } from '../dictionary/definition-memory';
import { forms } from '../phrases/forms';
import { readStored, writeStored } from '../storage';
import { AFTER_ARTICLE, NOUN_OR_NUMBER, afterArticleOrPronoun, classFromWordBefore } from '../text/degree-words';
import { findByKey } from '../text/word-key';
import type { DictionaryEntry } from '../types';
import { undoSet, vocabulary, type DatedWordLevel } from '../vocab/vocabulary';
import { allEncounters, type Encounter } from './encounters';
import { earlierLevelWord } from './keep-shown-levels';
import { showUndo } from './state';

/** localStorage: the languages whose words have been checked, { "es": "2026-12-10T17:30:00.000Z" }. */
export const NOUN_READINGS_KEY = 'hilight-noun-readings';

function checked(): Record<string, string> {
  try {
    const parsed: unknown = JSON.parse(readStored(NOUN_READINGS_KEY) ?? '{}');
    return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

/** The noun the entry's lines make the spelling a form of ("plural of pedido"), or null. */
export function nounFormOf(entry: DictionaryEntry): string | null {
  const line = entry.definitions.find((d) => d.formOf && d.lemma && d.lemma !== entry.word && /^noun\b/iu.test(d.partOfSpeech.trim()));
  return line?.lemma ?? null;
}

/**
 * Whether the spelling stood right after an article in the sentence, where it is a noun: after an article that may
 * also be a pronoun ("los"), only when the entry gives the spelling no verb line of its own ("los pedidos": a noun and
 * a participle; "los pidió" would be a verb).
 */
export function afterArticle(spelling: string, sentence: string, language: string, entry: DictionaryEntry): boolean {
  const at = findByKey(sentence, spelling, language);
  if (at === null) return false;
  const before = sentence.slice(0, at.start);
  if ([AFTER_ARTICLE, NOUN_OR_NUMBER].includes(classFromWordBefore(before, language) ?? '')) return true;
  return afterArticleOrPronoun(before, language) && !entry.definitions.some((d) => /^verb\b/iu.test(d.partOfSpeech.trim()));
}

/** A spelling to move: the noun it is read as now, and the verb its level was saved under. */
interface Move {
  spelling: string;
  noun: string;
  saved: string;
}

async function moveOf(language: string, spelling: string, encounter: Encounter): Promise<Move | null> {
  if (forms.readingOf(language, spelling) !== undefined) return null;
  const saved = earlierLevelWord(language, spelling);
  if (saved === spelling || vocabulary.level(language, saved) === 0) return null;
  const entry = await cachedEntry(language, spelling, sourceOf(language).source);
  if (!entry || !afterArticle(spelling, encounter.sentence, language, entry)) return null;
  const noun = nounFormOf(entry);
  if (!noun || noun === saved || vocabulary.levelWord(language, noun) === noun) return null;
  return { spelling, noun, saved };
}

/** Move the language's nouns saved as verbs, once, if its table is in use. Returns how many spellings moved. */
export async function moveNounsSavedAsVerbs(language: string): Promise<number> {
  if (!formTable(language) || checked()[language]) return 0;
  await vocabulary.load(language);
  const met = Object.entries(allEncounters(language));
  const moves: Move[] = [];
  for (const [spelling, encounter] of met) {
    const move = await moveOf(language, spelling, encounter).catch(() => null);
    if (move) moves.push(move);
  }
  writeStored(NOUN_READINGS_KEY, JSON.stringify({ ...checked(), [language]: new Date().toISOString() }));
  if (moves.length === 0) return 0;
  const entries: DatedWordLevel[] = [];
  for (const { spelling, noun, saved } of moves) {
    const level = vocabulary.level(language, saved);
    const changed = vocabulary.changedAt(language, saved);
    forms.readAs(language, spelling, noun);
    entries.push({ word: noun, level, ...(changed !== undefined && { changed }) });
  }
  // The verb keeps its level only where another word the reader looked up is a form of it ("pidió").
  const stillMet = new Set(met.filter(([spelling]) => !moves.some((m) => m.spelling === spelling)).map(([spelling]) => earlierLevelWord(language, spelling)));
  for (const saved of new Set(moves.map((m) => m.saved))) if (!stillMet.has(saved)) entries.push({ word: saved, level: 0 });
  const previous = await vocabulary.set(language, entries, { exact: true, dated: true });
  const [first] = moves;
  const message =
    moves.length === 1 && first
      ? `“${first.spelling}” is now saved as the noun ${first.noun}, not as ${first.saved}, because an article comes before it.`
      : `${savedAsList(moves.map((m) => [m.spelling, m.noun]), 'the noun ')}, because an article comes before each of them.`;
  const undo = undoSet(vocabulary, language, previous);
  const putBack = async () => {
    for (const { spelling, saved } of moves) forms.readAs(language, spelling, saved);
    await undo();
  };
  showUndo(message, putBack, { place: 'what-changed', key: `${language}-nouns` });
  return moves.length;
}

/** localStorage: the languages whose levels left on another dictionary form have been moved, as NOUN_READINGS_KEY. */
export const LEFT_ON_ANOTHER_KEY = 'hilight-left-on-another-form';

function movedBefore(): Record<string, string> {
  try {
    const parsed: unknown = JSON.parse(readStored(LEFT_ON_ANOTHER_KEY) ?? '{}');
    return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

/**
 * Once per language: a level left on another dictionary form of a word the reader looked up, now that the table of
 * forms takes the word for its usual one. "botas" was saved as the adjective boto, "blunt", before the table put the
 * noun bota first (Ane, 10 Dec 2026), and a word the reader gave a level wins among a spelling's forms, so botas kept
 * following boto. The level moves to the word the table takes the spelling for, where no other word the reader looked up is a form of the old one.
 */
export async function moveLevelsLeftOnAnotherForm(language: string): Promise<number> {
  if (!formTable(language) || movedBefore()[language]) return 0;
  await vocabulary.load(language);
  const met = Object.keys(allEncounters(language));
  const moves: { spelling: string; from: string; to: string }[] = [];
  for (const spelling of met) {
    if (forms.readingOf(language, spelling) !== undefined) continue;
    // Until 22 Dec 2026 a candidate the reader gave a level won over the table's first.
    const from = earlierLevelWord(language, spelling);
    const to = tableForm(language, spelling);
    if (!to || to === from || to === spelling || from === spelling || vocabulary.level(language, from) === 0) continue;
    if (vocabulary.levelWord(language, to) !== to || vocabulary.level(language, to) !== 0) continue;
    // Another word the reader looked up that is a form of the old one keeps it there.
    if (met.some((other) => other !== spelling && earlierLevelWord(language, other) === from)) continue;
    if (moves.some((m) => m.from === from || m.to === to)) continue;
    moves.push({ spelling, from, to });
  }
  writeStored(LEFT_ON_ANOTHER_KEY, JSON.stringify({ ...movedBefore(), [language]: new Date().toISOString() }));
  if (moves.length === 0) return 0;
  const entries: DatedWordLevel[] = moves.flatMap(({ from, to }) => {
    const changed = vocabulary.changedAt(language, from);
    return [{ word: to, level: vocabulary.level(language, from), ...(changed !== undefined && { changed }) }, { word: from, level: 0 }];
  });
  const previous = await vocabulary.set(language, entries, { exact: true, dated: true });
  const [first] = moves;
  const message =
    moves.length === 1 && first
      ? `“${first.spelling}” is now saved as ${first.to}, not as ${first.from}, because that is its usual dictionary form.`
      : `${savedAsList(moves.map((m) => [m.spelling, m.to]))}, because those are their usual dictionary forms.`;
  showUndo(message, undoSet(vocabulary, language, previous), { place: 'what-changed', key: `${language}-left-on-another` });
  return moves.length;
}

/** The most moved words a message names one by one. */
const NAMED_MOVES = 3;

/**
 * Which word each printed word is now saved as, in one sentence (Ane, 11 Dec, found "saved as the word they usually
 * are" weird): "“pobladas” is now saved as poblado and “quejó” as quejar", with the rest counted after three.
 */
export function savedAsList(moves: readonly (readonly [string, string])[], kind = '', noun: readonly [string, string] = ['word', 'words']): string {
  const named = moves.slice(0, NAMED_MOVES).map(([spelling, to], i) => (i === 0 ? `“${spelling}” is now saved as ${kind}${to}` : `“${spelling}” as ${to}`));
  const more = moves.length - named.length;
  if (more > 0) return `${named.join(', ')}, and ${more} more ${more === 1 ? `${noun[0]} was` : `${noun[1]} were`} changed the same way`;
  return named.length === 1 ? named[0]! : `${named.slice(0, -1).join(', ')} and ${named.at(-1)}`;
}
