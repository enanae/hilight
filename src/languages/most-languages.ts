import type { LanguageAreas } from './shape';

/**
 * The answers that more than half of the languages share. A language's own file says only where it differs, and a
 * question that is not here has to be answered in every file. tests/language-descriptions.test.ts lists the languages
 * that rely on each answer, so that a new language is asked every question.
 */
export const MOST_LANGUAGES = {
  offered: {
    fewBooksOnGutenberg: 'no',
    formExample: 'not checked',
  },
  writing: {
    alphabet: 'Latin',
    ownLetters: 'not checked',
    shortVowelsLeftOut: 'no',
    savedSpelling: 'no',
    bookFont: 'no',
    spacesBetweenWords: 'yes',
    rightToLeft: 'no',
    nounsHaveCapitals: 'no',
    capitalsInLongNames: 'not checked',
    quotationMarks: 'not checked',
    wordsUnlikeNeighbour: 'no',
    markSideInVerticalText: 'no',
    twoSetsOfCharacters: 'no',
    readingAboveCharacters: 'no',
  },
  words: {
    afterDividing: 'no',
    smallerWords: 'no',
    sentenceEndsWithSpace: 'no',
    titlesWithFullStop: 'not checked',
    surelyNames: 'not checked',
    needsLanguagePack: 'no',
    joinedByApostrophe: 'not checked',
    startWithApostrophe: 'not checked',
    hyphenJoins: 'not checked',
    smallWordsInNames: 'not checked',
    suggestNames: 'no',
  },
  dictionaryForm: {
    otherSpellings: 'not checked',
    missingFromTable: 'not checked',
    separateParticles: 'not checked',
    joinedWords: 'not checked',
    joinedPronouns: 'not checked',
    olderSpellings: 'not checked',
    declinedParticiples: 'not checked',
    agreeingParticiples: 'not checked',
    lastVerb: 'not checked',
    genitiveS: 'not checked',
    nameEndings: 'not checked',
  },
  definitions: {
    adjectives: 'not checked',
    articleNotPronoun: 'not checked',
    determinersBeforeNoun: 'not checked',
    nounLikeNumber: 'not checked',
    infinitiveAfter: 'not checked',
    nounsForActs: 'no',
    secondNameOnWiktionary: 'no',
    askForPageAtOnce: 'not checked',
    searchFindsForm: 'not checked',
  },
  phrases: {
    notThisPhrase: 'not checked',
    patternEndsInsideWord: 'no',
    participleAfterHelpingVerb: 'not checked',
    commonestWords: 'not checked',
    pronounForSeveral: 'not checked',
    manyShortWords: 'no',
  },
  wordPage: {
    besideTheWord: 'not checked',
    saidTwice: 'not checked',
    articles: 'no',
    measureWords: 'no',
    historyThroughCharacters: 'no',
    familyWordsForYou: 'not checked',
    wholeSentenceInPanel: 'no',
  },
  practice: {
    chooseForm: 'yes',
    wordsNeverChange: 'no',
    infinitiveAsNoun: 'no',
    nounsHaveGender: 'yes',
  },
} satisfies { [Area in keyof LanguageAreas]: Partial<LanguageAreas[Area]> };
