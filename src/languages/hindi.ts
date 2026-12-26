import { describe } from './describe';

export const HINDI = describe({
  code: 'hi',
  offered: {
    name: 'Hindi',
    starterBook: { title: 'अफ़्रीका की कहानियाँ', author: 'अफ़्रीकी कहानी पुस्तक', file: 'hi.epub', levels: [5, 10, 8, 4, 2] },
    fewBooksOnGutenberg: 'yes',
    sample: {
      sentence: 'तेज़ भूरी लोमड़ी आलसी कुत्ते के ऊपर से कूदती है।',
      words: ['लोमड़ी', 'कुत्ता'],
      wordsInSentence: ['लोमड़ी', 'कुत्ते'],
      letters: 'क',
    },
    // 16 Dec 2026: measured again on new text (Finnish on a novel), averaged with 15 Dec; Korean after its name fix.
    definitionScore: { fit: 85, misleading: 2, measured: '2026-12-16' },
    phraseScore: 'not checked',
  },
  writing: {
    bookFont: { family: 'Eczar', sample: 'क' },
    commonWords: 'no',
    alphabet: 'Devanagari',
    headingWords: { chapter: ['अध्याय'], part: ['भाग'] },
  },
  words: {
    joinedByApostrophe: 'no',
    startWithApostrophe: 'no',
    smallWordsInNames: 'no',
  },
  dictionaryForm: {
    otherSpellings: 'without nukta',
  },
  definitions: {
    nameOnWiktionary: 'Hindi',
    searchFindsForm: { value: 'yes', measured: '2026-11' },
  },
  phrases: {
    verbs: 'not checked',
    expressionMatching: 'not checked',
    grammarWords: 'not checked',
  },
  wordPage: {
    prefixesAndEndings: 'not checked',
  },
});
