// Vocabulary by keyboard (src/app/components/VocabPanel.tsx, story W2): what each key does to the list and to the page
// of a word, and what the reader is told when a level could not be saved.
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VocabPanel } from '../src/app/components/VocabPanel';
import { language, lastLooked, panel, placedMessage, toasts, vocabFilter } from '../src/app/state';
import { fetchLemmas, lookupWord } from '../src/dictionary/lookup';
import { vocabulary } from '../src/vocab/vocabulary';

vi.mock('../src/dictionary/lookup', () => ({ lookupWord: vi.fn(), fetchLemmas: vi.fn() }));
vi.mock('../src/app/book-reader', async () => {
  const { signal } = await import('@preact/signals');
  return { reader: { book: signal(null), rtl: signal(false), sectionLengths: signal(null), sectionIndex: signal(0), position: () => null, screenSpan: () => null, placeInSection: () => 0, revealWord: vi.fn() } };
});
vi.mock('../src/app/mark-chapter', () => ({ markChapterKnown: vi.fn() }));
vi.mock('../src/app/open-word', () => ({ retryDefinition: vi.fn() }));

const search = () => screen.getByRole<HTMLInputElement>('searchbox');
const wordPage = () => document.querySelector('.vt-word');
const pressed = (key: string, on: Element = document.body) => act(() => void fireEvent.keyDown(on, { key, code: /^\d$/.test(key) ? `Digit${key}` : key }));
/** The word of the row the keys are on. */
const focusedWord = () => document.querySelector('.vb-row.kb .vb-row-word')?.textContent ?? null;

beforeEach(async () => {
  language.value = 'es';
  toasts.value = [];
  placedMessage.value = null;
  panel.value = null;
  vi.mocked(fetchLemmas).mockResolvedValue(new Map());
  vi.mocked(lookupWord).mockResolvedValue({ ok: false, reason: 'not-found' });
  await vocabulary.set('es', [{ word: 'casa', level: 1 }, { word: 'gato', level: 1 }, { word: 'perro', level: 2 }]);
  render(<VocabPanel />);
  await act(() => {
    panel.value = 'vocab';
  });
  fireEvent.click(screen.getByRole('button', { name: 'A to Z' }));
  await waitFor(() => expect(Array.from(document.querySelectorAll('.vb-row-word'), (el) => el.textContent)).toEqual(['casa', 'gato', 'perro']));
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vocabFilter.value = 'all';
  lastLooked.value = null;
});

describe('the keys of the word list', () => {
  it('↓ and ↑ go from row to row, and Enter opens the word', async () => {
    await pressed('ArrowDown');
    expect(focusedWord()).toBe('casa');
    await pressed('ArrowDown');
    await pressed('ArrowDown');
    await pressed('ArrowUp');
    expect(focusedWord()).toBe('gato');
    await pressed('Enter');
    await waitFor(() => expect(wordPage()).not.toBeNull());
    expect(lastLooked.value).toEqual({ language: 'es', word: 'gato' });
  });

  it('a number gives the row its level, and only once there is a row and a level with that number', async () => {
    await pressed('2');
    expect(vocabulary.level('es', 'casa')).toBe(1);
    await pressed('ArrowDown');
    await pressed('9');
    expect(vocabulary.level('es', 'casa')).toBe(1);
    await pressed('3');
    await waitFor(() => expect(vocabulary.level('es', 'casa')).toBe(2));
  });

  it('/ goes to the search; Escape there clears it, then leaves it, and only then closes Vocabulary', async () => {
    await pressed('/');
    expect(document.activeElement).toBe(search());
    await act(() => void fireEvent.input(search(), { target: { value: 'per' } }));
    await pressed('Escape', search());
    expect(search().value).toBe('');
    expect(document.activeElement).toBe(search());
    await pressed('Escape', search());
    expect(document.activeElement).not.toBe(search());
    expect(panel.value).toBe('vocab');
    await pressed('Escape');
    expect(panel.value).toBeNull();
  });
});

describe("the keys on a word's page", () => {
  beforeEach(async () => {
    await pressed('ArrowDown');
    await pressed('Enter');
    await waitFor(() => expect(wordPage()).not.toBeNull());
  });

  it('a number gives the word its level', async () => {
    await pressed('3');
    await waitFor(() => expect(vocabulary.level('es', 'casa')).toBe(2));
  });

  it('Escape goes back to the list, and Vocabulary stays open', async () => {
    await pressed('Escape');
    await waitFor(() => expect(wordPage()).toBeNull());
    expect(panel.value).toBe('vocab');
  });
});

describe('a level that could not be saved', () => {
  it('is said, and the row stays', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(vocabulary, 'set').mockRejectedValue(new Error('refused'));
    await pressed('ArrowDown');
    await pressed('3');
    await waitFor(() => expect(JSON.stringify([toasts.value, placedMessage.value])).toContain('Could not save that change'));
    expect(focusedWord()).toBe('casa');
  });
});
