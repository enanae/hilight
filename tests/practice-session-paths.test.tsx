/** @vitest-environment jsdom */
// Paths through a practice session that no other test walked (23 Dec 2026): leaving it halfway and going on, a
// definition picked while the answers show, phrases on the end screen, and a warm-up started from Practice itself.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { findDialog } from './find-dialog';
import { PracticeView } from '../src/app/components/PracticeView';
import { language, levels, modal } from '../src/app/state';
import { nextChapter, type PagesAhead } from '../src/app/warm-up';
import { pickSense, pickedSense } from '../src/app/sense-picks';
import { lookupWord } from '../src/dictionary/lookup';
import { DEFAULT_LEVELS, type LevelConfig } from '../src/levels/config';
import { phraseStore } from '../src/phrases/store';
import { pausedRun } from '../src/practice/paused';
import { chosenStartSteps, practiceMovesLevels, practicePhrases, sessionSize } from '../src/practice/settings';
import { PHRASE_PRACTICE_KEY, records, saveRecord } from '../src/practice/store';
import type { Book, DictionaryEntry } from '../src/types';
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
    reader: { book: signal(null), sectionIndex: signal(0), busy: signal(false), counts: signal({ 0: 0, 1: 0, 2: 0 }), partLabel: signal(null), rtl: signal(false), goTo: vi.fn(async () => {}) },
    chunkSource: { patterns: () => null, subscribe: () => () => {} },
  };
});
vi.mock('../src/app/book-language', () => ({ changeLanguage: vi.fn(async () => {}) }));
vi.mock('../src/app/open-word', () => ({ retryDefinition: vi.fn() }));
vi.mock('../src/app/pressed-word', () => ({
  pressedWordRect: () => null,
  pressedSentenceRect: () => null,
  pressedWordSpan: () => null,
  pressedWordScroller: () => null,
}));

const NOW = Date.UTC(2026, 10, 26, 9);

const THREE_LEVELS: LevelConfig = [
  DEFAULT_LEVELS[0]!,
  { id: 1, name: 'New', color: 'amber', style: 'highlight' },
  { id: 3, name: 'Seen', color: 'blue', style: 'highlight' },
  DEFAULT_LEVELS[2]!,
];

const noun = (text: string): DictionaryEntry['definitions'][number] => ({ partOfSpeech: 'noun', text });

beforeEach(() => {
  language.value = 'es';
  levels.value = DEFAULT_LEVELS;
  sessionSize.value = 5;
  chosenStartSteps.value = {};
  practicePhrases.value = 'mixed';
  practiceMovesLevels.value = true;
  vi.mocked(lookupWord).mockImplementation(async (_lang, word) => ({ ok: true, entry: { word, phonetic: '', definitions: [noun(`${word}-meaning`)] } }));
});

afterEach(async () => {
  cleanup();
  modal.value = null;
  ahead.current = null;
  await vocabulary.set('es', vocabulary.saved('es').map(({ word }) => ({ word, level: 0 })));
  for (const row of phraseStore.list('es')) await phraseStore.remove('es', row.id);
  localStorage.clear();
});

const press = (name: string | RegExp) => act(async () => void fireEvent.click(screen.getByRole('button', { name })));
const card = () => document.querySelector('.practice-card')?.textContent ?? '';
const word = () => document.querySelector('.practice-card .practice-word')?.textContent ?? null;
const answered = () => document.querySelectorAll('.practice-dots .practice-dot:not(.now):not(.ahead)').length;
const showAnswer = () => document.querySelector('.practice-actions .practice-show');
const choices = () => [...document.querySelectorAll<HTMLButtonElement>('.practice-choice')];

async function save(words: readonly string[], level: 1 | 2 | 3 = 1): Promise<void> {
  await vocabulary.set('es', words.map((one) => ({ word: one, level })));
}

async function savePhrase(text: string, translation: string): Promise<void> {
  await phraseStore.put({ language: 'es', id: text, text, words: text.split(' '), translation, sentence: `Y ${text}.`, book: null, level: 1, saved: '2026-11-01T00:00:00Z' });
}

async function openPractice(sentenceFor: (word: string) => string | null = () => null): Promise<void> {
  render(<PracticeView now={() => NOW} sentenceFor={sentenceFor} />);
  await findDialog('Practice');
  await act(async () => {});
}

/** The words are looked up as a session starts, and each sense fitted to its card's sentence: a few promise steps. */
async function cardReady(): Promise<void> {
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
  await waitFor(() => {
    expect(document.querySelector('.practice-card .hl-placeholder')).toBeNull();
    // Without this, a session whose first card is not drawn yet counts as ready.
    expect(choices().length > 0 || showAnswer() !== null).toBe(true);
  }, { timeout: 3000 });
}

async function start(): Promise<void> {
  await press(/^(Start|Warm up) with/);
  await cardReady();
}

async function goOn(): Promise<void> {
  await press(/^Go on where you stopped/);
  await cardReady();
}

/** Knew it, or the meaning that is right, on the card shown. */
async function knowIt(): Promise<void> {
  if (choices().length > 0) {
    await press(new RegExp(`${word()}-meaning`));
    return press(/^Next/);
  }
  await act(() => void fireEvent.click(showAnswer()!));
  await press(/^Knew it/);
}

describe('a session left halfway', () => {
  it('goes back to the start with ‹ Practice, and goes on from its next card with the answers it had', async () => {
    await save(['casa', 'perro', 'gato']);
    await openPractice();
    await start();
    const first = word();
    await knowIt();
    const next = word();
    await press('Practice');
    expect(screen.getByRole('button', { name: /^Go on where you stopped/ }).textContent).toContain('1 of 3 words done');
    await goOn();
    expect(word()).toBe(next);
    expect(answered()).toBe(1);
    await knowIt();
    await knowIt();
    expect([...document.querySelectorAll('.practice-end-row, .step-ladder-chip')].map((row) => row.textContent).join(' ')).toContain(first!);
    expect(pausedRun('es', NOW)).toBeNull();
  });

  it('is offered when Practice is opened again, and leaves out a word no longer saved', async () => {
    await save(['casa', 'perro', 'gato']);
    await openPractice();
    await start();
    await knowIt();
    const removed = word()!;
    cleanup();
    await vocabulary.set('es', [{ word: removed, level: 0 }]);
    await openPractice();
    await goOn();
    expect(word()).not.toBe(removed);
    await knowIt();
    expect(document.querySelector('.practice-end')).toBeTruthy();
  });

  it('gives its place to a new session', async () => {
    await save(['casa', 'perro', 'gato']);
    await openPractice();
    await start();
    await knowIt();
    await press('Practice');
    await start();
    expect(answered()).toBe(0);
    await press('Practice');
    expect(screen.queryByRole('button', { name: /^Go on where you stopped/ })).toBeNull();
  });
});

describe('a definition picked on a card', () => {
  it('is kept for the next card of the word while this one shows its answers, so they do not change under the reader', async () => {
    vi.mocked(lookupWord).mockImplementation(async (_lang, one) => ({ ok: true, entry: { word: one, phonetic: '', definitions: [noun(`${one}-meaning`), noun(`${one}-other`)] } }));
    await save(['casa', 'perro', 'gato']);
    await openPractice();
    await start();
    const asked = word()!;
    // Missed: the word comes back later in the session. The sheet opens once the answer shows.
    await act(() => void fireEvent.click(choices().find((choice) => !choice.textContent!.includes(`${asked}-`))!));
    const shown = choices().map((choice) => choice.textContent);
    await press('Check or fix the definition');
    const sheet = document.querySelector<HTMLElement>('.practice-definitions-sheet')!;
    await act(() => void fireEvent.click(within(sheet).getByRole('button', { name: `${asked}-other` })));
    expect(pickedSense('es', asked)).toBe(`${asked}-other`);
    expect(document.querySelector('.practice-card-message')?.textContent).toContain(`Practice now uses this definition for ${asked}.`);
    expect(choices().map((choice) => choice.textContent)).toEqual(shown);
    await press(/^Next/);
    while (word() !== asked) await knowIt();
    expect(choices().some((choice) => choice.textContent!.includes(`${asked}-other`))).toBe(true);
    expect(choices().some((choice) => choice.textContent!.includes(`${asked}-meaning`))).toBe(false);
  });

  it('goes back with Undo to the one the reader had picked before', async () => {
    vi.mocked(lookupWord).mockImplementation(async (_lang, one) => ({ ok: true, entry: { word: one, phonetic: '', definitions: [noun('chest'), noun('house, home')] } }));
    pickSense('es', 'casa', 'house, home');
    await save(['casa']);
    saveRecord('es', 'casa', { box: 2, due: NOW, step: 3, level: 1 });
    await openPractice((one) => `La ${one} es grande.`);
    await start();
    await press('Check or fix the definition');
    await act(() => void fireEvent.click(within(document.querySelector<HTMLElement>('.practice-definitions-sheet')!).getByRole('button', { name: 'chest' })));
    expect(document.querySelector('.practice-meaning')?.textContent).toBe('chest');
    await press('Undo');
    expect(pickedSense('es', 'casa')).toBe('house, home');
    expect(document.querySelector('.practice-meaning')?.textContent).toBe('house, home');
  });
});

describe('what a card asks', () => {
  it('asks a word whose definition is only itself at Remember, whatever its step', async () => {
    vi.mocked(lookupWord).mockImplementation(async (_lang, one) => ({ ok: true, entry: { word: one, phonetic: '', definitions: [noun(one)] } }));
    await save(['radio']);
    saveRecord('es', 'radio', { box: 2, due: NOW, step: 3, level: 1 });
    await openPractice((one) => `La ${one} suena.`);
    await start();
    expect(document.querySelector('.practice-dot.now')?.getAttribute('data-step')).toBe('1');
    expect(word()).toBe('radio');
    expect(choices()).toHaveLength(0);
  });

  it('does not go back a card when Backspace or P is pressed with Ctrl, or while the reader writes', async () => {
    await save(['casa', 'perro']);
    await openPractice();
    await start();
    await knowIt();
    const now = word();
    const field = document.body.appendChild(document.createElement('input'));
    await act(() => void fireEvent.keyDown(document.body, { key: 'Backspace', ctrlKey: true }));
    await act(() => void fireEvent.keyDown(field, { key: 'Backspace' }));
    field.remove();
    expect(word()).toBe(now);
    await act(() => void fireEvent.keyDown(document.body, { key: 'p' }));
    expect(word()).not.toBe(now);
  });
});

describe('phrases in a session', () => {
  it('move between levels as words do, and the end screen puts one back', async () => {
    levels.value = THREE_LEVELS;
    chosenStartSteps.value = { '3': 1 };
    await savePhrase('a menudo', 'often');
    await openPractice();
    await start();
    await knowIt();
    expect(phraseStore.get('es', 'a menudo')?.level).toBe(3);
    expect(records('es', PHRASE_PRACTICE_KEY)['a menudo']).toMatchObject({ level: 3 });
    const { step } = records('es', PHRASE_PRACTICE_KEY)['a menudo']!;
    await press('New');
    expect(phraseStore.get('es', 'a menudo')?.level).toBe(1);
    // The step the session reached stays under the level the reader chose.
    expect(records('es', PHRASE_PRACTICE_KEY)['a menudo']).toMatchObject({ level: 1, step });
  });

  it('go back a level with Previous, named by their text', async () => {
    levels.value = THREE_LEVELS;
    chosenStartSteps.value = { '3': 1 };
    await savePhrase('a menudo', 'often');
    await openPractice();
    await start();
    await knowIt();
    await press('Back to a menudo, the card before');
    expect(phraseStore.get('es', 'a menudo')?.level).toBe(1);
    expect(records('es', PHRASE_PRACTICE_KEY)['a menudo']).toBeUndefined();
    expect(card()).toContain('a menudo');
  });

  it('say why there is nothing to practise: none saved, or none at a practised level', async () => {
    await save(['casa']);
    await openPractice();
    await press('Phrases');
    expect(screen.getByRole('status').textContent).toBe('You have no saved phrases in Spanish yet.');
    cleanup();
    await savePhrase('a menudo', 'often');
    chosenStartSteps.value = { '1': 'off' };
    await openPractice();
    await press('Phrases');
    expect(screen.getByRole('status').textContent).toBe('Your saved phrases are at levels that are not practised.');
  });
});

describe('a warm-up started from Practice', () => {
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

  it('is chosen first when the pages ahead have enough words, ends with Read on, and Practise more goes back to the start', async () => {
    await save(['rabo', 'regalo', 'bigote']);
    ahead.current = await nextChapter(book('El rabo, el regalo y el bigote.'), 'es', 0);
    await openPractice();
    expect(screen.getByRole('button', { name: /^Warm up with 3/ })).toBeTruthy();
    await start();
    for (let i = 0; i < 3; i++) await knowIt();
    expect(screen.getByText('Done for now')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Read on' })).toBeTruthy();
    await press('Practise more');
    expect(document.querySelector('.practice-sources')).toBeTruthy();
  });

  it('closes Practice with Read on, without moving the reader', async () => {
    const { reader } = await import('../src/app/book-reader');
    await save(['rabo', 'regalo', 'bigote']);
    ahead.current = await nextChapter(book('El rabo, el regalo y el bigote.'), 'es', 0);
    modal.value = 'practice';
    await openPractice();
    await start();
    for (let i = 0; i < 3; i++) await knowIt();
    await press('Read on');
    expect(modal.value).toBeNull();
    expect(reader.goTo).not.toHaveBeenCalled();
  });
});
