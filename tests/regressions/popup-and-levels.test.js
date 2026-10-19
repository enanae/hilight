/**
 * Regressions: the definition popup can always be closed, and a level
 * change keeps the word's other classes (the review focus ring).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../src/vocab-store.js', () => ({
  setLevel: vi.fn(async () => {}),
  getLevels: vi.fn(async (_lang, words) => new Map(words.map(w => [w, 0]))),
  cacheDefinition: vi.fn(async () => {}),
}));

const pending = { resolve: null };
vi.mock('../../src/dictionary.js', () => ({
  lookupWord: vi.fn(() => new Promise(resolve => { pending.resolve = resolve; })),
  hasDictionary: vi.fn(() => true),
}));

import { showWordDefinition, isPopupActive, setWordLevel, dismissPopup, followLevelChanges } from '../../src/highlighter.js';

followLevelChanges(() => document);

function wordSpan(word = 'hello') {
  document.body.innerHTML = `<p><span class="hl-word hl-unknown" data-word="${word}" data-level="0" data-language="en">${word}</span></p>`;
  return document.querySelector('.hl-word');
}

const later = (ms) => new Promise(r => setTimeout(r, ms));

beforeEach(() => {
  dismissPopup(document);
  document.body.innerHTML = '';
});

describe('definition popup', () => {
  it('closes with its close button while the lookup is still waiting', async () => {
    showWordDefinition(wordSpan());
    await later(0);
    document.querySelector('.hl-popup-close').click();
    await later(0);
    expect(document.querySelector('.hl-popup')).toBeNull();
    expect(isPopupActive()).toBe(false);
  });

  it('keeps a close button after a definition arrives', async () => {
    showWordDefinition(wordSpan());
    await later(0);
    pending.resolve({ word: 'hello', phonetic: '', definitions: [{ partOfSpeech: 'noun', definition: 'a greeting' }] });
    await later(0);
    expect(document.querySelector('.hl-popup .hl-popup-close')).not.toBeNull();
  });

  it('closes with a click outside while the lookup is still waiting', async () => {
    showWordDefinition(wordSpan());
    await later(450);
    document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await later(0);
    expect(document.querySelector('.hl-popup')).toBeNull();
    expect(isPopupActive()).toBe(false);
  });
});

describe('level change', () => {
  it('keeps the review focus ring on the word', async () => {
    const span = wordSpan();
    span.classList.add('hl-focused');
    await setWordLevel(span, 1);
    expect(span.classList.contains('hl-focused')).toBe(true);
    expect(span.classList.contains('hl-learning')).toBe(true);
    expect(span.classList.contains('hl-unknown')).toBe(false);
  });
});
