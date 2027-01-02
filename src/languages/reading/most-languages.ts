import type { ReadingAreas } from '../shape';

/** The answers about phrases, a word's page and Practice that more than half of the languages share (see ../most-languages.ts). */
export const MOST_LANGUAGES_READING = {
  phrases: {
    notThisPhrase: 'not checked',
    patternEndsInsideWord: 'no',
    participleAfterHelpingVerb: 'not checked',
    commonestWords: 'not checked',
    pronounForSeveral: 'not checked',
    manyShortWords: 'no',
  },
  wordPage: {
    nameEndings: 'not checked',
    smallWordsAfterHyphen: 'not checked',
    besideTheWord: 'not checked',
    comparison: 'not checked',
    saidTwice: 'not checked',
    articles: 'no',
    measureWords: 'no',
    historyThroughCharacters: 'no',
    familyWordsForYou: 'not checked',
    wholeSentenceInPanel: 'no',
    particlesJoinTheWordBefore: 'no',
  },
  practice: {
    chooseForm: 'yes',
    wordsNeverChange: 'no',
    infinitiveAsNoun: 'no',
    nounsHaveGender: 'yes',
    startsThatChangeWordBefore: 'no',
  },
} satisfies { [Area in keyof ReadingAreas]: Partial<ReadingAreas[Area]> };
