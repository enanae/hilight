/**
 * Which definition of a word is shown. Every screen asks here: the word panel, Vocabulary (its list and the word's
 * page), Practice and Sort. Until 25 Dec 2026 each had rules of its own, and a word could be "counter for
 * large animals" while reading, "head" in Vocabulary and in Practice.
 *
 * The first of these that says anything decides:
 * 1. the definition the reader picked (sense-picks.ts);
 * 2. the one the panel showed for this very sentence (encounters.ts);
 * 3. the one that fits the sentence at hand;
 * 4. the one the panel showed last in another sentence that said which is meant;
 * 5. the one it showed last as a guess, which is what the reader saw;
 * 6. the usual one: of the word type that text uses most, else the dictionary's first.
 */
import { typeRank, type WordTypes } from '../dictionary/word-types';
import { fittingSense, grammarWordSense, type SentenceTranslations } from '../dictionary/sense-fit';
import { sameDefinition } from '../dictionary/wiktionary';
import { isLetterName } from '../dictionary/letter-names';
import { tableForm } from '../forms/registry';
import { listedGrammarWords } from '../phrases/grammar-words';
import { spellingKeyOf } from '../text/word-key';
import type { Definition, DictionaryEntry } from '../types';
import { levelForms } from '../vocab/level-forms';
import { vocabulary } from '../vocab/vocabulary';
import { closestText } from './closest-text';
import { chosenIn, defineGroups, type ChosenSense, type DefineGroup } from './components/vocab/define-groups';
import type { Sense } from './components/word-panel/senses';
import { isSameSentence, lastEncounter, type Encounter } from './encounters';
import { lemmaByFrame } from './frame-lemma';
import { senseOutsideItsPhrase } from './phrase-senses';
import { classAfterPronoun } from './pronominal-senses';
import { isPersonSense, senseByVerb } from './pronoun-person';
import { pickedSense } from './sense-picks';
import type { WordInSentence } from './sentence-help';

/** The word whose definition is shown, and the sentence it stands in there, if any. */
export interface WordShown {
  language: string;
  /** As it is saved, or as the dictionary writes it (Haus for haus). */
  word: string;
  around?: WordInSentence | null;
  /** The sentence's translation, as far as this device has made it. */
  translations?: SentenceTranslations | null;
}

/** A definition chosen from a list, by its place there, and whether something about the word or its sentence chose it. */
export interface Choice {
  at: number;
  /** False where it is only the usual definition: a guess. */
  settled: boolean;
}

/** The definition the panel shows, of `senses` in its order; `entry` is the word's as printed. It does not ask what it showed before. */
export function definitionWhileReading(senses: readonly Sense[], shown: WordShown, entry: DictionaryEntry | null): Choice {
  const picked = placeOf(senses, pickedSense(shown.language, shown.word));
  if (picked >= 0) return { at: picked, settled: true };
  const fitting = fittingSentence(senses, shown, entry);
  if (fitting >= 0) return { at: fitting, settled: true };
  return usualDefinition(senses, shown);
}

/** The definition of a word shown apart from the page it was read on, of the entry's definitions as its page groups them. */
export function definitionOf(entry: DictionaryEntry, shown: WordShown, types: WordTypes | null): ChosenSense | null {
  return definitionAmong(groupsOf(entry, shown, types), entry, shown);
}

/** The entry's definitions as the word's page groups them, those of the word type text uses most first. */
export function groupsOf(entry: DictionaryEntry | null, { language, word }: WordShown, types: WordTypes | null): DefineGroup[] {
  return defineGroups(entry, entry?.word ?? word, vocabulary.levelWord(language, spellingKeyOf(word, language)), (owner, kind) => typeRank(types, language, entry?.word ?? word, owner, kind));
}

/** As definitionOf, of groups already made. */
export function definitionAmong(groups: readonly DefineGroup[], entry: DictionaryEntry | null, shown: WordShown): ChosenSense | null {
  const all = groups.flatMap((group) => group.senses);
  if (all.length === 0) return null;
  const seen = seenDefinitions(shown);
  const places = [
    () => placeOf(all, pickedSense(shown.language, shown.word)),
    () => closestPlace(all, seen.here),
    () => fittingSentence(all, shown, entry),
    () => closestPlace(all, seen.before),
    () => closestPlace(all, seen.guessed),
    () => usualDefinition(all, shown).at,
  ];
  for (const place of places) {
    const at = place();
    if (at >= 0) return chosenIn(groups, all[at]!);
  }
  return null;
}

/**
 * The entry with the definition shown moved to the front, for the screens that list its definitions (Practice, Sort).
 * One of a fixed expression, already first, stays there: a definition picked for the word alone says nothing about it
 * inside an expression ("om" picked as "about" is still "be om: to ask for" in "det du ba meg om"; Ane, 11 Dec).
 */
export function entryShowing(entry: DictionaryEntry, shown: WordShown, types: WordTypes | null): DictionaryEntry {
  if (entry.definitions[0]?.expression !== undefined) return entry;
  const text = definitionOf(entry, shown, types)?.sense.text;
  const senses = [...entry.definitions, ...(entry.lemmaDefinitions ?? [])].filter((d) => !d.formOf);
  const first = senses.find((d) => d.text === text);
  return first && first !== senses[0] ? withSenseFirst(entry, first) : entry;
}

/** The entry with `first`, one of its own senses or of its dictionary form's, moved to the front of the senses it is shown with. */
function withSenseFirst(entry: DictionaryEntry, first: Definition): DictionaryEntry {
  const firstOf = (list: Definition[]) => [first, ...list.filter((d) => d !== first)];
  if (entry.definitions.includes(first)) return { ...entry, definitions: firstOf(entry.definitions) };
  if (!entry.definitions.some((d) => !d.formOf)) return { ...entry, lemmaDefinitions: firstOf(entry.lemmaDefinitions ?? []) };
  return { ...entry, definitions: [first, ...entry.definitions], lemmaDefinitions: (entry.lemmaDefinitions ?? []).filter((d) => d !== first) };
}

/**
 * Whether the reader or an earlier look-up has already said which of the entry's definitions this is, so that no
 * translation need be waited for. One the entry does not have says nothing: German einer was read as "one, someone",
 * its own entry's, and is practised by ein's.
 */
export function isDefinitionKnown(entry: DictionaryEntry, shown: WordShown): boolean {
  const all = groupsOf(entry, shown, null).flatMap((group) => group.senses);
  return placeOf(all, pickedSense(shown.language, shown.word)) >= 0 || closestPlace(all, seenDefinitions(shown).here) >= 0;
}

/** Where a definition kept as text is in the list, also where its text has been made more readable since; -1 when it is not. */
function placeOf(senses: readonly Sense[], text: string | null): number {
  if (text === null) return -1;
  const exact = senses.findIndex((sense) => sense.text === text);
  return exact >= 0 ? exact : senses.findIndex((sense) => sameDefinition(sense.text, text));
}

/**
 * Where the first of the kept texts is that the list has, or has in other words: the panel may have shown the
 * analyser's own definition, or the dictionary's may have been fetched again since.
 */
function closestPlace(senses: readonly Sense[], texts: readonly string[]): number {
  for (const text of texts) {
    const at = placeOf(senses, text);
    if (at >= 0) return at;
    // The analyser's definition may name several, the usual one first: 河 is "river; the Yellow River".
    for (const part of text.split(';')) {
      const closest = closestText(senses.map((sense) => sense.text), part);
      if (closest !== null) return senses.findIndex((sense) => sense.text === closest);
    }
  }
  return -1;
}

/** Definitions the panel showed for the word or a form of it, the newest first. */
interface Seen {
  /** For this very sentence, which said that it is meant. */
  here: string[];
  /** For any sentence that did. */
  before: string[];
  /** As a guess, where the sentence did not. */
  guessed: string[];
}

function seenDefinitions({ language, word, around }: WordShown): Seen {
  const saved = spellingKeyOf(word, language);
  const met = [saved, ...levelForms.formsOf(language, saved)]
    .map((form) => lastEncounter(language, form))
    .filter((encounter): encounter is Encounter => encounter !== null)
    .sort((a, b) => b.at - a.at);
  const settled = met.filter((encounter) => encounter.definition !== undefined && !encounter.guessed);
  return {
    here: around ? settled.filter((encounter) => isSameSentence(encounter.sentence, around.sentence)).map((encounter) => encounter.definition!) : [],
    before: met.flatMap(({ definition, guessed, earlierDefinition }) => (guessed ? earlierDefinition : (definition ?? earlierDefinition)) ?? []),
    guessed: met.flatMap(({ definition, guessed }) => (guessed && definition) || []),
  };
}

/** The definition that fits the word in its sentence; -1 where nothing in the sentence tells, or there is no sentence. */
function fittingSentence(senses: readonly Sense[], { language, around, translations }: WordShown, entry: DictionaryEntry | null): number {
  if (!around) return -1;
  const fitted = senses.length > 1 ? fittingSense(senses, translations ?? null, classAfterPronoun(around, language, entry)) : -1;
  // The verb beside "sie" says whether it is she, they or the polite you, more surely than the translation's
  // reading of a word it may leave unmarked (pronoun-person.ts); an object's sense the translation chose stays.
  const byVerb = fitted < 0 || isPersonSense(senses[fitted]) ? senseByVerb(senses, around, language) : -1;
  if (byVerb >= 0) return byVerb;
  if (fitted >= 0) return fitted;
  // Which of the spelling's dictionary words it is, by what follows it ("de la en plan": legge, not la).
  const framed = lemmaByFrame(language, around.word, around.after);
  return framed === null ? -1 : senses.findIndex((sense) => (sense.of ?? entry?.word)?.toLowerCase() === framed && !sense.expression);
}

/** The usual definition, where neither the reader nor the sentence says which is meant. */
function usualDefinition(senses: readonly Sense[], { language, word, around }: WordShown): Choice {
  // HiLight's own short definition, first in the list, already is the grammar word's (round 8).
  const grammar = !senses[0]?.ownSense && listedGrammarWords(language)(word) ? grammarWordSense(senses, knownLevelWord(language, word)) : -1;
  if (grammar >= 0) return { at: grammar, settled: true };
  // A sense the dictionary gives only inside a phrase that does not stand here is not the first guess: Danish bakket
  // in "bakket ud" (backed out) is no "bakke op" (to back up), round 13 (phrase-senses.ts).
  const outside = (sense: Sense) => !!around && senseOutsideItsPhrase(sense.text, around.sentence, around.word);
  const free = senses[0] && outside(senses[0]) ? senses.findIndex((sense) => !outside(sense)) : -1;
  return { at: free > 0 ? free : firstUsuallyMeant(senses), settled: false };
}

/**
 * Word types passed over while the word has another: "de" is first the name of the letter D on Wiktionary, and "a"
 * the letter A, which is never what a reader met (round finding).
 */
const RARELY_MEANT = new Set(['letter', 'symbol', 'abbreviation', 'initialism', 'acronym']);

/** The first definition of a kind a reader meets, else the first; -1 for none. */
export function firstUsuallyMeant(senses: readonly Pick<Sense, 'text' | 'partOfSpeech'>[]): number {
  const usual = senses.findIndex((sense) => !isRarelyMeant(sense));
  return usual >= 0 || senses.length === 0 ? usual : 0;
}

export function isRarelyMeant({ text, partOfSpeech }: Pick<Sense, 'text' | 'partOfSpeech'>): boolean {
  return RARELY_MEANT.has(partOfSpeech.toLowerCase()) || isLetterName(text);
}

/**
 * The word whose level the word shows, where the language's table of forms knows the word; undefined where it does not
 * (Hindi has no table, so दे's level word is दे itself, which says nothing about whether it is देना's form).
 */
function knownLevelWord(language: string, word: string): string | undefined {
  return tableForm(language, word) === null ? undefined : vocabulary.levelWord(language, word);
}
