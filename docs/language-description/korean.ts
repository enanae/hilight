/** Korean in the shape of shape.ts, on paper: long lists are cut short, and nothing in the app reads this. */
import { compoundSplits } from '../../src/dictionary/compounds';
import { koreanForms } from '../../src/dictionary/korean-particles';
import { withLastVerbs } from '../../src/forms/last-verb';
import { shownEndings } from '../../src/text/analysers/korean-endings';
import type { LanguageDescription } from './shape';

export const KOREAN: LanguageDescription = {
  code: 'ko',
  offered: {
    name: 'Korean',
    starterBook: { title: '아프리카 이야기', author: '아프리카 그림책', file: 'ko.epub' },
    fewBooksOnGutenberg: 'yes',
    sample: { sentence: '빠른 갈색 여우가 게으른 개를 뛰어넘습니다.', words: ['여우', '개'], forms: 'no' },
    definitionScore: { value: { fit: 81, misleading: 5 }, measured: '2026-12-16' },
    phraseScore: { value: { right: 89, misleading: 5, missed: 2.75 }, measured: '2026-12-17' },
  },
  writing: {
    alphabet: 'Hangul',
    spacesBetweenWords: 'yes',
    rightToLeft: 'no',
    linesBreakAnywhere: 'no',
    nounsHaveCapitals: 'no',
    savedSpelling: 'no',
    commonWords: 'no',
    wordsUnlikeNeighbour: 'no',
    // Around the number (제3장); known when a text file is opened, not in the three other places that look for a chapter.
    chapterWords: ['제', '장'],
    quotationMarks: 'not checked',
    bookFont: { family: 'Noto Serif KR', sample: '한', load: () => Promise.resolve() },
    readingAboveCharacters: 'no',
    twoSetsOfCharacters: 'no',
    markSideInVerticalText: 'not checked',
  },
  words: {
    languagePacks: [
      {
        sizeMb: 46.9,
        memoryMb: 370,
        credit: 'Kiwi, the Korean Intelligent Word Identifier, with its model (Minchul Lee, Apache licence 2.0)',
        benefit: 'Without this, HiLight keeps particles and endings attached to each word.',
        load: async () => (await (await import('../../src/text/analysers/korean-kiwi')).loadKiwi(() => undefined)).analyser,
      },
    ],
    afterDividing: 'no',
    divideSentences: 'no',
    abbreviations: 'no',
    joinedByApostrophe: 'no',
    startWithApostrophe: 'no',
    hyphenJoins: 'not checked',
    hyphenatedWords: 'not checked',
    smallWordsInNames: 'no',
    suggestNames: 'not checked',
    smallerWords: 'no',
  },
  dictionaryForm: {
    // The language pack gives the dictionary form, so there is no table of forms and nothing to choose between.
    usualForm: 'no',
    otherSpellings: 'not checked',
    olderSpellings: 'not checked',
    withoutEndings: koreanForms,
    missingFromTable: 'no',
    genitiveS: 'no',
    participleEndings: 'no',
    nameEndings: 'no',
    joinedPronouns: 'no',
    joinedWords: (word) => compoundSplits('ko', word).flatMap(({ first, heads }) => heads.map((head): [string, string] => [first, head])),
    separateParticles: 'no',
    lastVerb: (table) => withLastVerbs('ko', table),
  },
  definitions: {
    nameOnWiktionary: 'Korean',
    secondNameOnWiktionary: 'no',
    askForPageAtOnce: { value: 'yes', measured: '2026-11' },
    searchFindsForm: 'not checked',
    capitalInsideSentence: 'no',
    ownDefinitions: ['dictionary/glosses/glosses-ko.txt', 'dictionary/glosses/glosses-ko-learners.txt', 'dictionary/glosses/glosses-ko-kengdic.txt'],
    grammarWords: 'dictionary/grammar-senses/ko.txt',
    usualSenses: async () => {
      const { usualSense } = await import('../../src/text/analysers/korean-usual-senses');
      return (word, wordClass) => usualSense(word, wordClass)?.english;
    },
    usualWordClass: 'not checked',
    wordClassInSentence: 'the language pack says',
    lookUpSteps: 'no',
    beforeTranslating: 'no',
  },
  phrases: {
    // They change form inside the phrase (화가 났다), so they are written as patterns.
    setPhrases: 'no',
    patterns: ['phrases/patterns/patterns-ko.txt', 'phrases/patterns/patterns-ko-phrases.txt'],
    grammarWords: 'text/grammar/ko.txt',
    manyShortWords: 'yes',
    verbs: 'not checked',
    notThisPhrase: 'not checked',
    pronounForSeveral: 'no',
  },
  wordPage: {
    formTables: () => Promise.resolve({ cards: { verb: [], adj: [] }, grids: 'no' }),
    articles: 'no',
    besideTheWord: ['hanja'],
    pieces: ({ endings }) => shownEndings(endings),
    prefixesAndEndings: { '초-': 'super-, extremely', '총-': 'total, general', '-객': 'visitor; guest' },
    historyThroughCharacters: 'yes',
    measureWords: 'not checked',
    saidTwice: 'not checked',
    familyWordsForYou: 'not checked',
    wholeSentenceInPanel: 'no',
  },
  practice: {
    chooseForm: 'not checked',
    wordsNeverChange: 'no',
    infinitiveAsNoun: 'no',
    nounsHaveGender: 'no',
  },
};
