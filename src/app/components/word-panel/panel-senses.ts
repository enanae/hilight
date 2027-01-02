/** Finding what the word panel shows: the word's definitions, and the one meant in its sentence. */
import { opensSentence } from '../../../dictionary/casing';
import { isBookName } from '../../../text/book-names';
import { capitalsShowNames } from '../../../text/name-guess';
import { peekLookup, printedForLookup } from '../../../dictionary/cached-lookup';
import type { DictionaryEntry, LookupResult } from '../../../types';
import { vocabulary } from '../../../vocab/vocabulary';
import { language, type DefinitionPopup as DefinitionPopupState } from '../../state';
import { entryOf, partSenses, shownLemma, wordSenses, type Sense } from './senses';
import { definitionsPicked, isPicked, pickDefinition } from '../../picked-definition';
import { forgetPick } from '../../sense-picks';
import { definitionWhileReading } from '../../shown-definition';
import type { ExpressionAt } from '../../../phrases/expressions';
import { knownSentenceTranslations, type WordInSentence } from '../../sentence-help';
import { entryWithPronominal, knownPronominal } from '../../pronominal-senses';
import type { LowFacts } from './LowLine';
import { readingOf } from '../../../text/word-reading';

/** The cached entry of the popup's word, if this session has it in memory (see peekLookup). */
export function peekedResult(popup: DefinitionPopupState): LookupResult | null {
  const entry = peekLookup(language.value, popup.lookup ?? popup.word, printedForLookup(popup));
  return entry ? { ok: true, entry } : null;
}

/**
 * The word's meanings and the one Here shows (F1), as shown-definition.ts chooses it; `chosen` is false where that is
 * only a guess.
 */
export function panelSenses(popup: DefinitionPopupState, result: LookupResult | null, around: WordInSentence | null, expression: ExpressionAt | null = null): { senses: Sense[]; here: number; chosen: boolean } {
  const lang = language.value;
  const found = entryOf(result);
  const translations = knownSentenceTranslations(around, lang);
  // A pronoun of the verb's own person before it offers the pronominal verb's senses first ("me acuerdo": to remember).
  const entry = found && entryWithPronominal(found, knownPronominal(around, lang, found), translations);
  const own = [...wordSenses(entry, popup.gloss, popup.senses, vocabulary.levelWord(lang, popup.word)), ...(entry ? [] : partSenses(popup.partEntries ?? [], popup.parts ? (part) => vocabulary.levelWord(lang, part) : null))];
  // A word read inside a fixed expression means the expression's meaning there, first ("a través de": through).
  const phrase: Sense[] = expression && !own.some((sense) => sense.text === expression.definition) ? [{ text: expression.definition, partOfSpeech: '', of: expression.text, expression: true }] : [];
  // An idiom that may be meant word by word comes after the word's own meanings and is not chosen for it
  // (expression-meaning.ts: "bajó la cabeza" may be lowered her head).
  const senses = expression?.uncertain ? [...own, ...phrase] : [...phrase, ...own];
  // Inside an expression the expression's meaning comes first, whatever sense was picked for the word alone (Ane, 11
  // Dec: "om" picked as "about" stayed "about" in "det du ba meg om").
  if (phrase.length > 0 && !expression?.uncertain) return { senses, here: 0, chosen: true };
  if (phrase[0] && isSensePicked(phrase[0], popup.word)) return { senses, here: senses.indexOf(phrase[0]), chosen: true };
  // A compound with no entry of its own is shown by its parts side by side: the sentence fitting one part's meaning
  // made that part's look like the word's (Norwegian utslag "outcome" showed "slag: a hit", round 15 check, 14 Dec 2026).
  if (!senses.some((sense) => isPicked(lang, popup.word, sense.text)) && !entry && (popup.partEntries?.length ?? 0) > 1) return { senses, here: 0, chosen: false };
  const { at, settled } = definitionWhileReading(senses, { language: lang, word: popup.word, around, translations }, found);
  return { senses, here: at, chosen: settled };
}

/** The word a definition in the panel's list is kept for: the expression, for an expression's, which says nothing about the word elsewhere. */
const keptFor = (sense: Sense, word: string): string => (sense.expression && sense.of) || word;

/**
 * Whether the reader picked this definition of the panel's list. An expression has one definition, so what was picked
 * for it stays picked in whatever words HiLight says it now ("bajar la cabeza", 29 Dec 2026).
 */
export const isSensePicked = (sense: Sense | undefined, word: string): boolean =>
  sense !== undefined && (sense.expression ? definitionsPicked(language.value, keptFor(sense, word)).length > 0 : isPicked(language.value, word, sense.text));

/** Keep the definition the reader picks in the panel's list. One of the word itself says that the expression there is not meant. */
export function pickSenseInPanel(sense: Sense, senses: readonly Sense[], word: string, entry: DictionaryEntry | null): void {
  const expression = senses.find((one) => one.expression)?.of;
  if (expression !== undefined && !sense.expression) forgetPick(language.value, expression);
  pickDefinition(language.value, keptFor(sense, word), sense.text, sense.expression ? null : entry);
}

/** The word's own sense here, as the line shows it outside an expression: what the expression's card leaves the line. */
export function ownSenseHere(popup: DefinitionPopupState, result: LookupResult | null, around: WordInSentence | null): { sense: Sense | null; chosen: boolean } {
  const { senses, here, chosen } = panelSenses(popup, result, around, null);
  return { sense: senses[here] ?? null, chosen };
}

/** The reading the panel gives the word here, where it is not the word's usual one (頭 as とう in 1頭). */
export function unusualReading(popup: DefinitionPopupState): string | undefined {
  if (popup.printed !== undefined || !popup.reading) return undefined;
  return popup.reading === readingOf(popup.word, language.value) ? undefined : popup.reading;
}

/**
 * What the low line says about the word before its definition (LP2): the reading of a Japanese or Chinese word, and
 * the dictionary form when it is not the word as printed (Spanish vivía: vivir), with that form's reading.
 */
export function lowFacts(popup: DefinitionPopupState, result: LookupResult | null, sense: Sense | null): LowFacts {
  // Inside an expression or grammar pattern, the line names what its meaning is of: 〜なければならない, not なる.
  if (sense?.expression && sense.of) return { reading: popup.reading || undefined, base: sense.of };
  const inflected = popup.printed !== undefined;
  const base = inflected ? popup.word : shownLemma(entryOf(result), popup.lookup ?? popup.word, sense);
  return { reading: popup.reading || undefined, base: base || undefined, baseReading: (inflected && popup.wordReading) || undefined };
}

/**
 * Whether the word in the panel reads as a name, so that the sentence's translation must not stand in for its
 * definition: one of the book's names (text/book-names.ts), or a word printed with a capital inside a sentence in a
 * language that keeps capitals for names (German gives every noun one).
 */
export function looksLikeName(lang: string, popup: DefinitionPopupState, printed: string): boolean {
  if (isBookName(lang, printed)) return true;
  const context = popup.context;
  if (!context || !capitalsShowNames(lang)) return false;
  const first = printed.charAt(0);
  return first !== first.toLowerCase() && first === first.toUpperCase() && !opensSentence(context.before);
}
