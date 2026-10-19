/**
 * Regressions: leaving review mode ends the session, and example
 * sentences are found in scripts without spaces and are not one-word
 * fragments.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { state, resetState } from '../../src/app-state.js';
import { enterReviewMode, exitReviewMode, isReviewMode, resumeOnNextSection, resumeIfPending } from '../../src/review-mode.js';
import { findWordContexts } from '../../src/epub-reader.js';

Element.prototype.scrollIntoView = () => {};

beforeEach(() => {
  resetState();
});

function pageWithWords(...words) {
  document.body.innerHTML = words
    .map(w => `<span class="hl-word hl-unknown" data-word="${w}" data-level="0" data-language="en">${w}</span>`)
    .join(' ');
  return document;
}

describe('review session', () => {
  it('does not come back after it was left with a resume pending', () => {
    enterReviewMode(pageWithWords('alpha', 'beta'));
    resumeOnNextSection('backward');
    exitReviewMode();
    resumeIfPending(pageWithWords('gamma', 'delta'));
    expect(isReviewMode()).toBe(false);
  });
});

function bookWithParagraphs(...paragraphs) {
  const doc = document.implementation.createHTMLDocument('section');
  doc.body.innerHTML = paragraphs.map(p => `<p>${p}</p>`).join('');
  const section = {
    load: vi.fn(async () => { section.document = doc; return doc.documentElement; }),
    unload: vi.fn(),
  };
  return {
    key: () => 'book',
    load: vi.fn(),
    spine: { items: [{ index: 0 }], get: () => section },
  };
}

describe('example sentences', () => {
  it('finds a Chinese word inside a sentence', async () => {
    state.currentLanguage = 'zh';
    state.currentBook = bookWithParagraphs('我们每天学习中文。他也喜欢学习新的东西。');
    const contexts = await findWordContexts('学习');
    expect(contexts.length).toBeGreaterThan(0);
    expect(contexts[0].text).toContain('学习');
  });

  it('finds a Thai word inside a sentence', async () => {
    state.currentLanguage = 'th';
    state.currentBook = bookWithParagraphs('ฉันชอบอ่านหนังสือทุกวันในตอนเช้า');
    const contexts = await findWordContexts('อ่าน');
    expect(contexts.length).toBeGreaterThan(0);
  });

  it('still finds an English word as a whole word only', async () => {
    state.currentLanguage = 'en';
    state.currentBook = bookWithParagraphs('Once upon a time there was a word. The word was on the page.');
    const contexts = await findWordContexts('on');
    expect(contexts.map(c => c.text)).toEqual(['The word was on the page.']);
  });

  it('skips a one-word fragment', async () => {
    state.currentLanguage = 'en';
    state.currentBook = bookWithParagraphs('Once. Once upon a time there was a word.');
    const contexts = await findWordContexts('once');
    expect(contexts.map(c => c.text)).toEqual(['Once upon a time there was a word.']);
  });
});
