/** @vitest-environment jsdom */
// RT3: a warm-up with nothing to practise says why, in words that agree with the line above it, and offers the reader's other words.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { findDialog } from './find-dialog';
import { PracticeView } from '../src/app/components/PracticeView';
import { language, levels, modal } from '../src/app/state';
import { nextChapter, type PagesAhead } from '../src/app/warm-up';
import { DEFAULT_LEVELS } from '../src/levels/config';
import type { Book } from '../src/types';
import { vocabulary } from '../src/vocab/vocabulary';

const ahead = vi.hoisted(() => ({ current: null as PagesAhead | null }));

vi.mock('../src/app/warm-up', async (actual) => ({
  ...(await actual<typeof import('../src/app/warm-up')>()),
  pagesAheadNow: async () => ahead.current,
}));
vi.mock('../src/sound/feedback', () => ({ answerShown: vi.fn(), practiceAnswered: vi.fn(), practiceRoundDone: vi.fn(), holdTook: vi.fn() }));
vi.mock('../src/dictionary/lookup', () => ({ lookupWord: vi.fn(), fetchLemmas: vi.fn(async () => new Map()) }));
vi.mock('../src/app/actions', async () => {
  const { signal } = await import('@preact/signals');
  return {
    reader: { book: signal(null), sectionIndex: signal(0), busy: signal(false), counts: signal({ 0: 0, 1: 0, 2: 0 }), partLabel: signal(null), rtl: signal(false), mount: vi.fn(() => () => {}), firstStop: vi.fn(() => null), goTo: vi.fn(async () => {}) },
    chunkSource: { patterns: () => null, subscribe: () => () => {} },
    changeLanguage: vi.fn(async () => {}),
    retryDefinition: vi.fn(),
    pressedWordRect: () => null,
    pressedSentenceRect: () => null,
    pressedWordSpan: () => null,
    pressedWordScroller: () => null,
  };
});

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

async function openWarmUp(): Promise<void> {
  render(<PracticeView now={() => NOW} sentenceFor={() => null} />);
  await findDialog('Practice');
  await act(async () => {});
  await act(() => void fireEvent.click(screen.getByRole('button', { name: /^Warm up for the next pages/ })));
}

describe('a warm-up with nothing to practise (RT3)', () => {
  it('says none of the saved words are on those pages, and offers any of my words', async () => {
    await vocabulary.set('es', ['rabo', 'regalo'].map((word) => ({ word, level: 1 as const })));
    ahead.current = await nextChapter(book('Otro sombrero.'), 'es', 0);
    await openWarmUp();
    expect(screen.getByRole('status').textContent).toContain('None of your saved words are on those pages yet');
    expect(screen.queryByText(/You know every saved word/)).toBeNull();
    await act(() => void fireEvent.click(screen.getByRole('button', { name: 'Practise any of my Spanish words' })));
    expect(screen.getByRole('button', { name: /^Any of my Spanish words/ }).getAttribute('aria-pressed')).toBe('true');
    expect((screen.getByRole('button', { name: /^Start with/ }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('starts when saved words are on those pages', async () => {
    await vocabulary.set('es', ['rabo', 'regalo'].map((word) => ({ word, level: 1 as const })));
    ahead.current = await nextChapter(book('El rabo y el regalo.'), 'es', 0);
    await openWarmUp();
    expect((screen.getByRole('button', { name: /^Warm up with/ }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryByRole('button', { name: 'Practise any of my Spanish words' })).toBeNull();
  });
});
