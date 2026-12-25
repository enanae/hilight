/**
 * The shape of a description of a language: one place for everything HiLight knows about it. On paper only: nothing in
 * the app reads this file yet (code moves after the launch of 26 January 2027). README.md beside it says why it looks
 * like this; spanish.ts and korean.ts try it out. Every field answers a question of docs/language-questions.md.
 */
import type { DictionaryEntry } from '../../src/types';
import type { WordPart } from '../../src/families/word-parts';
import type { KindGrids, KindLayouts } from '../../src/forms/layout-spec';
import type { ParadigmTable } from '../../src/forms/paradigms';
import type { Analyser, Token } from '../../src/text/tokenizer';
import type { VerbFacts } from '../../src/text/verbs';

/**
 * An answer, "no", or "not checked": nobody has looked yet. Every field must be filled in, so a language that is new
 * shows what is left to look up, and nobody reads a gap as a "no".
 */
export type Answer<T> = T | 'no' | 'not checked';
export type YesNo = Answer<'yes'>;

/** A file of words, by its path under src/. */
export type ListFile = `${string}.txt`;
/** Code or data fetched when it is first needed, so that a language costs nothing to a reader of another one. */
export type Later<T> = () => Promise<T>;

export type Gender = 'm' | 'f' | 'n' | 'common';

/** A number that came out of a test, with the day it was measured. */
export interface Measured<T> {
  value: T;
  measured: string;
}

/**
 * What HiLight needs for all 23 languages before a book is open: to list them, to guess which one a book is in, and to
 * compare a word with the saved words. Small, and always loaded.
 */
export interface LanguageBasics {
  code: string;
  offered: {
    name: string;
    starterBook: Answer<{ title: string; author: string; file: string }>;
    fewBooksOnGutenberg: YesNo;
    sample: { sentence: string; words: readonly string[]; forms: Answer<readonly string[]> };
    definitionScore: Answer<Measured<{ fit: number; misleading: number }>>;
    phraseScore: Answer<Measured<{ right: number; misleading: number; missed: number }>>;
  };
  writing: {
    /** From this follow: whether it is the Latin alphabet, and whether the alphabet alone tells the language. */
    alphabet: 'Latin' | 'Hangul' | 'Han' | 'Kana' | 'Arabic' | 'Cyrillic' | 'Devanagari' | 'Thai';
    spacesBetweenWords: YesNo;
    rightToLeft: YesNo;
    linesBreakAnywhere: YesNo;
    nounsHaveCapitals: YesNo;
    /** Marks left out of a saved word, and the language whose rules turn capitals into small letters. */
    savedSpelling: Answer<{ marksLeftOut?: RegExp; caseLocale?: string }>;
    /** The commonest words, by which a book is recognised; 'no' where the alphabet is enough. */
    commonWords: Answer<string>;
    wordsUnlikeNeighbour: Answer<{ neighbour: string; words: string }>;
    chapterWords: Answer<readonly string[]>;
    quotationMarks: Answer<readonly [opening: string, closing: string]>;
    bookFont: Answer<{ family: string; sample: string; load: Later<unknown> }>;
    readingAboveCharacters: YesNo;
    twoSetsOfCharacters: YesNo;
    markSideInVerticalText: Answer<'left' | 'right'>;
  };
}

/** A download that finds the words of a text and their dictionary forms. */
export interface LanguagePack {
  sizeMb: number;
  memoryMb: number;
  credit: string;
  benefit: string;
  load: Later<Analyser>;
}

/** A word as the book prints it, with its dictionary form and, from a language pack, the endings the pack found on it. */
export interface PrintedWord {
  printed: string;
  dictionaryForm: string;
  endings?: string;
}

/** What HiLight needs once a book in the language is open. Fetched with it. */
export interface LanguageDetails {
  words: {
    /** One pack, or several the reader chooses from, the first being the usual one. */
    languagePacks: Answer<readonly LanguagePack[]>;
    afterDividing: Answer<(tokens: Token[]) => Token[]>;
    divideSentences: Answer<(sentence: string) => string[]>;
    abbreviations: Answer<readonly string[]>;
    joinedByApostrophe: Answer<readonly string[]>;
    startWithApostrophe: Answer<readonly string[]>;
    hyphenJoins: YesNo;
    hyphenatedWords: Answer<ListFile>;
    smallWordsInNames: Answer<readonly string[]>;
    suggestNames: YesNo;
    smallerWords: Answer<(word: string) => string[]>;
  };
  dictionaryForm: {
    usualForm: Answer<ListFile>;
    otherSpellings: Answer<(word: string) => string[]>;
    olderSpellings: Answer<ListFile>;
    /** What a word can be once an ending is taken off, likeliest first, where no table knows it. */
    withoutEndings: Answer<(word: string) => string[]>;
    /** Forms the table leaves out because there are too many of them. */
    missingFromTable: Answer<(word: string, inTable: (word: string) => boolean) => string[]>;
    genitiveS: YesNo;
    participleEndings: Answer<ReadonlyMap<string, readonly string[]>>;
    nameEndings: Answer<ReadonlyMap<string, readonly string[]>>;
    /** Longest first, each with what it stands for. */
    joinedPronouns: Answer<readonly (readonly [pronoun: string, meaning: string])[]>;
    joinedWords: Answer<(word: string) => [first: string, second: string][]>;
    separateParticles: Answer<{ particles: readonly string[]; standsAtEndOfClause: boolean }>;
    lastVerb: Answer<(table: ParadigmTable) => ParadigmTable>;
  };
  definitions: {
    nameOnWiktionary: string;
    secondNameOnWiktionary: Answer<string>;
    askForPageAtOnce: Answer<Measured<'yes' | 'no'>>;
    searchFindsForm: Answer<Measured<'yes' | 'no'>>;
    capitalInsideSentence: YesNo;
    /** In the order they are read: a word in two files has the definition of the first. */
    ownDefinitions: Answer<readonly ListFile[]>;
    grammarWords: Answer<ListFile>;
    usualSenses: Answer<ListFile | Later<(word: string, wordClass: string) => string | undefined>>;
    usualWordClass: Answer<ListFile>;
    wordClassInSentence: Answer<'the language pack says' | ((before: string, word: string, after: string) => string | undefined)>;
    /** Steps of the look-up that only this language needs, at the two moments where they can be added. */
    lookUpSteps: Answer<{ spellingsToTry?: (word: string) => string[]; putInOrder?: (entry: DictionaryEntry) => DictionaryEntry }>;
    beforeTranslating: Answer<(text: string) => string>;
  };
  phrases: {
    setPhrases: Answer<readonly ListFile[]>;
    patterns: Answer<readonly ListFile[]>;
    grammarWords: Answer<ListFile>;
    manyShortWords: YesNo;
    verbs: Answer<VerbFacts>;
    notThisPhrase: Answer<(words: readonly string[], at: number) => boolean>;
    pronounForSeveral: Answer<ReadonlyMap<string, string>>;
  };
  wordPage: {
    /** The cards of each kind of word; `grids` are the cards whose rows depend on the word itself. */
    formTables: Answer<Later<{ cards: KindLayouts; grids: Answer<KindGrids> }>>;
    articles: Answer<Readonly<Partial<Record<Gender, { one: string; several: Answer<string> }>>>>;
    besideTheWord: Answer<readonly ('plural' | 'root' | 'other aspect' | 'hanja')[]>;
    pieces: Answer<(word: PrintedWord) => readonly WordPart[] | null>;
    /** Written with a hyphen where the rest of the word stands: "re-", "-mente". */
    prefixesAndEndings: Answer<Readonly<Record<string, string>>>;
    historyThroughCharacters: YesNo;
    measureWords: YesNo;
    saidTwice: Answer<(word: string) => string>;
    familyWordsForYou: Answer<readonly string[]>;
    wholeSentenceInPanel: YesNo;
  };
  practice: {
    chooseForm: YesNo;
    wordsNeverChange: YesNo;
    infinitiveAsNoun: YesNo;
    nounsHaveGender: YesNo;
  };
}

export type LanguageDescription = LanguageBasics & LanguageDetails;
