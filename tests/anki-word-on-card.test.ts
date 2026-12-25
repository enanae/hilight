// The word on a card, as people write it on cards of many kinds (33 shared decks were read by eye, 25 Dec 2026).
import { describe, expect, it } from 'vitest';
import type { AnkiNote } from '../src/anki/read-package';
import { boldWord, firstExpression, plainText } from '../src/anki/field-text';
import { wordOnCard } from '../src/anki/word-on-card';
import { guessWordField, scoreFields } from '../src/anki/word-field';

const anyWord = () => true;

describe('the text of a field', () => {
  it.each([
    ['<div>casa</div><div>house</div>', 'casa\nhouse'],
    ['casa&nbsp;&amp; <i>hogar</i>[sound:casa.mp3]', 'casa & hogar'],
    ['<ruby>食<rt>た</rt></ruby>べる', '食べる'],
    ['La {{c1::casa::house}} es grande', 'La casa es grande'],
    ['&#39;s ochtends &#x263a;', "'s ochtends ☺"],
    ['<style>.a{}</style><img src="a.png">', ''],
  ])('%s', (html, text) => expect(plainText(html)).toBe(text));
});

describe('the word a card teaches', () => {
  it.each([
    ['de', 'der Hund, -e', 'Hund'],
    ['de', 'sich freuen (auf + Akk.)', 'freuen'],
    ['de', 'auf·geben', 'aufgeben'],
    ['es', '¡hola!', 'hola'],
    ['es', 'casa / hogar', 'casa'],
    ['fr', "l'école", 'école'],
    ['fr', 'se lever', 'lever'],
    ['en', 'to run (ran, run)', 'run'],
    ['ja', '食[た]べる', '食べる'],
    ['ko', '을/를 끝내다', '끝내다'],
    ['zh', '〜的', '的'],
    ['it', 'bank¹', 'bank'],
    ['es', '', ''],
  ])('%s: %s', (language, text, word) => expect(firstExpression(text, language)).toBe(word));

  it('is the one in bold in a sentence', () => {
    expect(boldWord('La <b>casa</b> es grande.')).toBe('casa');
    expect(boldWord('<b>casa</b>')).toBeNull();
    expect(boldWord('<b>La</b> casa <b>es</b> grande')).toBeNull();
  });

  it('is saved as the reading page saves it', () => {
    expect(wordOnCard('la <b>casa</b>', 'es', anyWord)).toMatchObject({ kind: 'word', word: 'casa' });
    expect(wordOnCard('1. casa', 'es', anyWord)).toMatchObject({ kind: 'word', word: 'casa' });
    expect(wordOnCard('der Hund', 'de', anyWord)).toMatchObject({ kind: 'word', word: 'hund', shown: 'Hund' });
    expect(wordOnCard('¿Dónde está?', 'es', anyWord)).toEqual({ kind: 'several', shown: 'Dónde está' });
    expect(wordOnCard('1999 [sound:x.mp3]', 'es', anyWord)).toEqual({ kind: 'none' });
  });
});

describe('the field that holds the word', () => {
  const spanish = new Set(['casa', 'perro', 'agua', 'sol']);
  const cards = [['house', 'casa', 'noun'], ['dog', 'perro', 'noun'], ['water', 'agua', 'noun'], ['sun', 'sol', 'noun']].map((fields): AnkiNote => ({ guid: '', kind: 1, fields, days: 0, studied: false, deck: '', tags: [], changed: 0 }));
  const scores = (isWord: (word: string) => boolean) => scoreFields(3, cards, 'es', isWord);

  it('has the most different words of the language', () => {
    expect(guessWordField(scores((word) => spanish.has(word)))).toEqual({ field: 1, share: 1 });
  });

  it('is the first one where nothing tells them apart, and never one that says the same on every card', () => {
    expect(guessWordField(scores(anyWord))?.field).toBe(0);
    expect(scores(anyWord)[2]!.share).toBe(0.25);
  });

  it('is none where few cards give a word', () => expect(guessWordField(scores(() => false))).toBeNull());
});
