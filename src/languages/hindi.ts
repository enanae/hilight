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
  },
  writing: {
    bookFont: { family: 'Eczar', sample: 'क' },
    commonWords: 'no',
  },
  words: {
    joinedByApostrophe: 'no',
    startWithApostrophe: 'no',
    smallWordsInNames: 'no',
  },
  definitions: {
    nameOnWiktionary: 'Hindi',
    searchFindsForm: { value: 'yes', measured: '2026-11' },
  },
});
