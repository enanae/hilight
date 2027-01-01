/** Which definition of a word every screen shows (src/app/shown-definition.ts): one order of reasons, for all of them. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lastEncounter, recordDefinition, recordEncounter } from '../src/app/encounters';
import { pickDefinition } from '../src/app/picked-definition';
import { cleanSensePicks, forgetPick, mergeSensePicks, pickSense } from '../src/app/sense-picks';
import type { WordInSentence } from '../src/app/sentence-help';
import { definitionOf, definitionWhileReading, entryShowing, isDefinitionKnown, readingShown } from '../src/app/shown-definition';
import { language } from '../src/app/state';
import type { ExpressionAt } from '../src/phrases/expressions';
import { panelSenses, pickSenseInPanel } from '../src/app/components/word-panel/panel-senses';
import { shortGloss } from '../src/app/components/vocab/meaning';
import { wordSenses } from '../src/app/components/word-panel/senses';
import { parseWordTypes } from '../src/dictionary/word-types';
import type { DictionaryEntry } from '../src/types';
import { levelForms } from '../src/vocab/level-forms';
import { vocabulary } from '../src/vocab/vocabulary';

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

  it('is found again when the dictionary now says it in other words, and stays the one shown when it is gone', () => {
    read(HORSES, 'a counter for animals such as horses');
    expect(inVocabulary()).toBe(COUNTER);
    read(HORSES, 'zebra');
    expect(inVocabulary()).toBe('zebra');
    expect(inPractice(HORSES)).toBe('zebra');
  });

  it('is the usual one for a word never opened, of the word type text uses most', () => {
    const vino: DictionaryEntry = { word: 'copa', phonetic: '', definitions: [{ partOfSpeech: 'Verb', text: 'to cup' }, { partOfSpeech: 'Noun', text: 'glass' }] };
    const copa = { language: 'es', word: 'copa' };
    expect(definitionOf(vino, copa, null)?.sense.text).toBe('to cup');
    expect(definitionOf(vino, copa, parseWordTypes('copa noun verb'))?.sense.text).toBe('glass');
    expect(entryShowing(vino, copa, parseWordTypes('copa noun verb')).definitions[0]!.text).toBe('glass');
  });

  it('is no name for a word printed with a small letter: томе is "volume" in "в первом томе", Tom in "о Томе"', () => {
    const tome: DictionaryEntry = { word: 'томе', phonetic: '', definitions: [{ partOfSpeech: 'Proper noun', text: 'Tom', ownSense: true }, { partOfSpeech: 'Noun', text: 'volume (a book)', ownSense: true }] };
    const shownIn = (before: string, printed: string) => entryShowing(tome, { language: 'ru', word: 'томе', around: { sentence: `${before}${printed}.`, before, word: printed, after: '.' } }, null).definitions[0]!.text;
    expect([shownIn('Об этом сказано в первом ', 'томе'), shownIn('Я думаю о ', 'Томе')]).toEqual(['volume (a book)', 'Tom']);
    const plain = { ...tome, definitions: tome.definitions.map(({ partOfSpeech, text }) => ({ partOfSpeech, text })) };
    expect(entryShowing(plain, { language: 'ru', word: 'томе', around: { sentence: 'в томе', before: 'в ', word: 'томе', after: '' } }, null).definitions[0]!.text).toBe('volume (a book)');
    const nameOnly = { ...tome, definitions: tome.definitions.slice(0, 1) };
    expect(entryShowing(nameOnly, { language: 'ru', word: 'томе', around: { sentence: 'в томе', before: 'в ', word: 'томе', after: '' } }, null).definitions[0]!.text).toBe('Tom');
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

  it('is, where the panel showed one that this entry does not have', () => {
    read(HORSES, 'boss, chief');
    expect(isDefinitionKnown(atama, { ...word, around: HORSES })).toBe(true);
  });
});

describe('a word the reader met in another spelling', () => {
  const IHME: DictionaryEntry = { word: 'ihme', phonetic: '', definitions: [{ partOfSpeech: 'Noun', text: 'marvel' }, { partOfSpeech: 'Noun', text: 'in the world, on earth' }] };
  const shown = (spelling: string) => definitionOf(IHME, { language: 'fi', word: spelling }, null)?.sense.text;

  it('has the definition picked on that form, and the one picked last', () => {
    vi.spyOn(levelForms, 'formsOf').mockImplementation((_, form) => (form === 'ihme' ? ['ihmettä'] : []));
    vi.spyOn(vocabulary, 'levelWord').mockImplementation((_, spelling) => (spelling === 'ihmettä' ? 'ihme' : spelling));
    pickDefinition('fi', 'ihmettä', 'in the world, on earth', IHME);
    expect(shown('ihme')).toBe('in the world, on earth');
    const undo = pickDefinition('fi', 'ihme', 'marvel', IHME);
    expect([shown('ihme'), shown('ihmettä')]).toEqual(['marvel', 'marvel']);
    undo();
    expect([shown('ihme'), shown('ihmettä')]).toEqual(['in the world, on earth', 'in the world, on earth']);
    forgetPick('fi', 'ihmettä');
    expect(shown('ihme')).toBe('marvel');
    // One that only the form has is no definition of the dictionary word.
    recordEncounter('fi', 'ihmettä', { sentence: 'Mitä ihmettä?', book: '', at: 1 });
    recordDefinition('fi', 'ihmettä', 'Mitä ihmettä?', { text: 'what the heck', settled: true });
    expect([shown('ihme'), shown('ihmettä')]).toEqual(['marvel', 'what the heck']);
    vi.restoreAllMocks();
  });

  it('has the definition picked in lower case where the dictionary writes a capital', () => {
    const GLOBAL: DictionaryEntry = { word: 'Global', phonetic: '', definitions: [{ partOfSpeech: 'Adjective', text: 'global' }, { partOfSpeech: 'Adjective', text: 'overall' }] };
    pickDefinition('es', 'global', 'overall', GLOBAL);
    expect(definitionOf(GLOBAL, { language: 'es', word: 'Global' }, null)?.sense.text).toBe('overall');
    forgetPick('es', 'global');
  });
});

describe('a definition of an idiom that may be meant word by word', () => {
  const IDIOM = { text: '頭を下げる', definition: 'to apologise', uncertain: true } as unknown as ExpressionAt;
  const popup = { word: '頭', anchor: null as unknown as DOMRect, result: null };
  const inPanel = (expression: ExpressionAt | null) => {
    const { senses, here } = panelSenses(popup, { ok: true, entry: atama }, HURTS, expression);
    return { senses, shown: senses[here]!.text };
  };
  const pick = (text: string) => {
    const { senses } = inPanel(IDIOM);
    pickSenseInPanel(senses.find((sense) => sense.text === text)!, senses, '頭', atama);
  };

  it('is kept for the idiom when picked, not for the word elsewhere', () => {
    language.value = 'ja';
    expect(inPanel(IDIOM).shown).toBe(HEAD);
    pick('to apologise');
    expect([inPanel(IDIOM).shown, inPanel(null).shown, inVocabulary()]).toEqual(['to apologise', HEAD, HEAD]);
    pick(TOP);
    expect([inPanel(IDIOM).shown, inPanel(null).shown, inVocabulary()]).toEqual([TOP, TOP, TOP]);
  });

  it('stays picked when HiLight says the idiom\'s definition in other words', () => {
    language.value = 'ja';
    pick('to apologise');
    expect(inPanel({ ...IDIOM, definition: 'to say sorry' }).shown).toBe('to say sorry');
    pick(TOP);
    expect(inPanel({ ...IDIOM, definition: 'to say sorry' }).shown).toBe(TOP);
  });
});

describe('a pick that is not among the definitions of the word', () => {
  const popup = { word: '頭', anchor: null as unknown as DOMRect, result: null };
  const inPanel = (expression: ExpressionAt | null = null) => {
    const { senses, here } = panelSenses(popup, { ok: true, entry: atama }, HURTS, expression);
    return senses[here]?.text;
  };
  const everywhere = () => [inPanel(), inVocabulary(), inPractice(HURTS)];

  beforeEach(() => {
    language.value = 'ja';
  });

  it('is not used on any screen, once the dictionary no longer has it', () => {
    pickSense('ja', '頭', 'the old wording');
    expect(everywhere()).toEqual([HEAD, HEAD, HEAD]);
    pickDefinition('ja', '頭', TOP, atama);
    expect(everywhere()).toEqual([TOP, TOP, TOP]);
  });

  it('is used only in the idiom it is the definition of, as 2.4.0 kept it for the word', () => {
    mergeSensePicks(cleanSensePicks({ 'ja\u0000頭': 'to apologise' })!);
    expect(inPanel({ text: '頭を下げる', definition: 'to apologise', uncertain: true } as unknown as ExpressionAt)).toBe('to apologise');
    expect(everywhere()).toEqual([HEAD, HEAD, HEAD]);
  });
});

describe.each([['porta'], ['portare']])('a word that is also a form of another word, its level that of %s', (levelWord) => {
  const CARRY = 'to bring, to carry';
  const WEAR = 'to wear';
  const DOOR = 'door';
  const GATE = 'gate';
  const verb = [CARRY, WEAR].map((text) => ({ partOfSpeech: 'Verb', text }));
  const PORTARE: DictionaryEntry = { word: 'portare', phonetic: '', definitions: verb };
  const PORTA: DictionaryEntry = {
    word: 'porta',
    phonetic: '',
    lemma: 'portare',
    definitions: [{ partOfSpeech: 'Noun', text: DOOR }, { partOfSpeech: 'Noun', text: GATE }, { partOfSpeech: 'Verb', text: 'third-person singular of portare', formOf: true }],
    lemmaDefinitions: verb,
  };
  const shownFor = (entry: DictionaryEntry) => definitionOf(entry, { language: 'it', word: entry.word }, null)?.sense.text;
  const both = () => [shownFor(PORTARE), shownFor(PORTA)];
  const pick = (entry: DictionaryEntry, text: string) => pickDefinition('it', entry.word, text, entry);

  beforeEach(() => {
    vi.spyOn(levelForms, 'formsOf').mockImplementation((_, form) => (form === 'portare' ? ['porta', 'portava'] : []));
    vi.spyOn(vocabulary, 'levelWord').mockImplementation((_, spelling) => (spelling === 'portava' ? 'portare' : spelling === 'porta' ? levelWord : spelling));
    for (const spelling of ['portare', 'porta', 'portava']) forgetPick('it', spelling);
  });
  afterEach(() => vi.restoreAllMocks());

  it('keeps the picks for both words, in either order, and after an undo', () => {
    pick(PORTARE, WEAR);
    const undoDoor = pick(PORTA, GATE);
    expect(both()).toEqual([WEAR, GATE]);
    undoDoor();
    // Without a pick of its own, porta shows the definitions of the word whose level it has.
    expect(both()).toEqual([WEAR, levelWord === 'portare' ? WEAR : DOOR]);
    pick(PORTA, GATE);
    const undoCarry = pick(PORTARE, CARRY);
    expect(both()).toEqual([CARRY, GATE]);
    undoCarry();
    expect(both()).toEqual([WEAR, GATE]);
  });

  it('gives the other word its definition when that is picked here, and keeps it when this word gets one of its own', () => {
    pick(PORTA, WEAR);
    expect(both()).toEqual([WEAR, WEAR]);
    const undo = pick(PORTA, DOOR);
    expect(both()).toEqual([WEAR, DOOR]);
    undo();
    expect(both()).toEqual([WEAR, WEAR]);
  });

  it('is not taken for the other word because of a pick there, which says only which of its definitions is meant', () => {
    pick(PORTARE, WEAR);
    const senses = wordSenses(PORTA);
    const reading = (sentence: string, translation: string) =>
      senses[definitionWhileReading(senses, { language: 'it', word: 'porta', around: { sentence, before: '', word: 'porta', after: '' }, translations: { whole: translation, own: [translation], to: 'en' } }, PORTA).at]!.text;
    expect(reading('La porta.', 'door')).toBe(DOOR);
    expect(reading('Porta il libro.', 'carry')).toBe(levelWord === 'portare' ? WEAR : CARRY);
  });

  it('keeps the pick for the other word where both words have that definition', () => {
    // German der: "who, which" is also one of die's own; "this one" is die's only.
    const DIE: DictionaryEntry = { ...PORTA, definitions: [...PORTA.definitions, { partOfSpeech: 'Verb', text: WEAR }] };
    pick(PORTARE, WEAR);
    pick(DIE, DOOR);
    expect(both()).toEqual([WEAR, DOOR]);
  });

  it('has the last pick on all forms of the one word', () => {
    const PORTAVA: DictionaryEntry = { word: 'portava', phonetic: '', lemma: 'portare', definitions: [{ partOfSpeech: 'Verb', text: 'imperfect of portare', formOf: true }], lemmaDefinitions: verb };
    pick(PORTAVA, WEAR);
    pick(PORTARE, CARRY);
    expect([shownFor(PORTAVA), shownFor(PORTARE)]).toEqual([CARRY, CARRY]);
    pick(PORTAVA, WEAR);
    expect([shownFor(PORTAVA), shownFor(PORTARE)]).toEqual([WEAR, WEAR]);
  });
});

describe('the reading beside the definition', () => {
  it('is the one of the sentence the definition was shown for', () => {
    recordEncounter('ja', '頭', { sentence: HORSES.sentence, book: '', at: 1 });
    recordDefinition('ja', '頭', HORSES.sentence, { text: '(counts large animals)', settled: true, reading: 'とう' });
    const noCounter = { ...atama, definitions: atama.definitions.filter(({ text }) => text !== COUNTER) };
    expect(inVocabulary(noCounter)).toBe('(counts large animals)');
    expect(shortGloss(noCounter, word, null)).toBe('(counts large animals)');
    expect(inVocabulary()).toBe(COUNTER);
    expect(readingShown('ja', '頭', COUNTER)).toBe('とう');
    expect(readingShown('ja', '頭', '(counts large animals)')).toBe('とう');
    expect(readingShown('ja', '頭', HEAD)).not.toBe('とう');
  });
});

describe('the definition kept with the last look-up', () => {
  it('stays the one its sentence settled, when only a guess is shown there later', () => {
    recordEncounter('ja', '頭', { sentence: HORSES.sentence, book: '', at: 1 });
    recordDefinition('ja', '頭', HORSES.sentence, { text: COUNTER, settled: true });
    recordDefinition('ja', '頭', HORSES.sentence, { text: HEAD, settled: false });
    expect(lastEncounter('ja', '頭')).toMatchObject({ definition: COUNTER });
  });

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
