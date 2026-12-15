// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { afterArticle, nounFormOf } from '../src/app/noun-readings';
import type { DictionaryEntry } from '../src/types';

const pedidos: DictionaryEntry = {
  word: 'pedidos',
  phonetic: '',
  definitions: [
    { partOfSpeech: 'Noun', text: 'plural of pedido', formOf: true, lemma: 'pedido' },
    { partOfSpeech: 'Participle', text: 'masculine plural of pedido', formOf: true, lemma: 'pedido' },
  ],
  lemma: 'pedido',
};
const pide: DictionaryEntry = { word: 'pide', phonetic: '', definitions: [{ partOfSpeech: 'Verb', text: 'third-person singular present indicative of pedir', formOf: true, lemma: 'pedir' }], lemma: 'pedir' };

describe('nouns saved as verbs (Ane, 10 Dec: "los pedidos" practised as pedir)', () => {
  it('finds the noun a form-of line names', () => {
    expect(nounFormOf(pedidos)).toBe('pedido');
    expect(nounFormOf(pide)).toBeNull();
  });

  it('reads a word after an article as a noun, after "los" only when it cannot be a verb', () => {
    expect(afterArticle('pedidos', 'No pensó más que en los pedidos de taladros.', 'es', pedidos)).toBe(true);
    expect(afterArticle('pedidos', 'Tenía unos pedidos nuevos.', 'es', pedidos)).toBe(true);
    expect(afterArticle('pide', 'Los pide cada día.', 'es', pide)).toBe(false);
    expect(afterArticle('pedidos', 'Han pedidos.', 'es', pedidos)).toBe(false);
  });
});

describe('savedAsList', () => {
  it('names the word each printed word moved to', async () => {
    const { savedAsList } = await import('../src/app/noun-readings');
    expect(savedAsList([['pobladas', 'poblado']])).toBe('“pobladas” is now saved as poblado');
    expect(savedAsList([['pobladas', 'poblado'], ['quejó', 'quejar']])).toBe('“pobladas” is now saved as poblado and “quejó” as quejar');
    expect(savedAsList([['a', 'A'], ['b', 'B'], ['c', 'C']], 'the noun ')).toBe('“a” is now saved as the noun A, “b” as B and “c” as C');
    expect(savedAsList([['a', 'A'], ['b', 'B'], ['c', 'C'], ['d', 'D'], ['e', 'E']])).toBe('“a” is now saved as A, “b” as B, “c” as C, and 2 more words were changed the same way');
  });
});
