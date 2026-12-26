/**
 * Which definition of a word is shown. Every screen asks here: the word panel, Vocabulary (its list and the word's
 * page), Practice and Sort. Until 25 Dec 2026 each had rules of its own, and a word could be "counter for
 * large animals" while reading, "head" in Vocabulary and in Practice.
 *
 * The first of these that says anything decides:
 * 1. the definition the reader picked for the word (picked-definition.ts);
 * 2. the one the panel showed for this very sentence (encounters.ts);
 * 3. the one that fits the sentence at hand;
 * 4. the one the panel showed last in another sentence that said which is meant;
 * 5. the one it showed last as a guess, which is what the reader saw;
 * 6. the usual one: of the word type that text uses most, else the dictionary's first.
 *
 * One the reader picked on another form of the word then stands in for the definition that 2 to 6 give, where both are
 * of the same dictionary word: it says which definition of portare is meant, not whether Italian porta is portare or "door".
 *
 * What the reader picked or saw for a word can be missing from its entry: Japanese 頭 in 1頭 is "(counts large animals)"
 * by HiLight's own list. It is then added to the entry's (groupsOf), so that no pick is lost and no screen shows another
 * definition than the one seen while reading. One seen for another form of the word is not added: Danish dør was read
 * as "door", which is no definition of dø, "to die", in Vocabulary.
 */
import { typeRank, type WordTypes } from '../dictionary/word-types';
import { fittingSense, grammarWordSense, type SentenceTranslations } from '../dictionary/sense-fit';
import { sameDefinition } from '../dictionary/wiktionary';
import { isLetterName } from '../dictionary/letter-names';
import { tableForm } from '../forms/registry';
import { listedGrammarWords } from '../phrases/grammar-words';
import { spellingKeyOf } from '../text/word-key';
import { readingOf } from '../text/word-reading';
import type { Definition, DictionaryEntry } from '../types';
import { vocabulary } from '../vocab/vocabulary';
import { closestText } from './closest-text';
import { chosenIn, defineGroups, type ChosenSense, type DefineGroup } from './components/vocab/define-groups';
import type { Sense } from './components/word-panel/senses';
import { isSameSentence, lastEncounter, type Encounter } from './encounters';
import { lemmaByFrame } from './frame-lemma';
import { senseOutsideItsPhrase } from './phrase-senses';
import { classAfterPronoun } from './pronominal-senses';
import { isPersonSense, senseByVerb } from './pronoun-person';
import { ownerOf } from './definition-owner';
import { definitionsPicked, ownPicks } from './picked-definition';
import type { WordInSentence } from './sentence-help';
import { ownSpellings, spellingsOf } from './word-spellings';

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
  const picked = firstPlace(senses, ownPicks(shown.language, shown.word));
  if (picked >= 0) return { at: picked, settled: true };
  const fitting = fittingSentence(senses, shown, entry);
  const choice = fitting >= 0 ? { at: fitting, settled: true } : usualDefinition(senses, shown);
  const onAForm = pickedOnAForm(senses, shown, entry, choice.at);
  return onAForm >= 0 ? { at: onAForm, settled: true } : choice;
}

/** The definition of a word shown apart from the page it was read on, of the entry's definitions as its page groups them. */
export function definitionOf(entry: DictionaryEntry, shown: WordShown, types: WordTypes | null): ChosenSense | null {
  return definitionAmong(groupsOf(entry, shown, types), entry, shown);
}

/**
 * The entry's definitions as the word's page groups them, those of the word type text uses most first; before them what
 * the reader picked or saw for the word that the entry does not have.
 */
export function groupsOf(entry: DictionaryEntry | null, shown: WordShown, types: WordTypes | null): DefineGroup[] {
  const groups = entryGroups(entry, shown, types);
  if (!entry) return groups;
  const added = missingFrom(groups.flatMap((group) => group.senses), shown);
  return added.length === 0 ? groups : [{ word: entry.word, own: true, kind: '', senses: added }, ...groups];
}

function entryGroups(entry: DictionaryEntry | null, { language, word }: WordShown, types: WordTypes | null): DefineGroup[] {
  return defineGroups(entry, entry?.word ?? word, vocabulary.levelWord(language, spellingKeyOf(word, language)), (owner, kind) => typeRank(types, language, entry?.word ?? word, owner, kind));
}

/** The definitions the reader picked or saw for the word itself that `senses` have neither as such nor in other words. */
function missingFrom(senses: readonly Sense[], shown: WordShown): Sense[] {
  const own = ownSpellings(shown.language, shown.word);
  const picked = picksMissingFrom(senses, shown);
  const { before, guessed } = seenIn(lookUpsOf(shown.language, own), shown.around);
  const seen = [...before, ...guessed].slice(0, 1).filter((text) => closestPlace(senses, [text]) < 0);
  return [...picked, ...seen.filter((text) => !picked.some((pick) => pick.text === text)).map(asSense)];
}

const asSense = (text: string): Sense => ({ text, partOfSpeech: '' });

/** The definitions the reader picked for the word itself that `senses` no longer have: a pick stays though the dictionary changes. */
export const picksMissingFrom = (senses: readonly Sense[], { language, word }: WordShown): Sense[] =>
  ownPicks(language, word)
    .filter((text) => placeOf(senses, text) < 0)
    .map(asSense);

/** As definitionOf, of groups already made. */
export function definitionAmong(groups: readonly DefineGroup[], entry: DictionaryEntry | null, shown: WordShown): ChosenSense | null {
  const all = groups.flatMap((group) => group.senses);
  if (all.length === 0) return null;
  const picked = firstPlace(all, ownPicks(shown.language, shown.word));
  if (picked >= 0) return chosenIn(groups, all[picked]!);
  const seen = seenDefinitions(shown);
  const places = [
    () => closestPlace(all, seen.here),
    () => fittingSentence(all, shown, entry),
    () => closestPlace(all, seen.before),
    () => closestPlace(all, seen.guessed),
    () => usualDefinition(all, shown).at,
  ];
  for (const place of places) {
    const at = place();
    if (at < 0) continue;
    const onAForm = pickedOnAForm(all, shown, entry, at);
    return chosenIn(groups, all[onAForm >= 0 ? onAForm : at]!);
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
  if (text === undefined) return entry;
  const first = senses.find((d) => d.text === text) ?? { partOfSpeech: '', text };
  return first !== senses[0] ? withSenseFirst(entry, first) : entry;
}

/** The entry with `first`, one of its own senses or of its dictionary form's, moved to the front of the senses it is shown with. */
function withSenseFirst(entry: DictionaryEntry, first: Definition): DictionaryEntry {
  const firstOf = (list: Definition[]) => [first, ...list.filter((d) => d !== first)];
  if (entry.definitions.includes(first) || !entry.lemmaDefinitions?.includes(first)) return { ...entry, definitions: firstOf(entry.definitions) };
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
  if (firstPlace(all, ownPicks(shown.language, shown.word)) >= 0 || closestPlace(all, seenDefinitions(shown).here) >= 0) return true;
  return all.length > 0 && all.every((_, at) => pickedOnAForm(all, shown, entry, at) >= 0);
}

/** Where the first of the texts that the list has is; -1 when it has none of them. */
function firstPlace(senses: readonly Sense[], texts: readonly string[]): number {
  for (const text of texts) {
    const at = placeOf(senses, text);
    if (at >= 0) return at;
  }
  return -1;
}

/** Where the definition picked on a form of the word is, among those of the dictionary word that the one at `at` belongs to; -1 for none. */
function pickedOnAForm(senses: readonly Sense[], { language, word }: WordShown, entry: DictionaryEntry | null, at: number): number {
  const owner = (place: number) => entry && ownerOf(entry, senses[place]!.text);
  const picked = definitionsPicked(language, word).map((text) => placeOf(senses, text));
  return picked.find((place) => place >= 0 && at >= 0 && owner(place) === owner(at)) ?? -1;
}

/** Where a definition kept as text is in the list, also where its text has been made more readable since; -1 when it is not. */
function placeOf(senses: readonly Sense[], text: string): number {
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

/**
 * How the word is read with the definition shown: as the panel said beside it, where that is not the word's usual
 * reading (頭 is とう in 1頭, and あたま, "head", otherwise).
 */
export function readingShown(language: string, word: string, definition: string | undefined): string | undefined {
  const saysTheSame = (other: string) => closestPlace([{ text: definition!, partOfSpeech: '' }], [other]) === 0;
  const met = definition === undefined ? undefined : lookUpsOf(language, spellingsOf(language, word)).find((one) => one.reading !== undefined && one.definition !== undefined && saysTheSame(one.definition));
  return met?.reading ?? readingOf(word, language);
}

/** The last look-up of each of the spellings, the newest first. */
function lookUpsOf(language: string, spellings: readonly string[]): Encounter[] {
  return spellings
    .map((form) => lastEncounter(language, form))
    .filter((encounter): encounter is Encounter => encounter !== null)
    .sort((a, b) => b.at - a.at);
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

const seenDefinitions = ({ language, word, around }: WordShown): Seen => seenIn(lookUpsOf(language, spellingsOf(language, word)), around);

function seenIn(met: readonly Encounter[], around: WordShown['around']): Seen {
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
