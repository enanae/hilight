/**
 * Once per language, when its table of word forms is in use: a word saved as a verb where the reader met it after an
 * article, as a noun, is moved to the noun. Before 10 Dec 2026, "los pedidos" (orders) was saved as the verb pedir:
 * the spelling pedido alone is usually pedir's participle, so a level could not be kept on the noun (Ane). The
 * sentence the word was last looked up in (encounters.ts) tells where it stood; the word's stored dictionary entry
 * tells which noun it is a form of. The spelling is then read as that noun (forms.readAs), and the level goes with it.
 */
import { formTable } from '../forms/registry';
import { cachedEntry, sourceOf } from '../dictionary/definition-memory';
import { forms } from '../phrases/forms';
import { readStored, writeStored } from '../storage';
import { AFTER_ARTICLE, afterArticleOrPronoun, classFromWordBefore } from '../text/degree-words';
import { findByKey } from '../text/word-key';
import type { DictionaryEntry } from '../types';
import { undoSet, vocabulary, type DatedWordLevel } from '../vocab/vocabulary';
import { allEncounters, type Encounter } from './encounters';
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
  if (classFromWordBefore(before, language) === AFTER_ARTICLE) return true;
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
  const saved = vocabulary.levelWord(language, spelling);
  if (saved === spelling || vocabulary.level(language, spelling) === 0) return null;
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
  const stillMet = new Set(met.filter(([spelling]) => !moves.some((m) => m.spelling === spelling)).map(([spelling]) => vocabulary.levelWord(language, spelling)));
  for (const saved of new Set(moves.map((m) => m.saved))) if (!stillMet.has(saved)) entries.push({ word: saved, level: 0 });
  const previous = await vocabulary.set(language, entries, { exact: true, dated: true });
  const [first] = moves;
  const message =
    moves.length === 1 && first
      ? `“${first.spelling}” is now saved as the noun ${first.noun}, not as ${first.saved}: an article comes before it.`
      : `${moves.length} words are now saved as nouns (${moves.slice(0, 3).map((m) => `“${m.spelling}”`).join(', ')}): an article comes before them.`;
  const undo = undoSet(vocabulary, language, previous);
  const putBack = async () => {
    for (const { spelling, saved } of moves) forms.readAs(language, spelling, saved);
    await undo();
  };
  showUndo(message, putBack, { place: 'what-changed', key: `${language}-nouns` });
  return moves.length;
}
