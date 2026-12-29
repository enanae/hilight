/** @vitest-environment jsdom */
// GP1 (after RT3): a warm-up with nothing to practise is not offered; any of the reader's words is chosen instead.
import { act, cleanup, render, screen } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { findDialog } from './find-dialog';
import { PracticeView } from '../src/app/components/PracticeView';
import { language, levels, modal } from '../src/app/state';
import { nextChapter, type PagesAhead } from '../src/app/warm-up';
import { DEFAULT_LEVELS } from '../src/levels/config';
import type { Book } from '../src/types';
import { loadPractice } from '../src/practice/store';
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
});

afterEach(async () => {
  cleanup();
  modal.value = null;
  ahead.current = null;
  await vocabulary.set('es', vocabulary.saved('es').map(({ word }) => ({ word, level: 0 })));
  localStorage.clear();
});

async function openPractice(): Promise<void> {
  render(<PracticeView now={() => NOW} sentenceFor={() => null} />);
  await findDialog('Practice');
  await act(async () => {});
}

describe('a warm-up with nothing to practise (GP1)', () => {
  it('is not offered: any of my words is chosen, ready to start', async () => {
    await vocabulary.set('es', ['rabo', 'regalo'].map((word) => ({ word, level: 1 as const })));
    ahead.current = await nextChapter(book('Otro sombrero.'), 'es', 0);
    await openPractice();
    expect(screen.queryByRole('button', { name: /^Warm up for the next pages/ })).toBeNull();
    expect(screen.getByRole('button', { name: /^Words not practised yet/ }).getAttribute('aria-pressed')).toBe('true');
    expect((screen.getByRole('button', { name: /^Start with/ }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('is offered and chosen when at least 3 saved words are on those pages, with the same How many row as any source (R21 D)', async () => {
    await vocabulary.set('es', ['rabo', 'regalo', 'ratón'].map((word) => ({ word, level: 1 as const })));
    ahead.current = await nextChapter(book('El rabo, el regalo y el ratón.'), 'es', 0);
    await openPractice();
    expect(screen.getByRole('button', { name: /^Warm up for the next pages/ }).getAttribute('aria-pressed')).toBe('true');
    const cells = [...screen.getByRole('group', { name: 'How many words?' }).querySelectorAll('button')];
    expect(cells.map((b) => b.textContent)).toEqual(['5', '12', '20', 'All']);
    expect((screen.getByRole('button', { name: 'Warm up with 3 words' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('is offered but not chosen first with fewer than 3 words, as at the chapter end (first-hour walk)', async () => {
    await vocabulary.set('es', ['rabo', 'regalo'].map((word) => ({ word, level: 1 as const })));
    ahead.current = await nextChapter(book('El rabo y el regalo.'), 'es', 0);
    await openPractice();
    expect(screen.getByRole('button', { name: /^Warm up for the next pages/ }).getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByRole('button', { name: /^Words not practised yet/ }).getAttribute('aria-pressed')).toBe('true');
  });
});
