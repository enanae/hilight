/** Which words and phrases go to Anki, and what their cards say (src/app/anki-cards.ts). */
import 'fake-indexeddb/auto';
import { beforeAll, describe, expect, it } from 'vitest';
import { ankiFields, ankiItems, cardTexts, hasAnswer, lookedUpLast } from '../src/app/anki-cards';
import { recordDefinition, recordEncounter } from '../src/app/encounters';
import { WIKTIONARY_SOURCE } from '../src/dictionary/definition-memory';
import { notes } from '../src/notes/notes';
import { phraseStore } from '../src/phrases/store';
import { KNOWN, type Level } from '../src/types';
import { putDefinition } from '../src/vocab/db';
import { vocabulary } from '../src/vocab/vocabulary';

const LEARNING = 1 as Level;
const define = (language: string, word: string, text: string) => putDefinition(language, word, WIKTIONARY_SOURCE, { word, phonetic: '', definitions: [{ partOfSpeech: 'Noun', text }] });
const met = (language: string, word: string, sentence: string, at = 1) => recordEncounter(language, word, { sentence, book: 'Libro & más', at });

async function cardOf(language: string, word: string) {
  const [card] = await cardTexts(language, { words: [word], phrases: [] });
  return card!;
}

describe('what goes to Anki', () => {
  beforeAll(async () => {
    await vocabulary.load('es');
    await phraseStore.load('es');
    await vocabulary.set('es', [{ word: 'gato', level: LEARNING }, { word: 'perro', level: KNOWN }, { word: 'nada', level: LEARNING }]);
  });

  it('is the words being learned, with the Known ones when asked for', () => {
    expect(ankiItems('es', 'learning').words.sort()).toEqual(['gato', 'nada']);
    expect(ankiItems('es', 'learning-and-known').words.sort()).toEqual(['gato', 'nada', 'perro']);
  });

  it('is written with the definition, the sentence, the book and the note', async () => {
    await define('es', 'gato', 'cat');
    met('es', 'gato', 'El gato <negro> duerme en la casa & sueña.');
    await notes.load('es');
    await notes.set('es', 'gato', 'like {{c1::Kater}}\nmine');
    const card = await cardOf('es', 'gato');
    expect(card).toMatchObject({ guid: 'hilight-es-word-gato', word: 'gato', definition: 'cat', sentence: ['El ', 'gato', ' <negro> duerme en la casa & sueña.'], book: 'Libro & más' });
    expect(ankiFields(card).fields).toMatchObject({ sentence: 'El <b>gato</b> &lt;negro&gt; duerme en la casa &amp; sueña.', note: 'like {&#123;c1::Kater}}\nmine', book: 'Libro &amp; más' });
  });

  it('has the definition the panel showed in its sentence, not the dictionary’s first', async () => {
    const definitions = [{ partOfSpeech: 'Noun', text: 'kitchen' }, { partOfSpeech: 'Verb', text: 'to cook' }];
    await putDefinition('es', 'cocina', WIKTIONARY_SOURCE, { word: 'cocina', phonetic: '', definitions });
    met('es', 'cocina', 'El fuego cocina.');
    recordDefinition('es', 'cocina', 'El fuego cocina.', { text: 'to cook', settled: true });
    expect(await cardOf('es', 'cocina')).toMatchObject({ definition: 'to cook', reading: '' });
  });

  it('leaves out a word with nothing to say about it', async () => {
    const card = await cardOf('es', 'nada');
    expect(hasAnswer(card)).toBe(false);
  });

  it('shows as a sample the words looked up last', () => {
    met('es', 'nada', 'No hay nada en la mesa de la cocina.', 2);
    expect(lookedUpLast('es', ['gato', 'nada', 'perro'], 5)).toEqual(['nada', 'gato']);
  });
});

describe('a word in its sentence, in every script', () => {
  it.each([
    ['ar', 'كتاب', 'قرأت كتاب التاريخ في البيت أمس.'],
    ['ja', '学校', '私は毎日学校に行きます。'],
    ['zh', '学校', '我每天都去学校上课。'],
    ['ko', '학교', '나는 매일 학교 앞에서 친구를 만난다.'],
    ['th', 'บ้าน', 'เขาเดินกลับบ้านในตอนเย็นทุกวัน'],
    ['hi', 'किताब', 'मैंने कल एक किताब पढ़ी थी।'],
    ['ru', 'книга', 'Эта книга лежит на столе у окна.'],
    ['uk', 'книга', 'Ця книга лежить на столі біля вікна.'],
    ['vi', 'nhà', 'Tôi về nhà lúc sáu giờ chiều nay.'],
    ['tr', 'kitap', 'Masanın üstünde bir kitap duruyor bugün.'],
    ['de', 'haus', 'Wir haben gestern das Haus am See gesehen.'],
    ['fr', 'eau', 'Il a bu toute l’eau de la bouteille.'],
    ['fi', 'talo', 'Meidän talo on järven rannalla metsässä.'],
  ])('%s: %s', async (language, word, sentence) => {
    met(language, word, sentence);
    const card = await cardOf(language, word);
    expect(card.sentence?.join('')).toBe(sentence);
    expect(card.sentence?.[1].toLowerCase()).toBe(word);
  });
});
