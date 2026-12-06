import { describe, expect, it } from 'vitest';
import { tokenizeBlock } from '../src/text/book-text';
import { wordsOf } from '../src/text/tokenizer';

const words = (text: string, language: string) => tokenizeBlock(text, language).filter((t) => t.isWord).map((t) => t.text);

describe('tokenizeBlock: only the book’s own words', () => {
  it('keeps every token, so that places in the block stay places in the text', () => {
    const text = 'Visto en https://creativecommons.org/licenses/by/4.0 por S. M. el rey [A].';
    expect(tokenizeBlock(text, 'es').map((t) => t.text).join('')).toBe(text);
  });

  it('leaves out a block in another language', () => {
    expect(words('Produced by the volunteers of Project Gutenberg, with thanks to all of them.', 'fr')).toEqual([]);
    expect(words('This eBook is for the use of anyone anywhere.', 'ja')).toEqual([]);
  });

  it('leaves out the pieces of web and e-mail addresses, not the words around them', () => {
    expect(words('Licencia: https://creativecommons.org/licenses/by/4.0 para todos', 'es')).toEqual(['Licencia', 'para', 'todos']);
    expect(words('Escribe a info@storybooks.org o visita www.africanstorybook.org hoy', 'es')).toEqual(['Escribe', 'a', 'o', 'visita', 'hoy']);
  });

  it('leaves out initials but keeps a one-letter word at a sentence’s end', () => {
    expect(words('Pero S. M. no dijo nada', 'es')).toEqual(['Pero', 'no', 'dijo', 'nada']);
    expect(words('No sé qué hacer y a quién ir a.', 'es')).toContain('a');
  });

  it('leaves out a chapter number in Roman numerals, and keeps the word "I" (R18)', () => {
    expect(words('Capítulo II: El río', 'es')).toEqual(['Capítulo', 'El', 'río']);
    expect(words('PART XIV', 'en')).toEqual(['PART']);
    expect(words('Then I went', 'en')).toEqual(['Then', 'I', 'went']);
  });

  it('leaves out footnote marks in brackets and runs of dashes', () => {
    expect(words('El rey[A] llegó [B] tarde', 'es')).toEqual(['El', 'rey', 'llegó', 'tarde']);
    expect(words('そしてーー彼は', 'ja')).not.toContain('ーー');
  });
});

describe('words stuck to numbers or markup', () => {
  it('splits a page number or underscores off a word', () => {
    expect(wordsOf('111ombrello e _amen_', 'it')).toEqual(['ombrello', 'e', 'amen']);
  });

  it('keeps an ordinal whole', () => {
    expect(wordsOf('the 3rd and the 2nd', 'en')).toEqual(['the', '3rd', 'and', 'the', '2nd']);
  });
});
