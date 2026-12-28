/**
 * Practice's options for small grammar words saved as words (break test, 18 Dec 2026). Every definition here is the
 * one a reader really gets: HiLight's own grammar senses (src/dictionary/grammar-senses/) or the downloadable
 * dictionary's (public/dictionaries/), as the scan in practice-grammar-words.test.ts found them.
 */
import { describe, expect, it } from 'vitest';
import { threeChoices } from '../src/practice/choices';
import { pickFair } from '../src/practice/choose';
import { ofClass, sharesMeaning } from '../src/practice/word-class';

const particles = (...texts: string[]) => texts.map((text) => ({ text, wordClass: 'particle' }));

describe('Recognise: a wrong meaning is never also right for a grammar word', () => {
  it('leaves out a meaning that lists the same small word: in, at, the, this, and, to', () => {
    // Japanese に and で both say "in, at"; a reader who knows either is right picks both.
    expect(ofClass('particle', particles('in, at (where it happens)', 'to, toward', '(marks the object)'), ['in, at, on (a place or time)'])).toEqual(['to, toward', '(marks the object)']);
    // Spanish el "the" beside lo's "the (before an adjective)".
    expect(sharesMeaning('the', 'the (before an adjective)')).toBe(true);
    // Chinese 这 "this" beside 此 "this (formal)"; 和 "and" beside 而 "and, while".
    expect(sharesMeaning('this', 'this (formal)')).toBe(true);
    expect(sharesMeaning('and', 'and, while')).toBe(true);
    // Japanese へ "to, toward" beside まで "until, to, as far as".
    expect(sharesMeaning('to, toward', 'until, to, as far as')).toBe(true);
    // Japanese な "(softens: isn't it, I wonder)" beside ね "(asks for agreement: isn't it, right)".
    expect(sharesMeaning("(softens: isn't it, I wonder)", "(asks for agreement: isn't it, right)")).toBe(true);
    // Hindi हम "we" is also "I" in a sense the dictionary gives after a colon: "I: first-person personal pronoun".
    expect(sharesMeaning('I', 'I: first-person personal singular personal pronoun')).toBe(true);
    // German "in" (in, into) beside "an"'s other sense "on; in; at".
    expect(sharesMeaning('in, into', 'on; in; at')).toBe(true);
  });

  it('still tells apart meanings that share only a small word inside a longer one', () => {
    expect(sharesMeaning('in, at (where it happens)', 'to, toward')).toBe(false);
    expect(sharesMeaning('a large house', 'a large dog')).toBe(false);
    expect(sharesMeaning('to eat', 'to sleep')).toBe(false);
    expect(sharesMeaning('(marks the topic: as for)', '(marks the subject)')).toBe(false);
    expect(sharesMeaning('of, from', 'out of the way')).toBe(false);
  });
});

describe('Recognise: the right meaning does not stand out by its shape', () => {
  it('draws wrong meanings in brackets beside a right one in brackets, when there are some', () => {
    // Japanese は "(marks the topic: as for)": beside "in, at" and "also, too" only it was a description in brackets.
    const pool = ['also, too', 'in, at (where it happens)', 'from', 'but, although', '(marks the object)', '(makes a question)'];
    for (let shown = 0; shown < 3; shown++) {
      const choices = threeChoices('(marks the topic: as for)', pool, 'は', new Set(), shown)!;
      expect(choices.every((choice) => choice.startsWith('('))).toBe(true);
    }
  });

  it('offers no choices where the right one would be alone of its shape', () => {
    // English "the" "(points to a particular, known one)" among determiners that all translate: the card is Remember.
    expect(threeChoices('(points to a particular, known one)', ['this', 'that', 'some', 'every'], 'the')).toBeNull();
  });

  it('draws plain wrong meanings beside a plain right one, when there are some', () => {
    const pool = ['(marks the object)', '(makes a question)', '(marks the subject)', 'also, too', 'from'];
    for (let shown = 0; shown < 3; shown++) {
      const choices = threeChoices('in, at (where it happens)', pool, 'で', new Set(), shown)!;
      expect(choices.filter((choice) => /^\(.*\)$/u.test(choice))).toEqual([]);
    }
  });
});

describe('Choose: no other word whose own senses also fit the definition shown', () => {
  it('leaves out a word one of whose other senses is the meaning asked', () => {
    // German "in" (in, into): "am" is "at the, on the" first, but also "on; in; at", so "___ der Küche" fits both.
    const candidates = [
      { word: 'am', lemma: 'am', definition: 'at the, on the', senses: ['at the, on the', 'on, upon, at, in, against', 'on; in; at'] },
      { word: 'mit', lemma: 'mit', definition: 'with', senses: ['with', 'by (means of)'] },
      { word: 'ohne', lemma: 'ohne', definition: 'without', senses: ['without'] },
    ];
    expect(pickFair('in', 'in, into', candidates)?.map((option) => option.word)).toEqual(['mit', 'ohne']);
  });
});
