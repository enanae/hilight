import { beforeEach, describe, expect, it } from 'vitest';
import { cardUsed, definition, language, lastLooked } from '../src/app/state';

const anchor = { left: 0, top: 0, right: 10, bottom: 10, width: 10, height: 10, x: 0, y: 0 } as DOMRect;

beforeEach(() => {
  language.value = 'es';
  definition.value = null;
  lastLooked.value = null;
});

describe('a card opened only to show the first-click tip', () => {
  it('is not the word Vocabulary opens on', () => {
    definition.value = { word: 'ventana', anchor, openedBy: 'tip', result: null };
    expect(lastLooked.value).toBeNull();
  });

  it('becomes that word once the reader presses something on the card', () => {
    definition.value = { word: 'ventana', anchor, openedBy: 'tip', result: null };
    cardUsed();
    expect(lastLooked.value).toEqual({ language: 'es', word: 'ventana' });
  });

  it('leaves a card the reader opened as before', () => {
    definition.value = { word: 'casa', anchor, result: null };
    expect(lastLooked.value).toEqual({ language: 'es', word: 'casa' });
    lastLooked.value = null;
    cardUsed();
    expect(lastLooked.value).toBeNull();
  });
});

describe('a card opened only to arrange the word panel', () => {
  it('is not the word Vocabulary opens on, whatever is pressed on it', () => {
    definition.value = { word: 'ventana', anchor, openedBy: 'arrange', result: null };
    cardUsed();
    expect(lastLooked.value).toBeNull();
  });
});
