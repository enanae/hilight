// @vitest-environment node
// Idioms whose words also make a plain phrase ("bajar la cabeza": to follow orders, or to lower one's head; 14 Dec 2026
// before/after comparison): they come after the word's own meanings unless the sentence's translation shows the idiom.
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const engine = vi.hoisted(() => ({ ready: true, translations: new Map<string, string>() }));
vi.mock('../src/translate/translator', async (actual) => ({
  ...(await actual<typeof import('../src/translate/translator')>()),
  targetLanguage: () => 'en',
  translationSupport: async () => (engine.ready ? 'ready' : 'download'),
  translate: async (text: string) => engine.translations.get(text) ?? '',
}));

import { expressionForSentence, mayBeLiteral } from '../src/app/expression-meaning';
import { withExpressionFirst } from '../src/app/sentence-help';
import type { ExpressionAt } from '../src/phrases/expressions';
import { loadGrammarLists } from '../src/text/grammar-lists';
import type { DictionaryEntry } from '../src/types';

const idiom = (printed: string, text: string, definition: string): ExpressionAt => ({ text, definition, first: 0, last: printed.split(' ').length - 1, printed });
const cabeza = idiom('bajó la cabeza', 'bajar la cabeza', 'to follow orders; to suck it up');
const pena = idiom('vale la pena', 'valer la pena', 'to be worth the effort, to pay off');

describe('an idiom that may be meant word by word', () => {
  beforeEach(() => {
    engine.ready = true;
    engine.translations.clear();
  });

  it('is a verb idiom with a noun after an article; a bare noun makes a fixed verb', () => {
    expect(mayBeLiteral(cabeza, 'es')).toBe(true);
    expect(mayBeLiteral(idiom('se dio cuenta', 'darse cuenta', 'to realize'), 'es')).toBe(false);
    expect(mayBeLiteral(idiom('a través de', 'a través de', 'across'), 'es')).toBe(false);
  });

  it('comes after the word\'s own meanings where its sentence reads it word by word', async () => {
    engine.translations.set('Ella bajó la cabeza.', 'She lowered her head.');
    expect((await expressionForSentence(cabeza, 'Ella bajó la cabeza.', 'es')).uncertain).toBe(true);
  });

  it('comes first where the translation shows the idiom', async () => {
    engine.translations.set('Vale la pena.', "It's worth it.");
    expect((await expressionForSentence(pena, 'Vale la pena.', 'es')).uncertain).toBeUndefined();
  });

  it('comes first where this device cannot translate, as it mostly is the idiom, before the word\'s own meanings', async () => {
    engine.ready = false;
    const shrug = idiom('haussé les épaules', 'hausser les épaules', 'to shrug');
    const read = await expressionForSentence(shrug, 'Il a haussé les épaules.', 'fr');
    expect(read.uncertain).toBeUndefined();
    const entry: DictionaryEntry = { word: 'épaule', definitions: [{ partOfSpeech: 'noun', text: 'shoulder' }] } as DictionaryEntry;
    expect(withExpressionFirst(entry, read).definitions.map((d) => d.text)).toEqual(['hausser les épaules: to shrug', 'shoulder']);
  });

  it('comes after them for a Dutch verb after het, mostly "aan het doen", doing', async () => {
    engine.ready = false;
    expect((await expressionForSentence(idiom('het doen', 'het doen', 'to function, to work'), 'Wat ben jij aan het doen?', 'nl')).uncertain).toBe(true);
  });
});

describe('a preposition and its noun, which a sentence may mean as they stand (held-out novels, 15 Dec)', () => {
  const coin = idiom('dans un coin', 'dans un coin', 'somewhere, in an indefinite or unknown place');
  const casa = idiom('em casa', 'em casa', 'home; at home');

  beforeAll(async () => {
    await loadGrammarLists('fr');
    await loadGrammarLists('pt');
  });
  beforeEach(() => {
    engine.ready = true;
    engine.translations.clear();
  });

  it('comes after the words\' own meanings where the translation has the noun as it stands', async () => {
    engine.translations.set('Il la cacha dans un coin du passage.', 'He hid it in a corner of the passage.');
    engine.translations.set('un coin', 'a corner');
    expect(mayBeLiteral(coin, 'fr')).toBe(false);
    expect((await expressionForSentence(coin, 'Il la cacha dans un coin du passage.', 'fr')).uncertain).toBe(true);
  });

  it('stays first where the translation has its definition, or not the noun', async () => {
    engine.translations.set('Estou em casa.', 'I am at home.');
    engine.translations.set('casa', 'house');
    expect((await expressionForSentence(casa, 'Estou em casa.', 'pt')).uncertain).toBeUndefined();
    engine.translations.set('Il attendait dans un coin.', 'He was waiting somewhere.');
    engine.translations.set('un coin', 'a corner');
    expect((await expressionForSentence(coin, 'Il attendait dans un coin.', 'fr')).uncertain).toBeUndefined();
  });

  it('stays first where this device cannot translate', async () => {
    engine.ready = false;
    expect((await expressionForSentence(coin, 'Il la cacha dans un coin du passage.', 'fr')).uncertain).toBeUndefined();
  });
});
