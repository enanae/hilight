// @vitest-environment node
// The word list's keys on a computer (story W2).
import { describe, expect, it } from 'vitest';
import { listKeyAction, type ListView } from '../src/app/components/vocab/list-keys';

const list: ListView = { rows: ['casa', 'gato', 'perro'], focused: null, peeked: null, entry: false };

describe('listKeyAction', () => {
  it('moves down from the open sentence, or to the first row when none is open', () => {
    expect(listKeyAction('ArrowDown', null, list)).toEqual({ kind: 'focus', key: 'casa' });
    expect(listKeyAction('ArrowDown', null, { ...list, peeked: 'gato' })).toEqual({ kind: 'focus', key: 'perro' });
  });

  it('moves up, and stops at either end', () => {
    expect(listKeyAction('ArrowUp', null, { ...list, focused: 'gato' })).toEqual({ kind: 'focus', key: 'casa' });
    expect(listKeyAction('ArrowUp', null, { ...list, focused: 'casa' })).toEqual({ kind: 'focus', key: 'casa' });
    expect(listKeyAction('ArrowDown', null, { ...list, focused: 'perro' })).toEqual({ kind: 'focus', key: 'perro' });
  });

  it('opens the sentence with Enter, then the entry', () => {
    expect(listKeyAction('Enter', null, { ...list, focused: 'gato' })).toEqual({ kind: 'peek', key: 'gato' });
    expect(listKeyAction('Enter', null, { ...list, focused: 'gato', peeked: 'gato' })).toEqual({ kind: 'entry', key: 'gato' });
  });

  it('goes back one step with Escape, then closes', () => {
    expect(listKeyAction('Escape', null, { ...list, entry: true, peeked: 'gato' })).toEqual({ kind: 'back' });
    expect(listKeyAction('Escape', null, { ...list, peeked: 'gato' })).toEqual({ kind: 'close-peek' });
    expect(listKeyAction('Escape', null, list)).toEqual({ kind: 'close' });
  });

  it('closes at once when the sentence open is the one the list opened on', () => {
    expect(listKeyAction('Escape', null, { ...list, peeked: 'gato', peekedByReader: false })).toEqual({ kind: 'close' });
  });

  it('sets the level of the word in focus, or of the entry shown', () => {
    expect(listKeyAction('2', 2, { ...list, focused: 'gato' })).toEqual({ kind: 'level', key: 'gato', index: 1 });
    expect(listKeyAction('1', 1, { ...list, peeked: 'perro' })).toEqual({ kind: 'level', key: 'perro', index: 0 });
    expect(listKeyAction('3', 3, { ...list, entry: true })).toEqual({ kind: 'level', key: null, index: 2 });
    expect(listKeyAction('1', 1, list)).toBeNull();
  });

  it('goes to the search with /, but not from an entry', () => {
    expect(listKeyAction('/', null, list)).toEqual({ kind: 'search' });
    expect(listKeyAction('/', null, { ...list, entry: true })).toBeNull();
  });

  it('leaves other keys to the page', () => {
    expect(listKeyAction('j', null, list)).toBeNull();
    expect(listKeyAction('Enter', null, list)).toBeNull();
  });
});
