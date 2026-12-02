import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { findDialog } from './find-dialog';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/app/App';
import { reader } from '../src/app/actions';
import { recordEncounter } from '../src/app/encounters';
import { PracticeView } from '../src/app/components/PracticeView';
import { language, levels, modal, panel } from '../src/app/state';
import { lookupWord } from '../src/dictionary/lookup';
import { DEFAULT_LEVELS, type LevelConfig } from '../src/levels/config';
import { DAY_MS } from '../src/practice/schedule';
import { PRACTICE_PHRASES_KEY, practiceCards, practiceDirection, practicePhrases, practiceSentence, practiceSetsLevel } from '../src/practice/settings';
import { PHRASE_PRACTICE_KEY, PRACTICE_KEY, moveRecords, records, saveRecord } from '../src/practice/store';
import { forms } from '../src/phrases/forms';
import { answerShown, practiceAnswered, practiceRoundDone } from '../src/sound/feedback';
import { phraseStore } from '../src/phrases/store';
import type { Book, LookupResult } from '../src/types';
import { vocabulary } from '../src/vocab/vocabulary';

/** The session's summary as a screen reader hears it with Close, which takes focus at the end (aria-describedby). */
function sessionSummary(): string | null {
  const close = screen.getAllByRole('button', { name: 'Close' }).find((b) => b.hasAttribute('aria-describedby'));
  return close ? (document.getElementById(close.getAttribute('aria-describedby')!)?.textContent ?? null) : null;
}

vi.mock('../src/sound/feedback', () => ({ answerShown: vi.fn(), practiceAnswered: vi.fn(), practiceRoundDone: vi.fn() }));

vi.mock('../src/dictionary/lookup', () => ({ lookupWord: vi.fn(), fetchLemmas: vi.fn(async () => new Map()) }));

vi.mock('../src/app/actions', async () => {
  const { signal } = await import('@preact/signals');
  return {
    reader: {
      book: signal(null),
      sectionIndex: signal(0),
      busy: signal(false),
      counts: signal({ 0: 0, 1: 0, 2: 0 }),
      partLabel: signal(null),
      rtl: signal(false),
      mount: vi.fn(() => () => {}),
      firstStop: vi.fn(() => null),
    },
    changeLanguage: vi.fn(async () => {}),
    openBookFile: vi.fn(async () => {}),
    closeBook: vi.fn(),
    markChapterKnown: vi.fn(async () => {}),
    toggleFocusMode: vi.fn(),
    retryDefinition: vi.fn(),
    pressedWordRect: () => null,
    pressedWordSpan: () => null,
    pressedWordScroller: () => null,
  };
});

const NOW = Date.UTC(2026, 10, 26, 9);
const now = () => NOW;

/** Each word's definition is "meaning of <word>, as in <word>s". */
function found(word: string): LookupResult {
  return { ok: true, entry: { word, phonetic: '', definitions: [{ partOfSpeech: 'noun', text: `meaning of ${word}, as in ${word}s` }] } };
}

beforeAll(() => import('../src/app/components/settings/SettingsBook'), 30_000);

beforeEach(async () => {
  language.value = 'es';
  levels.value = DEFAULT_LEVELS;
  practiceDirection.value = 'word';
  practiceSentence.value = true;
  practiceCards.value = 20;
  practiceSetsLevel.value = false;
  vi.mocked(lookupWord).mockImplementation(async (_lang, word) => found(word));
});

afterEach(async () => {
  cleanup();
  modal.value = null;
  panel.value = null;
  await vocabulary.set('es', vocabulary.saved('es').map(({ word }) => ({ word, level: 0 })));
  localStorage.clear();
  vi.clearAllMocks();
});

async function save(words: string[], level: 1 | 2 | 3 = 1): Promise<void> {
  await vocabulary.set('es', words.map((word) => ({ word, level })));
}

async function open(props: Parameters<typeof PracticeView>[0] = {}) {
  render(<PracticeView now={now} sentenceFor={() => null} {...props} />);
  await findDialog('Practice');
}

function currentWord(): string | null {
  return document.querySelector('.practice-word')?.firstChild?.textContent ?? null;
}

async function startSession(): Promise<void> {
  await act(() => void fireEvent.click(screen.getByRole('button', { name: 'Start' })));
}

/** Reveal with Space, then answer with the key: 1 did not know, 2 knew it. */
async function answerWithKeys(key: '1' | '2'): Promise<void> {
  await act(() => void fireEvent.keyDown(document.activeElement ?? document.body, { key: ' ' }));
  await screen.findByRole('button', { name: /Knew it/ });
  await act(() => void fireEvent.keyDown(document.body, { key }));
}

describe('practice', () => {
  it('opens from the vocabulary panel', async () => {
    render(<App />);
    await act(() => void (panel.value = 'vocab'));
    const button = await screen.findByRole('button', { name: 'Practice' });
    await act(() => void fireEvent.click(button));
    expect(modal.value).toBe('practice');
    expect(await findDialog('Practice')).toBeTruthy();
  });

  it('offers the levels after unknown, the reader\'s own picked, with the number due', async () => {
    levels.value = [
      DEFAULT_LEVELS[0]!,
      DEFAULT_LEVELS[1]!,
      { id: 3, name: 'Useful nouns', color: 'blue', style: 'highlight' },
      DEFAULT_LEVELS[2]!,
    ] as LevelConfig;
    await save(['casa', 'perro']);
    await save(['gato'], 3);
    await save(['sol'], 2);
    await open();
    const group = screen.getByRole('group', { name: 'Levels to practise' });
    const buttons = [...group.querySelectorAll('button')];
    expect(buttons.map((b) => b.textContent)).toEqual(['Learning 2 ready', 'Useful nouns 1 ready', 'Known 1 ready']);
    expect(buttons.map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'true', 'false']);
    expect(screen.getByRole('status').textContent).toBe('3 cards ready to practise today.');
    await act(() => void fireEvent.click(buttons[2]!));
    await act(() => void fireEvent.click(buttons[0]!));
    expect(screen.getByRole('status').textContent).toBe('2 cards ready to practise today.');
    await startSession();
    const seen = new Set<string>();
    for (let i = 0; i < 2; i++) {
      seen.add(currentWord()!);
      await answerWithKeys('2');
    }
    expect(seen).toEqual(new Set(['gato', 'sol']));
  });

  it('says when there are no saved words, and when nothing is due', async () => {
    await open();
    expect(screen.getByText('No saved words yet in Spanish.')).toBeTruthy();
    cleanup();
    await save(['casa']);
    saveRecord('es', 'casa', { box: 1, due: NOW + DAY_MS });
    await open();
    expect(screen.getByRole('status').textContent).toBe('Nothing to practise today.');
    expect((screen.getByRole('button', { name: 'Start' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows the word, reveals the definition, and schedules the answer', async () => {
    await save(['casa']);
    await open({ sentenceFor: (word) => `La ${word} es grande.` });
    await startSession();
    expect(currentWord()).toBe('casa');
    expect(screen.getByText('1 of 1')).toBeTruthy();
    expect(document.querySelector('.practice-mark')?.textContent).toBe('casa');
    expect(screen.queryByText(/meaning of casa/)).toBeNull();
    await act(() => void fireEvent.click(screen.getByRole('button', { name: /Show answer/ })));
    await screen.findByText(/meaning of casa/);
    await act(() => void fireEvent.click(screen.getByRole('button', { name: /Knew it/ })));
    expect(records('es')).toEqual({ casa: { box: 1, due: NOW + DAY_MS } });
    expect(sessionSummary()).toBe('Session done. 1 word, 1 known, 0 missed.');
  });

  it('brings a missed card back later in the session, and first in the next session', async () => {
    const words = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6'];
    await save(words);
    await open();
    await startSession();
    const order: string[] = [];
    // Miss the second word, know the rest, the missed one too when it comes back.
    for (let i = 0; i < 7; i++) {
      const word = currentWord()!;
      order.push(word);
      await answerWithKeys(word === 'a2' && !order.slice(0, -1).includes('a2') ? '1' : '2');
    }
    expect(order).toEqual(['a1', 'a2', 'a3', 'a4', 'a5', 'a2', 'a6']);
    expect(sessionSummary()).toBe('Session done. 6 words, 5 known, 1 missed.');
    // The repeat did not count: a2 stays missed, in the first box.
    expect(records('es').a2).toEqual({ box: 0, due: NOW, missed: true });

    // A day later: everything is due again, the missed word first.
    cleanup();
    await open({ now: () => NOW + DAY_MS });
    expect(screen.getByRole('status').textContent).toBe('6 cards ready to practise today.');
    await startSession();
    expect(currentWord()).toBe('a2');
  });

  it('turns a page on each answer shown, and marks the round done inside the last answer', async () => {
    await save(['a1', 'a2']);
    await open();
    await startSession();
    await answerWithKeys('2');
    expect(answerShown).toHaveBeenCalledTimes(1);
    expect(practiceRoundDone).not.toHaveBeenCalled();
    await answerWithKeys('1');
    expect(practiceRoundDone).not.toHaveBeenCalled(); // the missed card comes back
    await answerWithKeys('2');
    expect(answerShown).toHaveBeenCalledTimes(3);
    expect(vi.mocked(practiceAnswered).mock.calls).toEqual([[true], [false], [true]]);
    expect(practiceRoundDone).toHaveBeenCalledTimes(1);
  });

  it('starts a new session from the end screen with the missed word first', async () => {
    await save(['a1', 'a2']);
    await open();
    await startSession();
    await answerWithKeys('1');
    await answerWithKeys('2');
    await answerWithKeys('2');
    await act(() => void fireEvent.click(screen.getByRole('button', { name: 'Practise again' })));
    expect(screen.getByRole('status').textContent).toBe('1 card ready to practise today.');
    await startSession();
    expect(currentWord()).toBe('a1');
  });

  it('stores the answer of a word found during the session to be a form of another under that dictionary form', async () => {
    // What actions.ts does when a level moves to a dictionary form.
    const stop = vocabulary.subscribe(({ language: lang, moved }) => {
      if (moved && moved.length > 0) moveRecords(lang, moved);
    });
    try {
      await save(['casa', 'hablaba']);
      // Looking "hablaba" up teaches that it is a form of "hablar" (the dictionary's form-of entry): its level moves there.
      vi.mocked(lookupWord).mockImplementation(async (lang, word) => {
        if (word === 'hablaba') forms.learn(lang, 'hablaba', 'hablar');
        return found(word);
      });
      await open();
      await startSession();
      await waitFor(() => expect(vocabulary.level('es', 'hablar')).toBe(1));
      // Miss the first card, know the other; the missed one comes back and is known.
      const first = currentWord();
      await answerWithKeys('1');
      await answerWithKeys('2');
      await answerWithKeys('2');
      expect(sessionSummary()).toMatch(/^Session done\. 2 words, 1 known, 1 missed\./);
      const kept = records('es');
      expect(Object.keys(kept).sort()).toEqual(['casa', 'hablar']);
      await act(() => void fireEvent.click(screen.getByRole('button', { name: 'Practise again' })));
      expect(screen.getByRole('status').textContent).toBe('1 card ready to practise today.');
      await startSession();
      expect(vocabulary.levelWord('es', currentWord()!)).toBe(vocabulary.levelWord('es', first!));
    } finally {
      stop();
    }
  });

  it('takes no more cards than the setting', async () => {
    practiceCards.value = 10;
    await save(Array.from({ length: 25 }, (_, i) => `w${i}`));
    await open();
    expect(screen.getByRole('status').textContent).toBe('This session: 10 of the 25 cards ready today.');
    await startSession();
    expect(screen.getByText('1 of 10')).toBeTruthy();
  });

  it('runs a session of twenty cards to its end', async () => {
    practiceDirection.value = 'mixed';
    await save(Array.from({ length: 25 }, (_, i) => `w${i}`));
    await open();
    await startSession();
    for (let i = 0; i < 20; i++) await answerWithKeys('2');
    expect(sessionSummary()).toBe('Session done. 20 words, 20 known, 0 missed.');
    expect(Object.keys(records('es'))).toHaveLength(20);
  });

  it('shows the meaning first with the word hidden, and the word on reveal', async () => {
    practiceDirection.value = 'meaning';
    await save(['casa']);
    await open({ sentenceFor: () => 'La casa es grande.' });
    await startSession();
    const definition = await screen.findByText(/meaning of/);
    expect(definition.textContent).toBe('noun meaning of ___, as in ___s');
    expect(document.querySelector('.practice-word')).toBeNull();
    expect(document.querySelector('.practice-sentence')?.textContent).toBe('La ___ es grande.');
    await act(() => void fireEvent.keyDown(document.activeElement!, { key: 'Enter' }));
    expect(currentWord()).toBe('casa');
    expect(document.querySelector('.practice-sentence mark')?.textContent).toBe('casa');
  });

  it('alternates the direction when mixed', async () => {
    practiceDirection.value = 'mixed';
    await save(['a1', 'a2']);
    await open();
    await startSession();
    expect(currentWord()).toBe('a1');
    await answerWithKeys('2');
    expect(document.querySelector('.practice-word')).toBeNull();
    await waitFor(() => expect(document.querySelector('.practice-defs li')?.textContent).toBe('noun meaning of ___, as in ___s'));
  });

  describe('the example sentence', () => {
    /** The real search for sentences (src/app/card-sentence.ts), not the tests' stand-in. */
    const realSentences = { sentenceFor: undefined };

    /** The book the reader has open (a writable signal in this file's stand-in for actions.ts). */
    const openBook = reader.book as unknown as { value: Book | null };

    afterEach(() => void (openBook.value = null));

    it('comes from where a printed form of the saved word was looked up', async () => {
      forms.learn('es', 'mirabas', 'mirar');
      recordEncounter('es', 'mirabas', { sentence: 'Tú mirabas el mar.', book: '', at: NOW });
      await save(['mirar']);
      await open(realSentences);
      await startSession();
      await waitFor(() => expect(document.querySelector('.practice-sentence')?.textContent).toBe('Tú mirabas el mar.'));
      expect(document.querySelector('.practice-mark')?.textContent).toBe('mirabas');
    });

    it('is blanked in its printed form while the word is the answer', async () => {
      practiceDirection.value = 'meaning';
      forms.learn('es', 'corrían', 'correr');
      recordEncounter('es', 'corrían', { sentence: 'Los niños corrían mucho.', book: '', at: NOW });
      await save(['correr']);
      await open(realSentences);
      await startSession();
      await waitFor(() => expect(document.querySelector('.practice-sentence')?.textContent).toBe('Los niños ___ mucho.'));
    });

    it('is found in the open book when the word was never looked up', async () => {
      forms.learn('es', 'bebí', 'beber');
      openBook.value = { sectionCount: 2, textBlocks: async (i: number) => (i === 0 ? ['Hola.'] : ['Ayer bebí agua fría. Hoy no.']) } as unknown as Book;
      await save(['beber']);
      await open(realSentences);
      await startSession();
      await waitFor(() => expect(document.querySelector('.practice-sentence')?.textContent).toBe('Ayer bebí agua fría.'));
    });

    it('is left out when none is found', async () => {
      await save(['nadie']);
      await open(realSentences);
      await startSession();
      await screen.findByRole('button', { name: /Show answer/ });
      expect(document.querySelector('.practice-sentence')).toBeNull();
    });
  });

  it('leaves the sentence out when the setting is off', async () => {
    practiceSentence.value = false;
    await save(['casa']);
    await open({ sentenceFor: () => 'La casa es grande.' });
    await startSession();
    expect(document.querySelector('.practice-sentence')).toBeNull();
  });

  it('lets a card without a definition be skipped, without scheduling it', async () => {
    vi.mocked(lookupWord).mockImplementation(async (_lang, word) => (word === 'xyz' ? { ok: false, reason: 'not-found' } : found(word)));
    await save(['xyz', 'casa']);
    await open();
    await startSession();
    await screen.findByText('No definition found.');
    expect(screen.queryByRole('button', { name: /Show answer/ })).toBeNull();
    await act(() => void fireEvent.click(screen.getByRole('button', { name: 'Skip' })));
    expect(currentWord()).toBe('casa');
    expect(records('es').xyz).toBeUndefined();
  });

  it('offers to try again when the dictionary cannot be reached', async () => {
    let offline = true;
    vi.mocked(lookupWord).mockImplementation(async (_lang, word) => (offline ? { ok: false, reason: 'offline' } : found(word)));
    await save(['casa']);
    await open();
    await startSession();
    await screen.findByText('Could not reach the dictionary.');
    offline = false;
    await act(() => void fireEvent.click(screen.getByRole('button', { name: 'Try again' })));
    await waitFor(() => expect(screen.getByRole('button', { name: /Show answer/ })).toBeTruthy());
    expect(vi.mocked(lookupWord)).toHaveBeenLastCalledWith('es', 'casa', { fresh: true });
  });

  it('marks a word known only when the setting is on and it was known from the last box', async () => {
    await save(['casa', 'perro']);
    saveRecord('es', 'casa', { box: 5, due: NOW - 1 });
    saveRecord('es', 'perro', { box: 4, due: NOW - 1 });
    await open();
    await startSession();
    await answerWithKeys('2');
    await answerWithKeys('2');
    expect(vocabulary.level('es', 'casa')).toBe(1);

    practiceSetsLevel.value = true;
    saveRecord('es', 'casa', { box: 5, due: NOW - 1 });
    saveRecord('es', 'perro', { box: 4, due: NOW - 1 });
    await act(() => void fireEvent.click(screen.getByRole('button', { name: 'Practise again' })));
    await startSession();
    await answerWithKeys('2');
    await answerWithKeys('2');
    await waitFor(() => expect(vocabulary.level('es', 'casa')).toBe(2));
    expect(vocabulary.level('es', 'perro')).toBe(1);
  });

  it('ignores and drops the records of words no longer saved', async () => {
    await save(['casa']);
    saveRecord('es', 'perro', { box: 0, due: NOW - 1, missed: true });
    await open();
    expect(screen.getByRole('status').textContent).toBe('1 card ready to practise today.');
    await startSession();
    expect(currentWord()).toBe('casa');
    expect(JSON.parse(localStorage.getItem(PRACTICE_KEY)!).es.perro).toBeUndefined();
  });

  it('closes with Escape', async () => {
    modal.value = 'practice';
    await open();
    await act(() => void fireEvent.keyDown(document.body, { key: 'Escape' }));
    expect(modal.value).toBeNull();
  });
});

describe('practice settings', () => {
  /** Opens a pill on the Study page and picks one of its options. */
  async function choose(pill: RegExp, option: string) {
    await act(() => void fireEvent.click(screen.getByRole('button', { name: pill })));
    await act(() => void fireEvent.click(screen.getByRole('menuitemradio', { name: new RegExp(option) })));
  }

  it('has cards per session, the front, the sentence and level changes as pills on the Study page, stored when changed', async () => {
    const { requestSettingsPlace } = await import('../src/app/settings-book');
    requestSettingsPlace({ page: 'study' });
    render(<App />);
    await act(() => void (modal.value = 'settings'));
    await screen.findByRole('heading', { name: 'Practice' });
    expect(screen.getByRole('button', { name: 'Cards per session: 20 cards' })).toBeTruthy();
    await choose(/^Cards per session/, '10 cards');
    expect(practiceCards.value).toBe(10);
    await choose(/^Front of a card/, 'meaning first');
    expect(practiceDirection.value).toBe('meaning');
    expect(localStorage.getItem('hilight-practice-direction')).toBe('meaning');
    await choose(/^Sentence on cards/, 'no sentence');
    expect(localStorage.getItem('hilight-practice-sentence')).toBe('off');
    expect(screen.getByRole('button', { name: 'Answers change levels: leave its level alone' })).toBeTruthy();
    await choose(/^Answers change levels/, 'move it to');
    expect(practiceSetsLevel.value).toBe(true);
  });
});

describe('phrases in practice', () => {
  const phrase = (words: string[], translation: string | null, saved: string) => ({
    language: 'es',
    id: words.join(' '),
    text: words.join(' '),
    words,
    translation,
    sentence: `Y el suelo ${words.join(' ')} de pasos.`,
    book: null,
    level: 1 as const,
    saved,
  });

  beforeEach(async () => {
    practiceSentence.value = false;
    await phraseStore.put(phrase(['no', 'mostraba', 'señales'], 'showed no signs', '2026-11-01T00:00:00Z'));
    await phraseStore.put(phrase(['de', 'vez'], null, '2026-11-02T00:00:00Z'));
  });

  afterEach(async () => {
    for (const row of phraseStore.list('es')) await phraseStore.remove('es', row.id);
    practicePhrases.value = 'after';
  });

  const cardText = () => document.querySelector('.practice-card')?.textContent ?? '';

  it('come after the words by default: the phrase, then the translation saved with it; answers go to their own records', async () => {
    await save(['casa']);
    await open();
    expect(screen.getByRole('status').textContent).toBe('3 cards ready to practise today.');
    await startSession();
    expect(currentWord()).toBe('casa');
    await answerWithKeys('2');
    expect(currentWord()).toBe('no mostraba señales');
    await act(() => void fireEvent.keyDown(document.activeElement ?? document.body, { key: ' ' }));
    expect(cardText()).toContain('showed no signs');
    await act(() => void fireEvent.keyDown(document.body, { key: '1' }));
    expect(records('es', PHRASE_PRACTICE_KEY)['no mostraba señales']).toEqual({ box: 0, due: NOW, missed: true });
    expect(records('es')['no mostraba señales']).toBeUndefined();
    expect(currentWord()).toBe('de vez');
    await act(() => void fireEvent.keyDown(document.activeElement ?? document.body, { key: ' ' }));
    expect(cardText()).toContain('No translation was saved for this phrase.');
    expect(vocabulary.level('es', 'mostraba')).toBe(0);
  });

  it('mixed: a word and a phrase in turn; off: words alone', async () => {
    await save(['casa', 'perro']);
    practicePhrases.value = 'mixed';
    await open();
    await startSession();
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) {
      seen.push(currentWord()!);
      await answerWithKeys('2');
    }
    expect(seen).toEqual(['casa', 'no mostraba señales', 'perro', 'de vez']);
    cleanup();
    practicePhrases.value = 'off';
    localStorage.removeItem(PRACTICE_KEY);
    localStorage.removeItem(PHRASE_PRACTICE_KEY);
    await open();
    expect(screen.getByRole('status').textContent).toBe('2 cards ready to practise today.');
    expect(localStorage.getItem(PRACTICE_PHRASES_KEY)).toBe('off');
  });
});
