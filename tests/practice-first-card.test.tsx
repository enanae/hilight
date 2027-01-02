/** @vitest-environment jsdom */
// The first card of a session: got ready before Start is pressed, and never turned into another kind of card while it is read.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { findDialog } from './find-dialog';
import { PracticeView } from '../src/app/components/PracticeView';
import { language, levels, modal } from '../src/app/state';
import { lookupWord } from '../src/dictionary/lookup';
import { DEFAULT_LEVELS } from '../src/levels/config';
import { sessionSize } from '../src/practice/settings';
import { loadPractice } from '../src/practice/store';
import type { LookupResult } from '../src/types';
import { vocabulary } from '../src/vocab/vocabulary';

vi.mock('../src/app/warm-up', async (actual) => ({ ...(await actual<typeof import('../src/app/warm-up')>()), pagesAheadNow: async () => null }));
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

const NOW = Date.UTC(2026, 11, 24, 9);
/** The words' answers held back, to be given later. */
const held: (() => void)[] = [];
let holding: (word: string) => boolean = () => false;

const definitionOf = (word: string): LookupResult => ({ ok: true, entry: { word, phonetic: '', definitions: [{ partOfSpeech: 'noun', text: `${word}-meaning` }] } });
const wait = (ms: number) => act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)));
/** The start page stays this long at the most for a card that is not known yet, ms (use-run-shown.ts). */
const THE_START_STAYS = 420;
const choices = () => document.querySelectorAll('.practice-choice').length;

beforeEach(async () => {
  language.value = 'es';
  levels.value = DEFAULT_LEVELS;
  sessionSize.value = 5;
  vi.mocked(lookupWord).mockReset();
  vi.mocked(lookupWord).mockImplementation((_lang, word) => (holding(word) ? new Promise((resolve) => held.push(() => resolve(definitionOf(word)))) : Promise.resolve(definitionOf(word))));
  await loadPractice();
  await vocabulary.set('es', ['rabo', 'regalo', 'bigote'].map((word) => ({ word, level: 1 as const })));
});

afterEach(async () => {
  cleanup();
  modal.value = null;
  held.length = 0;
  holding = () => false;
  await vocabulary.set('es', vocabulary.saved('es').map(({ word }) => ({ word, level: 0 })));
  localStorage.clear();
});

async function openPractice(): Promise<void> {
  render(<PracticeView now={() => NOW} sentenceFor={() => null} />);
  await findDialog('Practice');
  await act(async () => {});
}

const start = () => act(() => void fireEvent.click(screen.getByRole('button', { name: /^Start with/ })));
const asked = () => document.querySelector('.practice-card .practice-word')!.textContent!;

it('looks the round\'s words up while the start page is shown, the first card\'s first', async () => {
  await openPractice();
  expect(lookupWord).not.toHaveBeenCalled();
  await wait(500);
  const ahead = vi.mocked(lookupWord).mock.calls.map(([, word]) => word);
  expect(new Set(ahead).size).toBe(3);
  await start();
  await wait(20);
  expect(asked()).toBe(ahead[0]);
});

it('waits for the round\'s other words, as wrong choices, rather than show the card without choices and then with them', async () => {
  await openPractice();
  let first: string | null = null;
  holding = (word) => word !== (first ??= word);
  await start();
  await wait(THE_START_STAYS);
  expect(document.querySelector('.practice-choices-waiting')).toBeTruthy();
  for (const give of held) give();
  await wait(20);
  expect(choices()).toBe(3);
});

it('shows the card without choices when they take long, and leaves it so when they come', async () => {
  await openPractice();
  let first: string | null = null;
  holding = (word) => word !== (first ??= word);
  await start();
  await wait(2100);
  expect(document.querySelector('.practice-choices-waiting')).toBeNull();
  for (const give of held) give();
  await wait(20);
  expect(choices()).toBe(0);
});

it('says what to do only once it is known whether the card has choices, so that it never changes its mind', async () => {
  await openPractice();
  let first: string | null = null;
  holding = (word) => word !== (first ??= word);
  await start();
  await wait(THE_START_STAYS);
  const task = () => document.querySelector('.practice-task')?.textContent;
  expect(task()).toBe('');
  expect(document.querySelector('.practice-choices-waiting')).toBeTruthy();
  await wait(2100);
  expect(task()).toBe('Remember the definition');
  expect(document.querySelector('.practice-choices-waiting')).toBeNull();
});

it('does not say what to do before a definition has come, however many words are saved', async () => {
  await vocabulary.set('es', Array.from({ length: 20 }, (_, i) => ({ word: `otra${i}`, level: 1 as const })));
  await openPractice();
  holding = () => true;
  await start();
  await wait(THE_START_STAYS);
  expect(document.querySelector('.practice-task')?.textContent).toBe('');
  for (const give of held) give();
  await wait(20);
  expect(document.querySelector('.practice-task')?.textContent).toBe('Pick the definition');
});
