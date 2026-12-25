/** Finding what the word panel shows: the word's definitions, and the one meant in its sentence. */
import { senseOutsideItsPhrase } from '../../phrase-senses';
import { opensSentence } from '../../../dictionary/casing';
import { isBookName } from '../../../text/book-names';
import { tableForm } from '../../../forms/registry';
import { peekLookup, printedForLookup } from '../../../dictionary/cached-lookup';
import type { LookupResult } from '../../../types';
import { vocabulary } from '../../../vocab/vocabulary';
import { language, type DefinitionPopup as DefinitionPopupState } from '../../state';
import { entryOf, hereIndex, partSenses, shownLemma, wordSenses, type Sense } from './senses';
import { pickedSense } from '../../sense-picks';
import { fittingSense, grammarWordSense } from '../../../dictionary/sense-fit';
import { isPersonSense, senseByVerb } from '../../pronoun-person';
import { lemmaByFrame } from '../../frame-lemma';
import type { ExpressionAt } from '../../../phrases/expressions';
import { listedGrammarWords } from '../../../phrases/grammar-words';
import { knownSentenceTranslations, type WordInSentence } from '../../sentence-help';
import { classAfterPronoun, entryWithPronominal, knownPronominal } from '../../pronominal-senses';
import type { LowFacts } from './LowLine';
import { primaryLanguage } from '../../../text/word-key';

/** The cached entry of the popup's word, if this session has it in memory (see peekLookup). */
export function peekedResult(popup: DefinitionPopupState): LookupResult | null {
  const entry = peekLookup(language.value, popup.lookup ?? popup.word, printedForLookup(popup));
  return entry ? { ok: true, entry } : null;
}

/**
 * The word's meanings and the one Here shows (F1): the reader's own pick; else the one that fits the word in its
 * sentence, by the class the analyser gave it and the sentence's translation once this device has made it
 * (sense-fit.ts); else the dictionary's first.
 */
export function panelSenses(popup: DefinitionPopupState, result: LookupResult | null, around: WordInSentence | null, expression: ExpressionAt | null = null): { senses: Sense[]; here: number; chosen: boolean } {
  const lang = language.value;
  const found = entryOf(result);
  const translations = knownSentenceTranslations(around, lang);
  // A pronoun of the verb's own person before it offers the pronominal verb's senses first ("me acuerdo": to remember).
  const entry = found && entryWithPronominal(found, knownPronominal(around, lang, found), translations);
  const own = [...wordSenses(entry, popup.gloss, popup.senses, vocabulary.levelWord(lang, popup.word)), ...(entry ? [] : partSenses(popup.partEntries ?? []))];
  // A word read inside a fixed expression means the expression's meaning there, first ("a través de": through).
  const phrase: Sense[] = expression && !own.some((sense) => sense.text === expression.definition) ? [{ text: expression.definition, partOfSpeech: '', of: expression.text, expression: true }] : [];
  // An idiom that may be meant word by word comes after the word's own meanings and is not chosen for it
  // (expression-meaning.ts: "bajó la cabeza" may be lowered her head).
  const senses = expression?.uncertain ? [...own, ...phrase] : [...phrase, ...own];
  const picked = pickedSense(lang, popup.word);
  // Inside an expression the expression's meaning comes first, whatever sense was picked for the word alone (Ane, 11
  // Dec: "om" picked as "about" stayed "about" in "det du ba meg om").
  if (phrase.length > 0 && !expression?.uncertain) return { senses, here: 0, chosen: true };
  // A compound with no entry of its own is shown by its parts side by side: the sentence fitting one part's meaning
  // made that part's look like the word's (Norwegian utslag "outcome" showed "slag: a hit", round 15 check, 14 Dec 2026).
  if (picked === null && !entry && (popup.partEntries?.length ?? 0) > 1) return { senses, here: 0, chosen: false };
  const fitted = picked === null && senses.length > 1 ? fittingSense(senses, translations, classAfterPronoun(around, lang, found)) : -1;
  // The verb beside "sie" says whether it is she, they or the polite you, more surely than the translation's
  // reading of a word it may leave unmarked (pronoun-person.ts); an object's sense the translation chose stays.
  const byVerb = picked === null && (fitted < 0 || isPersonSense(senses[fitted])) ? senseByVerb(senses, around, lang) : -1;
  if (byVerb >= 0) return { senses, here: byVerb, chosen: true };
  if (fitted >= 0) return { senses, here: fitted, chosen: true };
  // Which of the spelling's dictionary words it is, by what follows it ("de la en plan": legge, not la).
  const framed = picked === null && around ? lemmaByFrame(lang, around.word, around.after) : null;
  const ofFramed = framed === null ? -1 : senses.findIndex((sense) => (sense.of ?? entry?.word)?.toLowerCase() === framed && !sense.expression);
  if (ofFramed >= 0) return { senses, here: ofFramed, chosen: true };
  // HiLight's own short definition, first in the list, already is the grammar word's (round 8).
  const grammar = picked === null && !senses[0]?.ownSense && listedGrammarWords(lang)(popup.word) ? grammarWordSense(senses, knownLevelWord(lang, popup.word)) : -1;
  if (grammar >= 0) return { senses, here: grammar, chosen: true };
  // A sense the dictionary gives only inside a phrase that does not stand here is not the first guess: Danish bakket
  // in "bakket ud" (backed out) is no "bakke op" (to back up), round 13 (phrase-senses.ts).
  const outside = (sense: Sense) => !!around && senseOutsideItsPhrase(sense.text, around.sentence, around.word);
  const free = picked === null && senses[0] && outside(senses[0]) ? senses.findIndex((sense) => !outside(sense)) : -1;
  if (free > 0) return { senses, here: free, chosen: false };
  // Only the reader's own pick says which sense is meant; the dictionary's first is a guess.
  return { senses, here: hereIndex(senses, picked), chosen: picked !== null };
}

/** The word's own sense here, as the line shows it outside an expression: what the expression's card leaves the line. */
export function ownSenseHere(popup: DefinitionPopupState, result: LookupResult | null, around: WordInSentence | null): Sense | null {
  const { senses, here } = panelSenses(popup, result, around, null);
  return senses[here] ?? null;
}

/**
 * The word whose level the word shows, where the language's table of forms knows the word; undefined where it does not
 * (Hindi has no table, so दे's level word is दे itself, which says nothing about whether it is देना's form).
 */
function knownLevelWord(lang: string, word: string): string | undefined {
  return tableForm(lang, word) === null ? undefined : vocabulary.levelWord(lang, word);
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
  if (!context || primaryLanguage(lang) === 'de') return false;
  const first = printed.charAt(0);
  return first !== first.toLowerCase() && first === first.toUpperCase() && !opensSentence(context.before);
}
