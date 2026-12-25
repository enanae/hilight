import { describe, expect, it } from 'vitest';
import { datedLook } from '../src/anki/collection';
import { datedCards, FIRST_EXPORT, type LastCard } from '../src/anki/kept-cards';
import type { AnkiCard, AnkiFields } from '../src/anki/package';

const fields = (over: Partial<AnkiFields> = {}): AnkiFields => ({ word: 'casa', reading: '', definition: 'house', sentence: 'La <b>casa</b>.', note: '', book: 'Uno', ...over });
/** The date in the file of a change made at `time`: twenty years back, before any the reader makes in Anki. */
const inFile = (time: number) => time - 631_152_000_000;
const again = (last: AnkiFields, now: AnkiFields): AnkiCard => datedCards([{ guid: 'a', fields: now }], new Map([['a', { guid: 'a', fields: last, changed: 1000 }]]), 5000)[0]!;

describe('a card exported again', () => {
  it('has the first date when it is new here: Anki may have a card from another device, which it then keeps', () => {
    expect(datedCards([{ guid: 'a', fields: fields() }], new Map(), 5000)).toEqual([{ guid: 'a', fields: fields(), changed: FIRST_EXPORT }]);
    expect(FIRST_EXPORT).toBeLessThan(inFile(Date.UTC(2026, 11, 25)));
  });

  it('keeps its date when nothing on it changed, so that Anki keeps what the reader wrote on it', () => {
    expect(again(fields(), fields()).changed).toBe(1000);
  });

  it.each([{ definition: 'home' }, { note: 'mine' }])('has a later date when %o is new', (change) => {
    expect(again(fields(), fields(change))).toEqual({ guid: 'a', fields: fields(change), changed: inFile(5000) });
  });

  it('keeps its first sentence and that sentence’s book after another lookup', () => {
    expect(again(fields(), fields({ sentence: 'Otra <b>casa</b>.', book: 'Dos' }))).toEqual({ guid: 'a', fields: fields(), changed: 1000 });
  });

  it('gains a sentence where it had none', () => {
    expect(again(fields({ sentence: '', book: '' }), fields())).toEqual({ guid: 'a', fields: fields(), changed: inFile(5000) });
  });

  it('does not lose a definition this device no longer keeps, but does lose a note the reader deleted', () => {
    expect(again(fields(), fields({ definition: '' })).fields.definition).toBe('house');
    expect(again(fields({ note: 'old' }), fields()).fields.note).toBe('');
  });
});

describe('how the cards look', () => {
  it('has a date only once the front is changed, and keeps it until the next change', () => {
    const first = datedLook('word', undefined, 1000);
    expect(first).toEqual({ front: 'word', changed: 0 });
    const second = datedLook('sentence', first, 2000);
    expect(second).toEqual({ front: 'sentence', changed: 2000 });
    expect(datedLook('sentence', second, 3000)).toEqual(second);
  });
});

describe('a card imported from Anki', () => {
  const inAnki = fields({ definition: 'home, written in Anki', note: '' });
  const exported = (last: LastCard, now: AnkiFields, at = 5000) => datedCards([{ guid: 'a', fields: now }], new Map([['a', last]]), at)[0]!;
  const imported: LastCard = { guid: 'a', fields: inAnki, changed: 1000, seen: null };

  it('stays as it is in Anki when this device knows it otherwise, or knows less', () => {
    expect(exported(imported, fields({ sentence: '', book: '' }))).toMatchObject({ fields: inAnki, changed: 1000 });
  });

  it('takes what changes in HiLight after that, and nothing else', () => {
    const first = exported(imported, fields());
    expect(exported(first, fields({ note: 'mine' }), 6000)).toMatchObject({ fields: { ...inAnki, note: 'mine' }, changed: inFile(6000) });
    expect(exported(first, fields({ definition: 'a house' }), 6000)).toMatchObject({ fields: { definition: 'a house' }, changed: inFile(6000) });
  });

  it('does not take a definition found later for a changed one', () => {
    const first = exported(imported, fields({ definition: '' }));
    expect(exported(first, fields(), 6000)).toMatchObject({ fields: inAnki, changed: 1000 });
  });
});
