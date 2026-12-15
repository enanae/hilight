// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { definitionPieces, markWords } from '../src/app/book-pieces';

describe('definitionPieces: the book words in a definition line', () => {
  it("marks a compound's parts, not their English (Voksbarna)", () => {
    expect(definitionPieces('voks wax + barn child', 'Voksbarna')).toEqual([
      { text: 'voks', book: true },
      { text: ' wax + ' },
      { text: 'barn', book: true },
      { text: ' child' },
    ]);
  });

  it('keeps several words of English after a part', () => {
    expect(definitionPieces('krig war, armed conflict + akademi academy', 'krigsakademiet')).toEqual([
      { text: 'krig', book: true },
      { text: ' war, armed conflict + ' },
      { text: 'akademi', book: true },
      { text: ' academy' },
    ]);
  });

  it("marks a part's or an expression's name before the colon", () => {
    expect(definitionPieces('krig: war', 'krigsakademiet')).toEqual([{ text: 'krig', book: true }, { text: ': war' }]);
    expect(definitionPieces('a través de: across', 'través')).toEqual([{ text: 'a través de', book: true }, { text: ': across' }]);
    expect(definitionPieces('Angst haben: to be afraid', 'Angst')).toEqual([{ text: 'Angst haben', book: true }, { text: ': to be afraid' }]);
  });

  it('leaves English alone', () => {
    expect(definitionPieces('house, home', 'casa')).toEqual([{ text: 'house, home' }]);
    expect(definitionPieces('Used with a: to', 'a')).toEqual([{ text: 'Used with a: to' }]);
    expect(definitionPieces('salt + pepper', 'casa')).toEqual([{ text: 'salt + pepper' }]);
    expect(definitionPieces('ratio: a proportion', 'casa')).toEqual([{ text: 'ratio: a proportion' }]);
  });
});

describe('markWords: book words named inside app text', () => {
  it('marks whole words only', () => {
    expect(markWords('Now looked up as casa', ['casa'])).toEqual([{ text: 'Now looked up as ' }, { text: 'casa', book: true }]);
    expect(markWords(' is the yo form of bajar, in the present', ['bajar'])).toEqual([
      { text: ' is the yo form of ' },
      { text: 'bajar', book: true },
      { text: ', in the present' },
    ]);
    expect(markWords('casamento', ['casa'])).toEqual([{ text: 'casamento' }]);
    expect(markWords('verb · fare', [])).toEqual([{ text: 'verb · fare' }]);
  });
});
