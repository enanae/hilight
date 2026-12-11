// Fixed expressions of several words (Ane, 10 Dec: Practice asked "través" in "a través del vidrio" as "bend, turn").
import { describe, expect, it } from 'vitest';
import { expressionAt, expressionInSentence, parseExpressions } from '../src/phrases/expressions';

const spanish = parseExpressions('a través de\tacross\nsin embargo\thowever\nde repente\tsuddenly\na través\tthrough\n');

describe('the expression a word is read inside', () => {
  it('is the longest that holds it, a word joined with an article counting as its two words', () => {
    const words = ['murmuró', 'Harry', 'a', 'través', 'del', 'vidrio'];
    expect(expressionAt(words, 3, 'es', spanish)).toEqual({ text: 'a través de', definition: 'across', first: 2, last: 4 });
    expect(expressionAt(words, 4, 'es', spanish)?.text).toBe('a través de');
    expect(expressionAt(words, 5, 'es', spanish)).toBeNull();
  });

  it('is found whatever the capitals', () => {
    expect(expressionAt(['Sin', 'embargo', 'vino'], 0, 'es', spanish)?.definition).toBe('however');
  });

  it('is none for a word outside every one', () => {
    expect(expressionAt(['el', 'través', 'del', 'barco'], 1, 'es', spanish)).toBeNull();
  });
});

describe('the file of expressions', () => {
  it('is read as expression and definition, one a line', () => {
    expect(parseExpressions('a veces\tsometimes\n\nbad line\n').get('a veces')).toBe('sometimes');
    expect(parseExpressions('a veces\tsometimes\n').size).toBe(1);
  });
});

describe('in a Practice card\'s sentence', () => {
  it('finds the card\'s word inside its expression, once the language\'s file is read', async () => {
    const { loadExpressions } = await import('../src/phrases/expressions');
    await loadExpressions('es');
    const found = expressionInSentence('—Lo sé —murmuró Harry a través del vidrio, aunque no estaba seguro.', 'través', 'es', (key) => key === 'través');
    expect(found?.text).toBe('a través de');
    expect(expressionInSentence('Harry miró a, través del vidrio.', 'través', 'es', (key) => key === 'través')).toBeNull();
  });
});

describe('Practice\'s definition for a word inside an expression', () => {
  it('is the expression\'s, named with it ("a través de: across")', async () => {
    const { entryForSentence } = await import('../src/app/sentence-help');
    const traves = { word: 'través', phonetic: '', definitions: [{ partOfSpeech: 'Noun', text: '(uncommon) bend, turn' }] };
    const entry = await entryForSentence(traves, 'murmuró Harry a través del vidrio.', 'es', (key) => key === 'través');
    expect(entry.definitions[0]?.text).toMatch(/^a través de: /);
    expect(entry.definitions[1]?.text).toBe('(uncommon) bend, turn');
  });
});

describe('Norwegian expressions in any form of their first word (Ane, 11 Dec 2026: "slår til" was not outlined)', () => {
  const norwegian = new Map([
    ['slå til', 'to slam, strike'],
    ['be om', 'to ask for'],
    ['ikke lenger', 'no longer, not anymore'],
  ]);
  const formOf = (word: string) => ({ slår: 'slå', ba: 'be', fikk: 'få' })[word] ?? word;

  it('finds a verb expression with its verb in another form', () => {
    expect(expressionAt(['Løven', 'slår', 'til'], 1, 'nb', norwegian, formOf)?.text).toBe('slå til');
    expect(expressionAt(['Flodhest', 'ba', 'om', 'unnskyldning'], 2, 'nb', norwegian, formOf)?.text).toBe('be om');
    expect(expressionAt(['han', 'ikke', 'lenger', 'fikk', 'plass'], 2, 'nb', norwegian, formOf)?.definition).toBe('no longer, not anymore');
  });

  it('does not in Spanish, where a verb and the word after it are mostly their own words', () => {
    const spanish = new Map([['ir de', 'to be about']]);
    expect(expressionAt(['se', 'fue', 'de', 'su', 'casa'], 1, 'es', spanish, () => 'ir')).toBeNull();
  });
});
