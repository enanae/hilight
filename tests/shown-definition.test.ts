/** Which definition of a word every screen shows (src/app/shown-definition.ts): one order of reasons, for all of them. */
import { beforeEach, describe, expect, it } from 'vitest';
import { lastEncounter, recordDefinition, recordEncounter } from '../src/app/encounters';
import { forgetPick, pickSense } from '../src/app/sense-picks';
import type { WordInSentence } from '../src/app/sentence-help';
import { definitionOf, definitionWhileReading, entryShowing, isDefinitionKnown } from '../src/app/shown-definition';
import { shortGloss } from '../src/app/components/vocab/meaning';
import { wordSenses } from '../src/app/components/word-panel/senses';
import { parseWordTypes } from '../src/dictionary/word-types';
import type { DictionaryEntry } from '../src/types';

const HEAD = 'head';
const COUNTER = 'counter for large animals';
const TOP = 'top, tip';
const atama: DictionaryEntry = {
  word: '頭',
  phonetic: '',
  definitions: [
    { partOfSpeech: 'Noun', text: HEAD },
    { partOfSpeech: 'Counter', text: COUNTER },
    { partOfSpeech: 'Noun', text: TOP },
  ],
};
const word = { language: 'ja', word: '頭' };
const at = (before: string, after: string): WordInSentence => ({ sentence: `${before}頭${after}`, before, word: '頭', after });
const HORSES = at('馬が三', 'いる。');
const HURTS = at('', 'が痛い。');

let now = 0;
/** The word opened while reading, and the definition the panel showed there. */
function read(around: WordInSentence, text: string, settled = true, form = '頭'): void {
  recordEncounter('ja', form, { sentence: around.sentence, book: 'Uma', at: ++now });
  recordDefinition('ja', form, around.sentence, { text, settled });
}

const inVocabulary = (entry = atama) => definitionOf(entry, word, null)?.sense.text;
const inPractice = (around: WordInSentence, entry = atama) => entryShowing(entry, { ...word, around }, null).definitions[0]!.text;

beforeEach(() => {
  localStorage.clear();
  forgetPick('ja', '頭');
});

describe('the definition shown for a word', () => {
  it('is the one the word panel showed while reading, in Vocabulary, Practice and Sort', () => {
    expect(inVocabulary()).toBe(HEAD);
    read(HORSES, COUNTER);
    expect(inVocabulary()).toBe(COUNTER);
    expect(shortGloss(atama, word, null)).toBe(COUNTER);
    expect(inPractice(HORSES)).toBe(COUNTER);
  });

  it('is the one the reader picked, whatever was shown or fits', () => {
    read(HORSES, COUNTER);
    pickSense('ja', '頭', TOP);
    expect(inVocabulary()).toBe(TOP);
    expect(inPractice(HORSES)).toBe(TOP);
    expect(definitionWhileReading(wordSenses(atama), { ...word, around: HORSES }, atama)).toEqual({ at: 2, settled: true });
    forgetPick('ja', '頭');
    expect(inVocabulary()).toBe(COUNTER);
  });

  it('is the one that fits, in a sentence other than the one it was shown for', () => {
    read(HORSES, COUNTER);
    const translations = { whole: 'My head hurts.', own: ['head'], to: 'en' };
    expect(entryShowing(atama, { ...word, around: HURTS, translations }, null).definitions[0]!.text).toBe(HEAD);
    expect(inPractice(HURTS)).toBe(COUNTER);
  });

  it('stays the one a sentence settled when the panel later only guesses', () => {
    read(HORSES, COUNTER);
    read(HURTS, HEAD, false);
    expect(inVocabulary()).toBe(COUNTER);
  });

  it('is the guess the reader saw, where no sentence settled it', () => {
    read(HURTS, TOP, false);
    expect(inVocabulary()).toBe(TOP);
    expect(isDefinitionKnown(atama, { ...word, around: HURTS })).toBe(false);
  });

  it('is found again when the dictionary now says it in other words, and passed over when it is gone', () => {
    read(HORSES, 'a counter for animals such as horses');
    expect(inVocabulary()).toBe(COUNTER);
    read(HORSES, 'zebra');
    expect(inVocabulary()).toBe(HEAD);
  });

  it('is the usual one for a word never opened, of the word type text uses most', () => {
    const vino: DictionaryEntry = { word: 'copa', phonetic: '', definitions: [{ partOfSpeech: 'Verb', text: 'to cup' }, { partOfSpeech: 'Noun', text: 'glass' }] };
    const copa = { language: 'es', word: 'copa' };
    expect(definitionOf(vino, copa, null)?.sense.text).toBe('to cup');
    expect(definitionOf(vino, copa, parseWordTypes('copa noun verb'))?.sense.text).toBe('glass');
    expect(entryShowing(vino, copa, parseWordTypes('copa noun verb')).definitions[0]!.text).toBe('glass');
  });

  it('leaves the entry as it is where its first definition is the one shown', () => {
    expect(entryShowing(atama, word, null)).toBe(atama);
  });

  it('is found for a German noun, which Vocabulary writes with its capital', () => {
    const schloss: DictionaryEntry = { word: 'Schloss', phonetic: '', definitions: [{ partOfSpeech: 'Noun', text: 'castle' }, { partOfSpeech: 'Noun', text: 'lock' }] };
    recordEncounter('de', 'schloss', { sentence: 'Der Schlüssel steckt im Schloss.', book: '', at: 1 });
    recordDefinition('de', 'schloss', 'Der Schlüssel steckt im Schloss.', { text: 'lock', settled: true });
    expect(definitionOf(schloss, { language: 'de', word: 'Schloss' }, null)?.sense.text).toBe('lock');
  });

  it('is the first that the panel named, where the analyser named several', () => {
    const river: DictionaryEntry = { word: '河', phonetic: '', definitions: [{ partOfSpeech: 'Definitions', text: 'Yellow River, Huang He' }, { partOfSpeech: 'Definitions', text: 'river, especially a smaller river' }, { partOfSpeech: 'Definitions', text: 'river' }] };
    recordEncounter('zh', '河', { sentence: '我们走到河。', book: '', at: 1 });
    recordDefinition('zh', '河', '我们走到河。', { text: 'river; the Yellow River', settled: true });
    expect(definitionOf(river, { language: 'zh', word: '河' }, null)?.sense.text).toBe('river');
  });

  it('is null for a word without definitions', () => {
    expect(definitionOf({ word: 'x', phonetic: '', definitions: [] }, { language: 'es', word: 'x' }, null)).toBeNull();
  });
});

describe('whether the definition is known before the sentence is translated', () => {
  it('is, once the panel showed one of these for the sentence', () => {
    read(HORSES, COUNTER);
    expect(isDefinitionKnown(atama, { ...word, around: HORSES })).toBe(true);
  });

  it('is not, where the panel showed one that this entry does not have', () => {
    read(HORSES, 'boss, chief');
    expect(isDefinitionKnown(atama, { ...word, around: HORSES })).toBe(false);
  });
});

describe('the definition kept with the last look-up', () => {
  it('belongs to the sentence it was shown for', () => {
    recordEncounter('ja', '頭', { sentence: HORSES.sentence, book: '', at: 1 });
    recordDefinition('ja', '頭', HURTS.sentence, { text: HEAD, settled: true });
    expect(lastEncounter('ja', '頭')?.definition).toBeUndefined();
  });

  it('is kept for the stretch of a long sentence that is remembered', () => {
    recordEncounter('ja', '頭', { sentence: '…馬が三頭いる。', book: '', at: 1 });
    recordDefinition('ja', '頭', `昔々、山の奥に${HORSES.sentence}`, { text: COUNTER, settled: true });
    expect(lastEncounter('ja', '頭')?.definition).toBe(COUNTER);
  });

  it('stays when the word is opened again in the same sentence, before the panel has its definition', () => {
    read(HORSES, COUNTER);
    recordEncounter('ja', '頭', { sentence: HORSES.sentence, book: '', at: ++now });
    expect(lastEncounter('ja', '頭')?.definition).toBe(COUNTER);
  });

  it('is replaced once the sentence settles what was a guess', () => {
    read(HORSES, HEAD, false);
    recordDefinition('ja', '頭', HORSES.sentence, { text: COUNTER, settled: true });
    expect(lastEncounter('ja', '頭')).toEqual({ sentence: HORSES.sentence, book: 'Uma', at: now, definition: COUNTER });
  });
});
