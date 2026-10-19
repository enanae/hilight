/**
 * Regressions: the definition popup can always be closed and survives the
 * end of the press that opened it, and a level change keeps the word's
 * other classes (the review focus ring) and repaints the page in one pass.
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
import { vocabulary } from '../../src/vocabulary.js';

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

  it('stays open when a long press that opened it ends late', async () => {
    const span = wordSpan();
    showWordDefinition(span);
    await later(450);
    span.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    span.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await later(0);
    expect(document.querySelector('.hl-popup')).not.toBeNull();

    await later(450);
    for (const type of ['mousedown', 'mouseup', 'click']) document.body.dispatchEvent(new MouseEvent(type, { bubbles: true }));
    await later(0);
    expect(document.querySelector('.hl-popup')).toBeNull();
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

  it('repaints many words in one pass over the page', async () => {
    const words = Array.from({ length: 50 }, (_, i) => `w${i}`);
    document.body.innerHTML = words
      .map(w => `<span class="hl-word hl-unknown" data-word="${w}" data-level="0" data-language="en">${w}</span>`)
      .join(' ');
    const scans = vi.spyOn(document, 'querySelectorAll');
    await vocabulary.setMany('en', words.map(word => ({ word, level: 2 })));
    const scanCount = scans.mock.calls.length;
    scans.mockRestore();
    expect(scanCount).toBe(1);
    expect(document.querySelectorAll('.hl-word.hl-known')).toHaveLength(50);
  });
});
