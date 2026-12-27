/** @vitest-environment jsdom */
// FS7: the end of a session that isn't a warm-up shows the pages ahead before and after, when it practised words found there.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { findDialog } from './find-dialog';
import { PracticeView } from '../src/app/components/PracticeView';
import { language, levels, modal } from '../src/app/state';
import { nextChapter, type PagesAhead } from '../src/app/warm-up';
import { lookupWord } from '../src/dictionary/lookup';
import { loadWordTypes } from '../src/dictionary/word-types';
import { DEFAULT_LEVELS } from '../src/levels/config';
import { sessionSize } from '../src/practice/settings';
import { loadPractice } from '../src/practice/store';
import type { Book } from '../src/types';
import { vocabulary } from '../src/vocab/vocabulary';

const ahead = vi.hoisted(() => ({ current: null as PagesAhead | null }));

vi.mock('../src/app/warm-up', async (actual) => ({
  ...(await actual<typeof import('../src/app/warm-up')>()),
  pagesAheadNow: async () => ahead.current,
}));
vi.mock('../src/app/sound-feedback', () => ({ answerShown: vi.fn(), practiceAnswered: vi.fn(), practiceRoundDone: vi.fn(), holdTook: vi.fn() }));
vi.mock('../src/dictionary/lookup', () => ({ lookupWord: vi.fn(), fetchLemmas: vi.fn(async () => new Map()) }));
vi.mock('../src/app/book-reader', async () => {
  const { signal } = await import('@preact/signals');
  return {
    reader: { book: signal(null), sectionIndex: signal(0), busy: signal(false), counts: signal({ 0: 0, 1: 0, 2: 0 }), partLabel: signal(null), rtl: signal(false), mount: vi.fn(() => () => {}), firstStop: vi.fn(() => null), stepsStartAt: vi.fn(), goTo: vi.fn(async () => {}) },
    chunkSource: { patterns: () => null, subscribe: () => () => {} },
  };
});
vi.mock('../src/app/book-language', () => ({ changeLanguage: vi.fn(async () => {}) }));
vi.mock('../src/app/open-word', () => ({ retryDefinition: vi.fn() }));
vi.mock('../src/app/pressed-word', () => ({
  pressedWordRect: () => null,
  sentenceRect: () => null,
  pressedWordSpan: () => null,
  pressedWordScroller: () => null,
}));

const NOW = Date.UTC(2026, 10, 26, 9);

function book(text: string): Book {
  return {
    title: 'Ratón Pérez',
    author: '',
    language: 'es',
    toc: [{ label: 'Chapter III', location: { sectionIndex: 1, fragment: null }, children: [] }],
    sectionCount: 2,
    section: async () => ({ index: 1, html: '', css: '' }) as never,
    textBlocks: async (i: number) => (i === 1 ? [text] : ['Fin.']),
    resolve: () => null,
    close: () => {},
  };
}

beforeEach(async () => {
  await loadPractice();
  language.value = 'es';
  levels.value = DEFAULT_LEVELS;
  sessionSize.value = 5;
  vi.mocked(lookupWord).mockImplementation(async (_lang, word) => ({ ok: true, entry: { word, phonetic: '', definitions: [{ partOfSpeech: 'noun', text: `${word}-meaning` }] } }));
});

afterEach(async () => {
  cleanup();
  modal.value = null;
  ahead.current = null;
  await vocabulary.set('es', vocabulary.saved('es').map(({ word }) => ({ word, level: 0 })));
  localStorage.clear();
});

/** The session's lookups, and the sense fitting each card's sentence, take a few promise steps to settle once the word types are loaded. */
async function lookupsSettle(): Promise<void> {
  await loadWordTypes('es');
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
}

async function runAnyOfMyWords(): Promise<void> {
  render(<PracticeView now={() => NOW} sentenceFor={() => null} />);
  await findDialog('Practice');
  await act(async () => {});
  await act(() => void fireEvent.click(screen.getByRole('button', { name: /^Words not practised yet/ })));
  await act(() => void fireEvent.click(screen.getByRole('button', { name: /^Start with/ })));
  await lookupsSettle();
  for (let i = 0; i < 3; i++) {
    const right = `${document.querySelector('.practice-card .practice-word')!.textContent}-meaning`;
    await act(() => void fireEvent.click(screen.getByRole('button', { name: new RegExp(right) })));
    await act(() => void fireEvent.click(screen.getByRole('button', { name: /^Next/ })));
  }
}

describe('any of my words, with pages ahead (FS7)', () => {
  it('shows the next pages before and after, named, when it practised words found there', async () => {
    await vocabulary.set('es', ['rabo', 'regalo', 'bigote'].map((word) => ({ word, level: 1 as const })));
    ahead.current = await nextChapter(book('El rabo y el regalo.'), 'es', 0);
    await runAnyOfMyWords();
    expect(screen.getByText('Done for today')).toBeTruthy();
    // GT2: where, with the share before → now, then a key of two totals: Known alone, and with the Learning words got right.
    expect(document.querySelector('.practice-end-share-head')!.textContent).toMatch(/^Chapter III of \S.*\d+% → \d+%$/);
    const key = [...document.querySelectorAll('.known-share-key li')].map((line) => line.textContent);
    expect(key[0]).toMatch(/^Aa\d+% Known$/);
    expect(key[1]).toMatch(/^Aa\d+% if you count the Learning words you got right$/);
  });

  it('shows how many words are Known instead, when none of its words are there', async () => {
    await vocabulary.set('es', ['rabo', 'regalo', 'bigote'].map((word) => ({ word, level: 1 as const })));
    ahead.current = await nextChapter(book('Otro sombrero.'), 'es', 0);
    await runAnyOfMyWords();
    expect(document.querySelector('.practice-known-heading')!.textContent).toBe('Your words in Spanish');
    expect(document.querySelector('.practice-known-line')!.textContent).toBe('0 Known · 3 Learning');
  });
});
