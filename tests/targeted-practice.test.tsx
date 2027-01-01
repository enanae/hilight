/** @vitest-environment jsdom */
// Targeted Practice (stories TP1 to TP7): the reader's lists, the built-in and kept sessions, and choosing words to practise.
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { findDialog } from './find-dialog';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadReadingPart } from '../src/app/reading-part-loader';
import { reader } from '../src/app/book-reader';
import { PracticeView } from '../src/app/components/PracticeView';
import { createList, deleteList, listsOf, renameList, setOnList, wordLists, cleanWordLists, mergeWordLists } from '../src/vocab/word-lists';
import { BUILT_IN_ID, builtInSession, cleanSessions, keepSession, keptSessions, lastChoice, removeSession } from '../src/practice/sessions';
import { nameText, orderedFirst, sessionName, sessionSentence } from '../src/practice/session-words';
import { language, levels, modal, panel } from '../src/app/state';
import { warmUpRequest } from '../src/app/warm-up';
import { lookupWord } from '../src/dictionary/lookup';
import { DEFAULT_LEVELS, type LevelConfig } from '../src/levels/config';
import { chosenStartSteps, practiceMovesLevels, practicePhrases, sessionSize } from '../src/practice/settings';
import { loadPractice, records, saveRecord } from '../src/practice/store';
import { phraseStore } from '../src/phrases/store';
import { KNOWN, type Book, type LookupResult } from '../src/types';
import { vocabulary } from '../src/vocab/vocabulary';

vi.mock('../src/app/sound-feedback', () => ({ answerShown: vi.fn(), practiceAnswered: vi.fn(), practiceRoundDone: vi.fn(), holdTook: vi.fn() }));

vi.mock('../src/dictionary/lookup', () => ({ lookupWord: vi.fn(), fetchLemmas: vi.fn(async () => new Map()), lookupExact: vi.fn(async () => ({ ok: false, reason: 'not-found' })), dictionaryAnsweredLately: () => false }));

// Choose's form tables: a few Spanish words from the real file (tests/fixtures/paradigms-es-sample.txt).
vi.mock('../src/forms/paradigms', async (actual) => {
  const real = await actual<typeof import('../src/forms/paradigms')>();
  const { readFileSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');
  const table = real.parseParadigms(readFileSync('tests/fixtures/paradigms-es-sample.txt', 'utf8'));
  return { ...real, loadParadigms: vi.fn(async () => table) };
});

// Taps and changes to the words are not answered here: the reader is a stand-in.
vi.mock('../src/app/actions', () => ({}));
vi.mock('../src/app/book-reader', async () => {
  const { signal } = await import('@preact/signals');
  return {
    reader: {
      book: signal(null),
      sectionIndex: signal(0),
      busy: signal(false),
      counts: signal({ 0: 0, 1: 0, 2: 0 }),
      partLabel: signal(null),
      partFragment: signal<string | null | undefined>(undefined),
      rtl: signal(false),
      mount: vi.fn(() => () => {}),
      firstStop: vi.fn(() => null),
      stepsStartAt: vi.fn(),
      position: vi.fn(() => ({ sectionIndex: 0, scrollFraction: 0 })),
      headedFor: () => null,
      goTo: vi.fn(async () => {}),
      nextSection: vi.fn(async () => {}),
    },
    chunkSource: { patterns: () => null, subscribe: () => () => {} },
  };
});
vi.mock('../src/app/book-language', () => ({ changeLanguage: vi.fn(async () => {}) }));
vi.mock('../src/app/open-book', () => ({ openBookFile: vi.fn(async () => {}), closeBook: vi.fn() }));
vi.mock('../src/app/mark-chapter', () => ({ markChapterKnown: vi.fn(async () => {}) }));
vi.mock('../src/app/open-word', () => ({ retryDefinition: vi.fn() }));
vi.mock('../src/app/pressed-word', () => ({
  pressedWordRect: () => null,
  sentenceRect: () => null,
  pressedWordSpan: () => null,
  pressedWordScroller: () => null,
}));

const NOW = Date.UTC(2026, 10, 26, 9);
const now = () => NOW;

/** Each word's definition is "<word>-meaning". */
function found(word: string): LookupResult {
  return { ok: true, entry: { word, phonetic: '', definitions: [{ partOfSpeech: 'noun', text: `${word}-meaning` }] } };
}

const THREE_LEVELS: LevelConfig = [
  DEFAULT_LEVELS[0]!,
  { id: 1, name: 'New', color: 'amber', style: 'highlight' },
  { id: 3, name: 'Seen', color: 'blue', style: 'highlight' },
  { id: 4, name: 'Familiar', color: 'teal', style: 'highlight' },
  DEFAULT_LEVELS[2]!,
];

// The reading app comes after the start page (main.tsx): here it is there before the first render.
beforeAll(() => Promise.all([loadReadingPart(), import('../src/app/components/settings/SettingsBook')]), 30_000);

beforeEach(async () => {
  await loadPractice();
  language.value = 'es';
  levels.value = DEFAULT_LEVELS;
  sessionSize.value = 5;
  chosenStartSteps.value = {};
  practicePhrases.value = 'mixed';
  practiceMovesLevels.value = true;
  vi.mocked(lookupWord).mockImplementation(async (_lang, word) => found(word));
});

afterEach(async () => {
  cleanup();
  modal.value = null;
  panel.value = null;
  warmUpRequest.value = null;
  (reader.book as { value: Book | null }).value = null;
  await vocabulary.set('es', vocabulary.saved('es').map(({ word }) => ({ word, level: 0 })));
  for (const row of phraseStore.list('es')) await phraseStore.remove('es', row.id);
  localStorage.clear();
  vi.clearAllMocks();
});

/** The session's lookups, and the sense fitting each card's sentence, take a few promise steps to settle. */
async function lookupsSettle(): Promise<void> {
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
}

async function save(words: string[], level: 1 | 2 | 3 | 4 = 1): Promise<void> {
  await vocabulary.set('es', words.map((word) => ({ word, level })));
}

async function open(props: Parameters<typeof PracticeView>[0] = {}, title = 'Practice') {
  render(<PracticeView now={now} sentenceFor={() => null} {...props} />);
  await findDialog(title);
}

function currentWord(): string | null {
  return document.querySelector('.practice-card .practice-word')?.textContent ?? null;
}

async function start(): Promise<void> {
  await act(() => void fireEvent.click(screen.getByRole('button', { name: /^(Start|Warm up) with/ })));
  // Every word of the session is looked up when it starts, and its first card is shown once it is known what it asks.
  await lookupsSettle();
  await waitFor(() => expect(document.querySelector('.practice-dots')).not.toBeNull());
}




const levelName = (id: number) => DEFAULT_LEVELS.find((l) => l.id === id)?.name ?? '';
const rowNames = () => [...document.querySelectorAll('.practice-sources .practice-source-name')].map((n) => n.textContent);
const chosenRow = () => document.querySelector('.practice-sources [aria-pressed="true"] .practice-source-name')?.textContent ?? null;

describe('word lists (TP1)', () => {
  it('makes, renames and deletes a list; a word can be on several', () => {
    const market = createList('es', '  Market words ', ['mercado'], 1)!;
    const trip = createList('es', 'Trip to Mexico', [], 2)!;
    expect(createList('es', '   ')).toBeNull();
    setOnList('es', trip.id, 'mercado', true);
    expect(listsOf('es', 'mercado')).toEqual(new Set([market.id, trip.id]));
    setOnList('es', market.id, 'mercado', false);
    expect(listsOf('es', 'mercado')).toEqual(new Set([trip.id]));
    renameList('es', trip.id, 'Mexico');
    expect(wordLists('es').map((l) => l.name)).toEqual(['Market words', 'Mexico']);
    deleteList('es', market.id);
    expect(wordLists('es').map((l) => l.name)).toEqual(['Mexico']);
    expect(wordLists('fr')).toEqual([]);
  });

  it('cleans what a backup holds and merges it into the lists here', () => {
    expect(cleanWordLists({ es: [{ id: 'a', name: 'A', items: ['x', 'x', 3], at: 1 }, { id: '', name: 'bad', items: [], at: 1 }], fr: 'no' })).toEqual({ es: [{ id: 'a', name: 'A', items: ['x'], at: 1 }] });
    const mine = createList('es', 'Mine', ['casa'], 5)!;
    mergeWordLists({ es: [{ ...mine, name: 'Theirs', items: ['perro'] }, { id: 'other', name: 'Other', items: ['gato'], at: 9 }] });
    expect(wordLists('es')).toEqual([{ ...mine, items: ['casa', 'perro'] }, { id: 'other', name: 'Other', items: ['gato'], at: 9 }]);
  });
});

describe('kept sessions (TP6)', () => {
  it('keeps a session once, never a copy of the built-in one, and removes it', () => {
    const builtIn = builtInSession(1);
    expect(keepSession('es', { words: { level: 1 }, first: 'frequent', size: 12 }, builtIn).id).toBe(BUILT_IN_ID);
    const kept = keepSession('es', { words: { level: 4 }, first: 'newest', size: 12 }, builtIn, 10);
    expect(keepSession('es', { words: { level: 4 }, first: 'newest', size: 20 }, builtIn, 11)).toEqual({ ...kept, size: 20 });
    expect(keptSessions('es')).toEqual([{ ...kept, size: 20 }]);
    removeSession('es', kept.id);
    expect(keptSessions('es')).toEqual([]);
    expect(cleanSessions({ es: [{ id: BUILT_IN_ID, words: { level: 1 }, first: 'frequent', size: 5 }, { id: 's', words: { list: 'l' }, first: 'oops', size: 5 }] })).toBeUndefined();
  });

  it('says a session in a sentence and as a row name', () => {
    const list = (id: string) => (id === 'l' ? 'Market words' : '');
    const say = (pieces: ReturnType<typeof sessionSentence>) => nameText(pieces, levelName, list);
    expect(say(sessionSentence({ level: 1 }, 'frequent', 20))).toBe('Practise the 20 most frequent Learning words');
    expect(say(sessionSentence({ list: 'l' }, 'newest', 12))).toBe('Practise the 12 newest words from Market words');
    expect(say(sessionSentence({ level: 1 }, 'waiting', 'all'))).toBe('Practise all Learning words, most overdue first');
    expect(say(sessionName({ level: 1 }, 'frequent'))).toBe('Most frequent Learning words');
    expect(say(sessionName({ list: 'l' }, 'waiting'))).toBe('Most overdue words from Market words');
  });

  it('takes first the most frequent, the longest waiting or the newest', () => {
    const facts = {
      counts: new Map([['b', 9], ['c', 3]]),
      keyOf: (item: string) => item,
      recordOf: (item: string) => (item === 'c' ? { box: 1, due: 50 } : undefined),
      markedAt: (item: string) => ({ a: 300, b: 100, c: 10 })[item],
    };
    expect(orderedFirst(['a', 'b', 'c'], 'frequent', facts)).toEqual(['b', 'c', 'a']);
    expect(orderedFirst(['a', 'b', 'c'], 'newest', facts)).toEqual(['a', 'b', 'c']);
    // c fell due at 50; b was marked at 100 and never practised; a at 300.
    expect(orderedFirst(['a', 'b', 'c'], 'waiting', facts)).toEqual(['c', 'b', 'a']);
  });
});

describe('practice start screen with targeted sessions (TP4, TP5, TP7)', () => {
  it('lists the book choices, a thin line, the built-in session with its first words, then each list', async () => {
    await save(['casa', 'agua', 'tarde', 'ventana', 'puerta']);
    createList('es', 'Market words', ['casa']);
    await open();
    expect(rowNames()).toEqual(['Words not practised yet', 'Most frequent Learning words', 'Market words']);
    expect(document.querySelector('.practice-source-own-first .practice-source-name')?.textContent).toBe('Most frequent Learning words');
    // The first four words of the first row, each in the Learning highlight, then an ellipsis. The session begins with
    // the same ones, so they are not shown twice (simulated readers, 27 Dec 2026).
    expect(document.querySelector('.practice-source-own .practice-source-samples')).toBeNull();
    const samples = [...document.querySelectorAll('.practice-source-samples .level-mark')];
    expect(samples).toHaveLength(4);
    expect(samples.every((s) => s.getAttribute('data-level') === '1')).toBe(true);
    expect(document.querySelector('.practice-source-more')).not.toBeNull();
    // The due count line is gone; the size row says All.
    expect(document.querySelector('.practice-due')).toBeNull();
    expect(screen.getByRole('button', { name: 'Choose words to practise' })).toBeTruthy();
  });

  it('shows the words of the first row and of the session when they differ, and never says that none are due', async () => {
    levels.value = THREE_LEVELS;
    await save(['agua', 'tarde'], 1);
    await save(['casa'], 4);
    await open();
    const shown = (row: string) => [...document.querySelectorAll(`${row} .practice-source-samples .level-mark`)].map((mark) => mark.textContent);
    expect(shown('.practice-source:not(.practice-source-own)').sort()).toEqual(['agua', 'casa', 'tarde']);
    expect(shown('.practice-source-own').sort()).toEqual(['agua', 'tarde']);
    expect(document.body.textContent).not.toContain('No words are due');
  });

  it('uses the reader\'s own lowest practised level for the built-in session', async () => {
    levels.value = THREE_LEVELS;
    await save(['casa'], 1);
    await open();
    expect(rowNames()).toContain('Most frequent New words');
  });

  it('practises a list: only its words, and remembers the choice', async () => {
    await save(['casa', 'perro', 'gato', 'mesa']);
    const list = createList('es', 'Market words', ['perro', 'mesa'])!;
    await open();
    await act(() => void fireEvent.click(screen.getByRole('button', { name: /Market words/ })));
    expect(lastChoice('es')).toBe(`list:${list.id}`);
    await start();
    // A round of the list's two words, nothing else.
    expect(document.querySelectorAll('.practice-dots .practice-dot')).toHaveLength(2);
    expect(['mesa', 'perro']).toContain(currentWord());
    cleanup();
    await open();
    expect(chosenRow()).toBe('Market words');
  });

  it('practises every word on a list, whatever its level', async () => {
    await save(['casa', 'agua']);
    await save(['puerta'], KNOWN);
    createList('es', 'Travel', ['puerta', 'ocupado']);
    await open();
    expect([...document.querySelectorAll('.list-words .level-mark')].map((el) => [el.textContent, el.getAttribute('data-level')])).toEqual([['ocupado', '0'], ['puerta', String(KNOWN)]]);
    await act(() => void fireEvent.click(screen.getByRole('button', { name: /Travel/ })));
    await start();
    expect(document.querySelectorAll('.practice-dots .practice-dot')).toHaveLength(2);
  });

  it('leaves an Unknown and a Known word at the level the reader chose, keeps their answers, and asks them only from the list', async () => {
    await save(['puerta'], KNOWN);
    createList('es', 'Travel', ['puerta', 'ocupado']);
    saveRecord('es', 'puerta', { box: 1, due: NOW - 2, step: 1, level: KNOWN, listed: true });
    saveRecord('es', 'ocupado', { box: 1, due: NOW - 1, step: 1, level: 0, listed: true });
    await open();
    await act(() => void fireEvent.click(screen.getByRole('button', { name: /Travel/ })));
    await start();
    for (const [word, button] of [['puerta', /^Did not know/], ['ocupado', /^Knew it/]] as const) {
      expect(currentWord()).toBe(word);
      await act(() => void fireEvent.click(document.querySelector('.practice-card')!));
      await act(() => void fireEvent.click(screen.getByRole('button', { name: button })));
    }
    expect(vocabulary.level('es', 'puerta')).toBe(KNOWN);
    expect(vocabulary.level('es', 'ocupado')).toBe(0);
    expect(records('es').puerta).toMatchObject({ missed: true, level: KNOWN, listed: true });
    expect(records('es').ocupado).toMatchObject({ box: 2, step: 2, level: 0, listed: true });
    cleanup();
    // The daily round has neither.
    localStorage.removeItem('hilight-practice-paused');
    await open();
    expect(screen.getByText('Done for today')).toBeTruthy();
  });

  it('asks at the end whether an Unknown word from a list is Known, once it has the right answers that takes', async () => {
    createList('es', 'Travel', ['ocupado']);
    for (const [passes, asks] of [[1, false], [2, true]] as const) {
      saveRecord('es', 'ocupado', { box: 3, due: NOW - 1, step: 3, level: 0, passes, listed: true });
      await open();
      await act(() => void fireEvent.click(screen.getByRole('button', { name: /Travel/ })));
      await start();
      await act(() => void fireEvent.click(document.querySelector<HTMLElement>('.practice-show')!));
      await act(() => void fireEvent.click(screen.getByRole('button', { name: /^Knew it/ })));
      expect(document.querySelector('.word-stairs')).toBeTruthy();
      expect(screen.queryByText('Do you know it now?') !== null).toBe(asks);
      // The answer itself moves nothing.
      expect(vocabulary.level('es', 'ocupado')).toBe(0);
      if (!asks) cleanup();
    }
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Known' })));
    expect(vocabulary.level('es', 'ocupado')).toBe(KNOWN);
    expect(document.querySelector('.word-stairs-words[role="group"]')!.getAttribute('aria-label')).toBe('Known');
  });

  it('opens on the start screen when the only words are Unknown ones on a list', async () => {
    createList('es', 'Travel', ['ocupado']);
    await open();
    expect(rowNames()).toContain('Travel');
  });

  it('makes a session: the sentence follows the choices, Start keeps it on the start screen', async () => {
    levels.value = THREE_LEVELS;
    await save(['casa', 'perro', 'mesa', 'silla', 'libro', 'agua']);
    await save(['gato'], 4);
    await open();
    await act(() => void fireEvent.click(screen.getByRole('button', { name: 'Choose words to practise' })));
    await findDialog('Choose words to practise');
    const sentence = () => document.querySelector('.practice-make-sentence')?.textContent;
    expect(sentence()).toBe('Practise the 5 most frequent New words');
    await act(() => void fireEvent.click(screen.getByRole('button', { name: /Familiar/ })));
    await act(() => void fireEvent.click(screen.getByRole('button', { name: 'Newest' })));
    // One Familiar word: the numbers are greyed out and All is chosen, as the start screen does (GP2).
    expect(sentence()).toBe('Practise all Familiar words, newest first');
    await act(() => void fireEvent.click(screen.getByRole('button', { name: 'Save and start' })));
    await lookupsSettle();
    expect(document.querySelectorAll('.practice-dots .practice-dot')).toHaveLength(1);
    cleanup();
    await open();
    expect(rowNames()).toContain('Newest Familiar words');
    expect(chosenRow()).toBe('Newest Familiar words');
    // A kept session can be taken off the start screen.
    await act(() => void fireEvent.click(screen.getByRole('button', { name: 'Remove this session' })));
    expect(rowNames()).not.toContain('Newest Familiar words');
    expect(chosenRow()).toBe('Words not practised yet');
  });
});
