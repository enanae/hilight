import { afterEach, describe, expect, it } from 'vitest';
import { briefly, leadsToNextWord, mainSense, markedPhraseHere } from '../src/app/marked-phrase';
import type { SavedPhrase } from '../src/phrases/db';
import { stretchAround } from '../src/text/examples';
import { markedPieces } from '../src/translate/marked';

/** A paragraph as the page has it, each word in its span. */
function paragraph(text: string): HTMLElement[] {
  document.body.innerHTML = `<p>${text.replace(/[\p{L}\p{N}]+/gu, (word) => `<span class="hl-word" data-word="${word.toLowerCase()}">${word}</span>`)}</p>`;
  return [...document.querySelectorAll<HTMLElement>('.hl-word')];
}
const named = (spans: HTMLElement[], ...words: string[]) => spans.filter((span) => words.includes(span.textContent!));
const marked = (pieces: readonly { text: string; own: boolean }[]) => pieces.map(({ text, own }) => (own ? `[${text}]` : text)).join('');

afterEach(() => (document.body.innerHTML = ''));

describe('a marked phrase as its panel shows it', () => {
  it('is followed by the word it leads to, with its whole sentence', () => {
    const spans = paragraph('Hola. A mí me gusta leer, mucho. Adiós.');
    const phrase = markedPhraseHere(named(spans, 'me', 'gusta'), [], true, 'es')!;
    expect(marked(phrase.line)).toBe('[me gusta] leer');
    expect(marked(phrase.sentence)).toBe('A mí [me gusta] leer, mucho.');
    expect(phrase.words.map(({ printed, own }) => [printed, own])).toEqual([['me', true], ['gusta', true], ['leer', false]]);
  });

  it('ends where the reader ended it, and before a comma', () => {
    const spans = paragraph('Me gusta leer, mucho.');
    expect(marked(markedPhraseHere(named(spans, 'Me', 'gusta'), [], false, 'es')!.line)).toBe('[Me gusta]');
    expect(marked(markedPhraseHere(named(spans, 'gusta', 'leer'), [], true, 'es')!.line)).toBe('[gusta leer]');
  });

  it('has the words between its own, and no next word then', () => {
    const spans = paragraph('No quiero ni pan ni agua fresca hoy.');
    const phrase = markedPhraseHere(named(spans, 'ni'), [], true, 'es')!;
    expect(marked(phrase.line)).toBe('[ni] pan [ni]');
  });

  it('starts at the word the pattern takes in before its own', () => {
    const spans = paragraph('밖으로 나가고 싶었어요.');
    const phrase = markedPhraseHere(named(spans, '싶었어요'), named(spans, '나가고', '싶었어요'), true, 'ko')!;
    expect(marked(phrase.line)).toBe('나가고 [싶었어요]');
  });

  it('is none where the words are no longer on the page', () => {
    expect(markedPhraseHere([], [], true, 'es')).toBeNull();
  });
});

describe('a definition cut for the panel', () => {
  it('is a pattern\'s first sense, without its example', () => {
    expect(mainSense('too …, so … (!)')).toBe('too …, so …');
    expect(mainSense('start to, begin to (empezó a llover: it started to rain); other')).toBe('start to, begin to');
  });

  it('is one sense under a word, or two short ones', () => {
    expect(briefly('to look after, take care of [with de]')).toBe('to look after');
    expect(briefly('his, her, its')).toBe('his, her');
    expect(briefly('(do) again')).toBe('(do) again');
    expect(briefly('')).toBe('');
  });

  it('leads to the next word only where the dictionary gave it', () => {
    const row = { language: 'es', text: 'me gusta', words: ['me', 'gusta'] } as SavedPhrase;
    expect(leadsToNextWord({ ...row, definition: { from: 'dictionary', text: 'like' } } as SavedPhrase)).toBe(true);
    expect(leadsToNextWord(row)).toBe(false);
  });
});

describe('a sentence read for its phrase', () => {
  it('has each of the phrase\'s words in the tag, and signs written out', () => {
    expect(markedPieces([{ text: 'ni', own: true }, { text: ' <pan> ', own: false }, { text: 'ni', own: true }])).toBe('<b>ni</b> &lt;pan&gt; <b>ni</b>');
  });

  it('is cut around the phrase between words', () => {
    const text = 'one two three four five six seven eight nine ten';
    const at = text.indexOf('five');
    const { start, end } = stretchAround(text, at, at + 4, 24, true);
    expect(text.slice(start, end)).toContain('five');
    expect(end - start).toBeLessThanOrEqual(24);
    expect(text.slice(start, end).trim().split(' ').every((word) => text.split(' ').includes(word))).toBe(true);
    expect(stretchAround(text, 0, 3, 100, true)).toEqual({ start: 0, end: text.length });
  });
});
