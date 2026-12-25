import { describe, expect, it } from 'vitest';
import { datedLook } from '../src/anki/collection';
import { datedCards } from '../src/anki/kept-cards';
import type { AnkiCard, AnkiFields } from '../src/anki/package';

const fields = (over: Partial<AnkiFields> = {}): AnkiFields => ({ word: 'casa', reading: '', definition: 'house', sentence: 'La <b>casa</b>.', note: '', book: 'Uno', ...over });
const again = (last: AnkiFields, now: AnkiFields): AnkiCard => datedCards([{ guid: 'a', fields: now }], new Map([['a', { guid: 'a', fields: last, changed: 1000 }]]), 5000)[0]!;

describe('a card exported again', () => {
  it('has today’s date when it is new', () => {
    expect(datedCards([{ guid: 'a', fields: fields() }], new Map(), 5000)).toEqual([{ guid: 'a', fields: fields(), changed: 5000 }]);
  });

  it('keeps its date when nothing on it changed, so that Anki keeps what the reader wrote on it', () => {
    expect(again(fields(), fields()).changed).toBe(1000);
  });

  it.each([{ definition: 'home' }, { note: 'mine' }])('has today’s date when %o is new', (change) => {
    expect(again(fields(), fields(change))).toEqual({ guid: 'a', fields: fields(change), changed: 5000 });
  });

  it('keeps its first sentence and that sentence’s book after another lookup', () => {
    expect(again(fields(), fields({ sentence: 'Otra <b>casa</b>.', book: 'Dos' }))).toEqual({ guid: 'a', fields: fields(), changed: 1000 });
  });

  it('gains a sentence where it had none', () => {
    expect(again(fields({ sentence: '', book: '' }), fields())).toEqual({ guid: 'a', fields: fields(), changed: 5000 });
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
