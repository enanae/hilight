/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { findDialog } from './find-dialog';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/app/App';
import { loadReadingPart } from '../src/app/reading-part-loader';
import { reader } from '../src/app/book-reader';
import { PracticeView } from '../src/app/components/PracticeView';
import { language, levels, modal, panel, practiceRoundWords, toasts } from '../src/app/state';
import { practiceRound, roundLabel } from '../src/app/practice-round';
import { warmUpRequest, type PagesAhead } from '../src/app/warm-up';
import { lookupWord } from '../src/dictionary/lookup';
import { memoryKey, remember, sourceOf } from '../src/dictionary/definition-memory';
import { DEFAULT_LEVELS, type LevelConfig } from '../src/levels/config';
import { answerAtStep, DAY_MS } from '../src/practice/schedule';
import { newADay, pauseAbove } from '../src/practice/new-words';
import { chosenStartSteps, practiceMovesLevels, practicePhrases, sessionSize } from '../src/practice/settings';
import { PHRASE_PRACTICE_KEY, PRACTICE_KEY, loadPractice, moveRecords, records, saveRecord, storedRecords } from '../src/practice/store';
import { phraseStore } from '../src/phrases/store';
import { forms } from '../src/phrases/forms';
import { answerShown, practiceAnswered, practiceRoundDone } from '../src/app/sound-feedback';
import type { Book, LookupResult } from '../src/types';
import { vocabulary } from '../src/vocab/vocabulary';
import { notes } from '../src/notes/notes';
import { pickSense, pickedSense } from '../src/app/sense-picks';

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
  language.value = 'es';
  levels.value = DEFAULT_LEVELS;
  sessionSize.value = 5;
  chosenStartSteps.value = {};
  practicePhrases.value = 'mixed';
  practiceMovesLevels.value = true;
  newADay.value = 5;
  pauseAbove.value = 40;
  vi.mocked(lookupWord).mockImplementation(async (_lang, word) => found(word));
  await loadPractice();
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
  // Practice opens before its words are read, and Start comes with them.
  const button = await screen.findByRole('button', { name: /^(Start|Warm up) with/ });
  await act(() => void fireEvent.click(button));
  // Every word of the session is looked up when it starts.
  await lookupsSettle();
}

const choices = () => [...document.querySelectorAll<HTMLButtonElement>('.practice-choice')].map((b) => b.textContent!.replace(/^\d\s*/, ''));

/** Answer the card shown: at Recognise pick the right meaning (or a wrong one) and press Next; else Knew it or Did not know. */
async function answer(knew: boolean): Promise<void> {
  const word = currentWord()!;
  if (document.querySelector('.practice-choice')) {
    const pick = choices().find((c) => (c === `${word}-meaning`) === knew)!;
    await act(() => void fireEvent.click(screen.getByRole('button', { name: new RegExp(pick) })));
    await act(() => void fireEvent.click(screen.getByRole('button', { name: /^Next/ })));
  } else {
    // The answer shows first; only then do Did not know and Knew it take the band (GP4).
    const show = document.querySelector<HTMLButtonElement>('.practice-actions .practice-show');
    if (show) await act(() => void fireEvent.click(show));
    await act(() => void fireEvent.click(screen.getByRole('button', { name: knew ? /^Knew it/ : /^Did not know/ })));
  }
}

const dots = () => [...document.querySelectorAll('.practice-dots .practice-dot')].map((dot) => `${dot.className.replace('practice-dot ', '')}:${dot.getAttribute('data-step')}`);
/** The words at a session's end by the step they stand on, as heard, each with its arrow. */
const onStairs = () =>
  Object.fromEntries([...document.querySelectorAll('.word-stairs-words[role="group"]')].map((step) => [step.getAttribute('aria-label'), [...step.querySelectorAll('.word-stairs-word')].map((word) => word.textContent).sort()]));
const endRows = () => [...document.querySelectorAll('.practice-end-row')].map((row) => row.textContent);

describe('practice: the start page round (walks of 21 Dec 2026)', () => {
  it('offers the new words from reading, never the pile, and starts them at once', async () => {
    await save(['casa', 'perro', 'gato']);
    await loadPractice();
    const round = practiceRound('es', NOW)!;
    expect(round).toMatchObject({ due: 0, waiting: 3 });
    expect(round.words).toHaveLength(3);
    expect(roundLabel(round)).toBe('Review the 3 new words from your reading');
    practiceRoundWords.value = round.words;
    await open();
    await waitFor(() => expect(currentWord()).not.toBeNull());
    expect(round.words).toContain(currentWord());
    expect(practiceRoundWords.value).toBeNull();
  });

  it('offers the words due first, at most 20, and says so without the size of the pile', async () => {
    const words = Array.from({ length: 30 }, (_, i) => `palabra${i}`);
    await save(words);
    for (const word of words) saveRecord('es', word, { box: 1, due: NOW - DAY_MS, step: 0, level: 1 });
    await loadPractice();
    const round = practiceRound('es', NOW)!;
    expect(round).toMatchObject({ due: 20 });
    expect(roundLabel(round)).toBe('Review 20 words that are due');
    expect(roundLabel({ due: 0, words: words.slice(0, 20), waiting: 34 })).toBe('Review 20 new words from your reading');
    expect(roundLabel({ due: 0, words: ['casa'], waiting: 1 })).toBe('Review the new word from your reading');
    expect(roundLabel({ due: 1, words: ['casa'], waiting: 3 })).toBe('Review 1 word that is due');
  });

  describe('with words due and new words waiting', () => {
    const named = (name: string, count: number) => Array.from({ length: count }, (_, i) => `${name}${i}`);

    async function roundWith(dueCount: number, newCount: number) {
      const due = named('repaso', dueCount);
      await save([...due, ...named('nueva', newCount)]);
      for (const word of due) saveRecord('es', word, { box: 1, due: NOW - DAY_MS, step: 0, level: 1 });
      await loadPractice();
      const round = practiceRound('es', NOW)!;
      return { round, due: round.words.filter((w) => w.startsWith('repaso')).length, fresh: round.words.filter((w) => w.startsWith('nueva')).length };
    }

    it('adds the new words of the day after the few that are due, and no more', async () => {
      const { round, due, fresh } = await roundWith(3, 30);
      expect({ due, fresh }).toEqual({ due: 3, fresh: 5 });
      expect(roundLabel(round)).toBe('Review 3 words that are due and 5 new words');
    });

    it('fills the places the due words leave with new ones, after them, for a reader who takes 20 new words a day', async () => {
      newADay.value = 20;
      const { round, due, fresh } = await roundWith(3, 30);
      expect({ due, fresh }).toEqual({ due: 3, fresh: 17 });
      expect(round.words.slice(0, 3).every((w) => w.startsWith('repaso'))).toBe(true);
      expect(roundLabel(round)).toBe('Review 3 words that are due and 17 new words');
    });

    it('keeps places for the new words of the day when the due ones would fill the round', async () => {
      expect(await roundWith(40, 30)).toMatchObject({ due: 15, fresh: 5 });
    });

    it('gives new words at most half of a round when many are due', async () => {
      newADay.value = 20;
      expect(await roundWith(30, 30)).toMatchObject({ due: 10, fresh: 10 });
    });

    it('brings no new words to a reader who chose None', async () => {
      newADay.value = 0;
      expect(await roundWith(3, 30)).toMatchObject({ due: 3, fresh: 0 });
    });

    it('pauses new words where the reader chose, or never', async () => {
      pauseAbove.value = 20;
      expect(await roundWith(21, 30)).toMatchObject({ due: 20, fresh: 0 });
      pauseAbove.value = 'never';
      expect(await roundWith(90, 30)).toMatchObject({ due: 15, fresh: 5 });
    });

    it('counts the new words already practised today, and starts again the next day', async () => {
      const { round } = await roundWith(0, 30);
      expect(round.words).toHaveLength(5);
      for (const word of round.words.slice(0, 3)) saveRecord('es', word, answerAtStep(undefined, true, NOW, 1, 1));
      expect(practiceRound('es', NOW)?.words).toHaveLength(2);
      for (const word of round.words.slice(3)) saveRecord('es', word, answerAtStep(undefined, false, NOW, 0, 1));
      expect(practiceRound('es', NOW)).toBeNull();
      expect(practiceRound('es', NOW + DAY_MS)).toMatchObject({ due: 5, words: { length: 10 } });
    });

    it('gives the places not needed for new words to due ones', async () => {
      expect(await roundWith(30, 2)).toMatchObject({ due: 18, fresh: 2 });
    });

    it('leaves a word missed today for another day, as the end of Practice says', async () => {
      await save(['casa', 'gato']);
      saveRecord('es', 'casa', { box: 0, due: NOW - 60_000, missed: true, step: 0, level: 1 });
      await loadPractice();
      expect(practiceRound('es', NOW)!.words).toEqual(['gato']);
      expect(practiceRound('es', NOW + DAY_MS)!.words).toEqual(['casa', 'gato']);
    });

    it('names one word of a kind as one', () => {
      expect(roundLabel({ due: 1, words: ['casa', 'gato'], waiting: 2 })).toBe('Review 1 word that is due and 1 new word');
    });

    it('takes only due words while more than two rounds of them wait, so that they do not pile up', async () => {
      const { round, due, fresh } = await roundWith(41, 30);
      expect({ due, fresh }).toEqual({ due: 20, fresh: 0 });
      expect(roundLabel(round)).toBe('Review 20 words that are due');
    });
  });

  it('leaves a word missed today for another day, as "Done for today" says', async () => {
    await save(['casa']);
    saveRecord('es', 'casa', { box: 0, due: NOW, missed: true, step: 0, level: 1 });
    await loadPractice();
    expect(practiceRound('es', NOW)).toBeNull();
    expect(practiceRound('es', NOW + DAY_MS)).toMatchObject({ words: ['casa'], due: 1 });
  });

  it('offers nothing with nothing to practise', async () => {
    expect(practiceRound('es', NOW)).toBeNull();
  });
});

describe('practice: the start', () => {
  it('opens from the vocabulary panel', async () => {
    render(<App />);
    await act(() => void (panel.value = 'vocab'));
    const button = await screen.findByRole('button', { name: 'Practice' });
    await act(() => void fireEvent.click(button));
    expect(modal.value).toBe('practice');
    expect(await findDialog('Practice')).toBeTruthy();
  });

  it('offers the words never practised, named so while none are due, without a book, 5, 12, 20 or All, and names on Start the number it gives (story M8, R21 D)', async () => {
    await save(['casa', 'perro', 'gato']);
    await open();
    expect(screen.queryByRole('button', { name: /Warm up for the next pages/ })).toBeNull();
    // Nothing missed often yet: that source is not offered.
    expect(screen.queryByRole('button', { name: /Words you often miss/ })).toBeNull();
    expect(screen.getByRole('button', { name: /Words not practised yet/ }).getAttribute('aria-pressed')).toBe('true');
    const sizes = screen.getByRole('group', { name: 'How many words?' });
    // Three are waiting, never practised: none is due, so All takes all three, and 5, 12 and 20 would give no more,
    // so they are greyed out (GP2). All was greyed out here before, so a tap on it did nothing (walks of 21 Dec 2026).
    const cells = [...sizes.querySelectorAll('button')];
    expect(cells.map((b) => b.textContent)).toEqual(['5', '12', '20', 'All']);
    expect(cells.map((b) => b.disabled)).toEqual([true, true, true, false]);
    expect(cells[3]!.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Start with 3 words' })).toBeTruthy();
    // No count of the words due on the start screen (TP7): Start says how many the session gives.
    expect(document.querySelector('.practice-due')).toBeNull();
    // No sentence explains the row: it agrees with the button (GP2).
    expect(screen.queryByText(/This session is shorter/)).toBeNull();
  });

  it('counts as due only the words whose practice has come, says how many before Start, and All takes just those (R22 lucia-1, graham-4)', async () => {
    await save(['casa', 'perro', 'gato', 'mesa', 'silla']);
    // casa and perro are due again, gato not yet; mesa and silla were never practised.
    saveRecord('es', 'casa', { box: 1, due: NOW - DAY_MS, step: 0, level: 1 });
    saveRecord('es', 'perro', { box: 0, due: NOW, missed: true, step: 0, level: 1 });
    saveRecord('es', 'gato', { box: 2, due: NOW + DAY_MS, step: 0, level: 1 });
    sessionSize.value = 'all';
    // The clock at the test's own day: on the real day, two weeks after NOW, the line also said "Some have waited
    // since 25 November", which failed every deploy from 9 Dec.
    vi.useFakeTimers({ toFake: ['Date'], now: NOW });
    try {
      await open();
    } finally {
      vi.useRealTimers();
    }
    expect(document.querySelector('.practice-due')).toBeNull();
    const cells = [...screen.getByRole('group', { name: 'How many words?' }).querySelectorAll('button')];
    // 5 takes all four waiting; All the two due.
    expect(cells.map((b) => b.disabled)).toEqual([false, true, true, false]);
    expect(cells[3]!.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Start with 2 words' })).toBeTruthy();
    await act(() => void fireEvent.click(cells[0]!));
    expect(screen.getByRole('button', { name: 'Start with 4 words' })).toBeTruthy();
  });

  it('offers the words you often miss, drawn as missed dots, and practises just those, due or not (R21 D)', async () => {
    await save(['casa', 'perro', 'gato']);
    // perro was missed twice lately and is not due; gato was missed once.
    saveRecord('es', 'perro', { box: 1, due: NOW + DAY_MS, step: 0, level: 1, answers: 'mrmr' });
    saveRecord('es', 'gato', { box: 0, due: NOW, missed: true, step: 0, level: 1, answers: 'rm' });
    await open();
    const row = screen.getByRole('button', { name: /Words you often miss/ });
    expect(row.querySelectorAll('.practice-dot.missed')).toHaveLength(3);
    await act(() => void fireEvent.click(row));
    expect(row.getAttribute('aria-pressed')).toBe('true');
    const cells = [...screen.getByRole('group', { name: 'How many words?' }).querySelectorAll('button')];
    expect(cells.map((b) => b.textContent)).toEqual(['5', '12', '20', 'All']);
    await start();
    expect(currentWord()).toBe('perro');
    expect(dots()).toHaveLength(1);
  });

  it('says when there are no saved words, and when nothing is due, without a count', async () => {
    await open();
    expect(screen.getByText('Spanish words you mark will show up here.')).toBeTruthy();
    // A next step where Start will be: without a book open, the language's starter book.
    expect(screen.getByRole('button', { name: 'Start with a book' })).toBeTruthy();
    cleanup();
    await save(['casa']);
    // Practised two days ago, and due tomorrow.
    saveRecord('es', 'casa', { box: 2, due: NOW + DAY_MS });
    await open();
    expect(screen.getByRole('status').textContent).toBe('Nothing to practise right now.');
    // No greyed Start: the line says why there is nothing to start (story M8, edge paths rare 6).
    expect(screen.queryByRole('button', { name: /^Start/ })).toBeNull();
  });

  it('is shorter, with no message, when fewer words are due than chosen', async () => {
    await save(['a1', 'a2']);
    await open();
    expect(screen.getByRole('button', { name: 'Start with 2 words' })).toBeTruthy();
    await start();
    expect(dots()).toHaveLength(2);
  });

  it('closes with Escape', async () => {
    modal.value = 'practice';
    await open();
    await act(() => void fireEvent.keyDown(screen.getByRole('dialog', { name: 'Practice' }).querySelector('.practice')!, { key: 'Escape' }));
    expect(modal.value).toBe(null);
  });
});

describe('practice: Choose (CH1-CH3)', () => {
  it('asks a word at Choose to pick it, in the sentence\'s form, from the reader\'s own words; a right pick moves it to Produce', async () => {
    await save(['hablar', 'vivir', 'mirar']);
    saveRecord('es', 'hablar', { box: 2, due: NOW, step: 2, level: 1 });
    for (const later of ['vivir', 'mirar']) saveRecord('es', later, { box: 3, due: NOW + 10 * DAY_MS, step: 0, level: 1 });
    await open({ sentenceFor: () => 'Tomás quiere hablar poco.', bookWordsFor: async () => [] });
    await start();
    await waitFor(() => expect(document.querySelectorAll('.practice-choice')).toHaveLength(3));
    // The card came after its words were found, outside a reader's action: its keys are listened for after a frame.
    await act(() => new Promise((done) => setTimeout(done, 50)));
    expect(document.querySelector('.practice-step')?.textContent).toBe('Choose');
    expect(dots()).toEqual(['now:2']);
    expect(choices().sort()).toEqual(['hablar', 'mirar', 'vivir']);
    const right = choices().indexOf('hablar') + 1;
    await act(() => void fireEvent.keyDown(document.body, { key: String(right) }));
    // The right word drops into the blank, wearing its level.
    expect(document.querySelector('.practice-sentence .practice-mark')?.textContent).toBe('hablar');
    await act(() => void fireEvent.keyDown(document.body, { key: 'Enter' }));
    expect(records('es').hablar).toMatchObject({ step: 3, level: 1 });
    // Produce is stored under the code it had before Choose came.
    expect(storedRecords(PRACTICE_KEY).es!.hablar!.step).toBe(2);
    expect(onStairs()).toEqual({ 'Known after 3 more right answers': ['hablar↑'] });
  });

  it('never offers a grammar word beside a noun, though "a" has a noun\'s table, for the letter (Ane, 10 Dec)', async () => {
    await save(['casa']);
    saveRecord('es', 'casa', { box: 2, due: NOW, step: 2, level: 1 });
    // The book's words: "a" first, so that it would be taken; their word classes are not known on this device.
    await open({ sentenceFor: () => 'Marta vivía en una casa pequeña.', bookWordsFor: async () => ['a', 'carta', 'ventana'] });
    await start();
    await waitFor(() => expect(document.querySelectorAll('.practice-choice')).toHaveLength(3));
    expect(choices().sort()).toEqual(['carta', 'casa', 'ventana']);
  });

  it('skips Choose for a phrase: it goes from Remember straight to Produce', async () => {
    await phraseStore.put({ id: 'de nuevo', language: 'es', text: 'de nuevo', level: 1, sentence: 'Lo hizo de nuevo.', translation: 'again', created: NOW } as never);
    saveRecord('es', 'de nuevo', { box: 1, due: NOW, step: 1, level: 1 }, PHRASE_PRACTICE_KEY);
    await open();
    await start();
    await answer(true);
    expect(records('es', PHRASE_PRACTICE_KEY)['de nuevo']).toMatchObject({ step: 3 });
  });
});

describe('practice: three steps', () => {
  it('Recognise: the word and three meanings, two of them other saved words\'; the right pick moves it to Remember', async () => {
    await save(['casa', 'perro', 'gato']);
    await open({ sentenceFor: (word) => `La ${word} es grande.` });
    await start();
    expect(currentWord()).toBe('casa');
    expect(document.querySelector('.practice-mark')?.textContent).toBe('casa');
    expect(new Set(choices())).toEqual(new Set(['casa-meaning', 'perro-meaning', 'gato-meaning']));
    expect((screen.getByRole('button', { name: /^Next/ }) as HTMLButtonElement).disabled).toBe(true);
    await act(() => void fireEvent.keyDown(document.body, { key: String(choices().indexOf('casa-meaning') + 1) }));
    expect(document.querySelector('.practice-choice.right')?.textContent).toContain('casa-meaning');
    expect(answerShown).toHaveBeenCalledTimes(1);
    await act(() => void fireEvent.keyDown(document.body, { key: 'Enter' }));
    expect(records('es').casa).toEqual({ box: 1, due: NOW + DAY_MS, step: 1, level: 1, answers: 'r', first: NOW });
    expect(currentWord()).toBe('perro');
  });

  it("Recognise for a new reader with one saved word: the wrong choices come from the book's own words of the same kind, kept on this device (Ane, 10 Dec)", async () => {
    const keep = (word: string, partOfSpeech: string) =>
      remember(memoryKey(sourceOf('es').source, 'es', word), { word, phonetic: '', definitions: [{ partOfSpeech, text: `${word}-meaning` }] });
    keep('mesa', 'noun');
    keep('silla', 'noun');
    keep('correr', 'verb');
    await save(['casa']);
    await open({ sentenceFor: (word) => `La ${word} es grande.`, bookWordsFor: async () => ['casa', 'mesa', 'silla', 'correr', 'rojo'] });
    await start();
    await lookupsSettle();
    expect(currentWord()).toBe('casa');
    // Nouns only: correr is a verb, and rojo has no definition kept.
    expect(new Set(choices())).toEqual(new Set(['casa-meaning', 'mesa-meaning', 'silla-meaning']));
  });

  it('a wrong pick at Recognise keeps it at Recognise, due again', async () => {
    await save(['casa', 'perro', 'gato']);
    await open();
    await start();
    await answer(false);
    expect(records('es').casa).toEqual({ box: 0, due: NOW, missed: true, step: 0, level: 1, answers: 'm', first: NOW });
  });

  it('Remember: the word, the meaning shown in its room on a tap of the card; Knew it moves it to Say it', async () => {
    await save(['casa']);
    saveRecord('es', 'casa', { box: 1, due: NOW, step: 1, level: 1 });
    await open();
    await start();
    expect(currentWord()).toBe('casa');
    expect(screen.queryByText('casa-meaning')).toBeNull();
    // Before the answer shows, the band holds only the button that shows it: no grading yet (GP4).
    expect(screen.getByRole('button', { name: 'Show the definition' }).classList.contains('btn-primary')).toBe(true);
    expect(screen.queryByRole('button', { name: /^Knew it/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Did not know/ })).toBeNull();
    await act(() => void fireEvent.keyDown(document.body, { key: '2' }));
    expect(records('es').casa?.step).toBe(1);
    await act(() => void fireEvent.click(document.querySelector('.practice-card')!));
    expect(screen.getByText('casa-meaning')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Show the definition' })).toBeNull();
    expect(screen.getByRole('button', { name: /^Knew it/ })).toBeTruthy();
    await act(() => void fireEvent.keyDown(document.body, { key: '2' }));
    expect(records('es').casa).toEqual({ box: 2, due: NOW + 3 * DAY_MS, step: 2, level: 1, answers: 'r' });
  });

  it('Produce: the meaning and the sentence with the word blanked; a tap fills it; a miss goes back to Choose', async () => {
    await save(['casa']);
    saveRecord('es', 'casa', { box: 2, due: NOW, step: 3, level: 1 });
    await open({ sentenceFor: (word) => `La ${word} es grande.` });
    await start();
    expect(currentWord()).toBeNull();
    // The word is hidden in its meaning too.
    expect(document.querySelector('.practice-meaning')?.textContent).toBe('___-meaning');
    expect(document.querySelector('.practice-sentence .practice-blank')).toBeTruthy();
    await act(() => void fireEvent.click(screen.getByRole('button', { name: 'Show the word' })));
    expect(document.querySelector('.practice-sentence')?.textContent).toContain('La casa es grande.');
    expect(document.querySelector('.practice-sentence .practice-blank')).toBeNull();
    await answer(false);
    // The answer is kept for the form the card asked for too, which picks the next one (form-rotation.ts).
    expect(records('es').casa).toEqual({ box: 0, due: NOW, missed: true, step: 2, level: 1, answers: 'm', forms: { casa: 'm' }, lastForm: 'casa' });
  });

  it('Produce asks for another form met in the chapters read, once a form was answered right (Ane, 10 Dec)', async () => {
    await save(['casa']);
    saveRecord('es', 'casa', { box: 2, due: NOW, step: 3, level: 1, forms: { casa: 'r' }, lastForm: 'casa' });
    const formsFor = vi.fn(async () => [
      { form: 'casa', sentence: 'La casa es grande.', recency: 2 },
      { form: 'casas', sentence: 'Las casas son blancas.', recency: 1 },
    ]);
    vi.spyOn(vocabulary, 'levelWord').mockImplementation((_lang, word) => (word === 'casas' ? 'casa' : word));
    await open({ sentenceFor: (word) => `La ${word} es grande.`, formsFor });
    await start();
    // The gap says which form it asks for: its sentence used to show "casas" before Show the word.
    await waitFor(() => expect(document.querySelector('.practice-sentence')?.textContent).toBe('Las plural son blancas.'));
    await act(() => void fireEvent.click(screen.getByRole('button', { name: 'Show the word' })));
    expect(document.querySelector('.practice-sentence')?.textContent).toBe('Las casas son blancas.');
    await answer(true);
    expect(records('es').casa).toMatchObject({ forms: { casa: 'r', casas: 'r' }, lastForm: 'casas' });
  });

  it('1 on a card not yet turned over shows its meaning first, and grades nothing (FS6, GP4)', async () => {
    await save(['casa', 'perro']);
    saveRecord('es', 'casa', { box: 1, due: NOW, step: 1, level: 1 });
    await open();
    await start();
    expect(currentWord()).toBe('casa');
    await act(() => void fireEvent.keyDown(document.body, { key: '1' }));
    expect(screen.getByText('casa-meaning')).toBeTruthy();
    expect(records('es').casa?.step).toBe(1);
    expect(screen.getByRole('button', { name: /^Did not know/ })).toBeTruthy();
    await act(() => void fireEvent.keyDown(document.body, { key: '1' }));
    expect(records('es').casa).toEqual({ box: 0, due: NOW, missed: true, step: 0, level: 1, answers: 'm' });
    expect(currentWord()).not.toBe('casa');
  });

  it('Did not know on a card already turned over goes on at once', async () => {
    await save(['casa', 'perro']);
    saveRecord('es', 'casa', { box: 1, due: NOW, step: 1, level: 1 });
    await open();
    await start();
    await act(() => void fireEvent.keyDown(document.body, { key: ' ' }));
    await act(() => void fireEvent.keyDown(document.body, { key: '1' }));
    expect(records('es').casa?.missed).toBe(true);
    expect(screen.queryByRole('button', { name: /^Next/ })).toBeNull();
  });

  it('a session takes the focus from the close button, so Space turns the first card over and never closes it (FS8)', async () => {
    await save(['casa']);
    saveRecord('es', 'casa', { box: 1, due: NOW, step: 1, level: 1 });
    await open();
    await start();
    expect(document.activeElement).toBe(document.querySelector('.practice'));
    await act(() => void fireEvent.keyDown(document.activeElement!, { key: ' ' }));
    expect(screen.getByText('casa-meaning')).toBeTruthy();
  });

  it('a missed card\'s dot is hollow, not green, and the dot of the card shown now opens into its step\'s name (FS5, FS10, R21 C)', async () => {
    await save(['casa', 'perro', 'gato']);
    await open();
    await start();
    const now = document.querySelector('.practice-dots .practice-now')!;
    expect(now.querySelector('.practice-dot.now')).toBeTruthy();
    expect(now.querySelector('.practice-step')!.textContent).toMatch(/^(Recognise|Remember|Produce)$/);
    // The name is in the row only: the card does not repeat it under the word, and no count is shown.
    expect(document.querySelectorAll('.practice-step')).toHaveLength(1);
    expect(document.querySelector('.practice-dots')!.textContent).not.toMatch(/\d/);
    expect(document.querySelector('.practice-dots-key')).toBeNull();
    await answer(false);
    expect(dots()[0]).toBe('missed:0');
  });

  it('the end screen draws every word on stairs up to Known, one step for each right answer it takes', async () => {
    await save(['casa', 'perro', 'gato', 'mesa']);
    saveRecord('es', 'casa', { box: 1, due: NOW, step: 1, level: 1 });
    saveRecord('es', 'perro', { box: 3, due: NOW, step: 3, level: 1, passes: 1 });
    saveRecord('es', 'gato', { box: 1, due: NOW, step: 1, level: 1 });
    saveRecord('es', 'mesa', { box: 0, due: NOW, step: 0, level: 1 });
    await open();
    await start();
    const missed = ['gato', 'mesa'];
    for (let i = 0; i < 12 && !document.querySelector('.practice-end'); i++) await answer(!missed.includes(currentWord() ?? ''));
    expect(document.querySelectorAll('.word-stairs-step')).toHaveLength(6);
    // mesa was at the start, and stays there.
    expect(onStairs()).toEqual({ 'Known after 1 more right answer': ['perro↑'], 'Known after 4 more right answers': ['casa↑'], 'Known after 6 more right answers': ['gato↓', 'mesa'] });
    expect(screen.getByRole('img', { name: 'went down a step' }).closest('.word-stairs-word')!.textContent).toBe('gato↓');
  });

  it('Previous goes back to the card before, shown as it was answered; its dot and record as they were until it is answered again (Ane, 10 Dec)', async () => {
    await save(['casa', 'perro']);
    saveRecord('es', 'casa', { box: 1, due: NOW, step: 1, level: 1 });
    await open();
    await start();
    const previous = () => screen.getByRole('button', { name: 'Previous card' }) as HTMLButtonElement;
    // On the first card Previous is greyed out, keeping its room at the start of the band beside the main button.
    expect(previous().disabled).toBe(true);
    expect(previous().closest('.practice-actions')?.querySelector('.practice-show')).toBeTruthy();
    await act(() => void fireEvent.click(document.querySelector('.practice-card')!));
    await act(() => void fireEvent.click(screen.getByRole('button', { name: /^Knew it/ })));
    expect(records('es').casa?.step).toBe(2);
    expect(currentWord()).toBe('perro');
    // No message line names the answer, and no Undo is offered: the dots show how the card went.
    expect(document.querySelector('.message-line')).toBeNull();
    expect(screen.queryAllByRole('button', { name: /^Undo/ })).toHaveLength(0);
    expect(previous().disabled).toBe(false);
    await act(() => void fireEvent.click(previous()));
    // The card as it was answered ("what i picked should be marked"): its definition shown, Knew it marked.
    expect(currentWord()).toMatch(/^casa/);
    expect(document.querySelector('.practice-answer')).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Knew it/ }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: /^Did not know/ }).getAttribute('aria-pressed')).toBe('false');
    expect(records('es').casa).toEqual({ box: 1, due: NOW, step: 1, level: 1 });
    expect(dots()[0]).toBe('now:1');
    expect(previous().disabled).toBe(true);
    // Answered again, it counts once.
    await act(() => void fireEvent.click(screen.getByRole('button', { name: /^Knew it/ })));
    expect(records('es').casa?.step).toBe(2);
    expect(currentWord()).toBe('perro');
    expect(screen.getByRole('button', { name: /^Show the/ })).toBeTruthy();
  });

  it('Previous from the end screen, and Backspace; a word never practised has no record again', async () => {
    await save(['casa']);
    await open();
    await start();
    await answer(true);
    expect(screen.getByText('Done for today')).toBeTruthy();
    expect(records('es').casa).toBeDefined();
    // The end keeps Previous at the band's start, where it was on every card; alone there, it names its card.
    const previous = screen.getByRole('button', { name: 'Back to casa, the card before' });
    expect(previous.closest('.practice-end-actions')).toBeTruthy();
    expect(previous.textContent).toBe('Back to casa');
    await act(() => void fireEvent.click(previous));
    expect(currentWord()).toMatch(/^casa/);
    await answer(true);
    await act(() => void fireEvent.keyDown(document.body, { key: 'Backspace' }));
    expect(currentWord()).toMatch(/^casa/);
    expect(records('es').casa).toBeUndefined();
  });

  it('skips Recognise for a word with no definition found', async () => {
    vi.mocked(lookupWord).mockImplementation(async (_lang, word) => (word === 'casa' ? { ok: false, reason: 'not-found' } : found(word)));
    await save(['casa', 'perro', 'gato']);
    await open();
    await start();
    expect(document.querySelector('.practice-choice')).toBeNull();
    await act(() => void fireEvent.click(screen.getByRole('button', { name: 'Show the definition' })));
    expect(screen.getByText('No definition was found.')).toBeTruthy();
    await answer(true);
    expect(records('es').casa?.step).toBe(2);
  });

  it("shows the reader's own note on the card, in place of a definition when there is none, else under it (R23 nina-4, jiwoo-10)", async () => {
    vi.mocked(lookupWord).mockImplementation(async (_lang, word) => (word === 'casa' ? { ok: false, reason: 'not-found' } : found(word)));
    await notes.load('es');
    await notes.set('es', 'casa', 'casa = house');
    await notes.set('es', 'perro', 'sounds like pero');
    await save(['casa', 'perro']);
    await open();
    await start();
    const seen: string[] = [];
    for (let i = 0; i < 2; i++) {
      const show = screen.queryByRole('button', { name: 'Show the definition' });
      if (!show) break;
      await act(() => void fireEvent.click(show));
      seen.push(document.querySelector('.practice-answer')?.textContent ?? '');
      await answer(true);
    }
    expect(seen.find((text) => text.includes('casa = house'))).not.toContain('No definition was found.');
    const perro = seen.find((text) => text.includes('perro-meaning'));
    if (perro !== undefined) expect(perro).toContain('Your note: sounds like pero');
    await notes.set('es', 'casa', '');
    await notes.set('es', 'perro', '');
  });

  it('lets a card the dictionary could not be reached for be skipped, or tried again', async () => {
    vi.mocked(lookupWord).mockResolvedValueOnce({ ok: false, reason: 'offline' } as LookupResult);
    await save(['casa']);
    await open();
    await start();
    expect(screen.getByText(/^Could not reach the dictionary\./)).toBeTruthy();
    await act(() => void fireEvent.click(screen.getByRole('button', { name: 'Try again' })));
    await waitFor(() => expect(screen.queryByText(/^Could not reach the dictionary\./)).toBeNull());
    expect(lookupWord).toHaveBeenLastCalledWith('es', 'casa', { fresh: true, background: false });
  });

  it('never shows two cards in a row with the same sentence while another card is left (simulated readers, 25 Dec 2026)', async () => {
    const sentences: Record<string, string> = { casa: 'La casa tiene un perro.', perro: 'La casa tiene un perro.', gato: 'El gato duerme.', mesa: 'El gato duerme.', luna: 'La luna sale.' };
    await save(Object.keys(sentences));
    await open({ sentenceFor: (word) => sentences[word]! });
    await start();
    const shown: string[] = [];
    for (let i = 0; i < 5; i++) {
      shown.push(sentences[currentWord()!]!);
      await answer(true);
    }
    expect(new Set(shown).size).toBe(3);
    expect(shown.filter((sentence, i) => sentence === shown[i - 1])).toEqual([]);
  });

  it('only the first answer in a session moves the step: a missed word comes back three cards later, at most twice', async () => {
    const words = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6'];
    await save(words);
    sessionSize.value = 12;
    await open();
    await start();
    expect(dots()).toEqual(['now:0', 'ahead:0', 'ahead:0', 'ahead:0', 'ahead:0', 'ahead:0']);
    const order: string[] = [];
    for (let i = 0; i < 8; i++) {
      const word = currentWord()!;
      order.push(word);
      await answer(word !== 'a1');
      if (i === 0) expect(dots()).toEqual(['missed:0', 'now:0', 'ahead:0', 'ahead:0', 'ahead again:0', 'ahead:0', 'ahead:0']);
    }
    // a1 missed three times: it came back twice, then not again.
    expect(order).toEqual(['a1', 'a2', 'a3', 'a4', 'a1', 'a5', 'a6', 'a1']);
    expect(records('es').a1).toEqual({ box: 0, due: NOW, missed: true, step: 0, level: 1, answers: 'm', first: NOW });
    expect(practiceRoundDone).toHaveBeenCalledTimes(1);
    expect(practiceAnswered).toHaveBeenCalledTimes(8);
    // Every word is on the stairs, and none has a new level that needs a row (GP5).
    expect(onStairs()['Known after 6 more right answers']).toEqual(['a1']);
    expect(endRows()).toEqual([]);
  });

  it('wraps the dots of twenty words and three misses rather than shrinking them', async () => {
    const words = Array.from({ length: 20 }, (_, i) => `w${i}`);
    await save(words);
    sessionSize.value = 20;
    await open();
    await start();
    for (let i = 0; i < 3; i++) await answer(false);
    expect(dots()).toHaveLength(23);
  });

  it('stores the answer of a word found during the session to be a form of another under that dictionary form', async () => {
    await save(['comí', 'casa', 'perro']);
    await open();
    await start();
    expect(currentWord()).toBe('comí');
    await act(async () => {
      await vocabulary.set('es', [{ word: 'comer', level: 1 }]);
      vi.spyOn(vocabulary, 'levelWord').mockImplementation((_lang, word) => (word === 'comí' ? 'comer' : word));
      moveRecords('es', [{ from: 'comí', to: 'comer' }]);
    });
    await answer(true);
    expect(records('es').comer).toMatchObject({ box: 1, step: 1 });
    expect(records('es')['comí']).toBeUndefined();
    vi.mocked(vocabulary.levelWord).mockRestore();
    void forms;
  });
});

describe('practice: the end screen', () => {
  it('a word that passed Produce once is not offered Known yet: it keeps coming back, spaced out', async () => {
    await save(['casa']);
    saveRecord('es', 'casa', { box: 2, due: NOW, step: 3, level: 1 });
    await open();
    await start();
    await answer(true);
    // With no new level to offer it has no row of its own (GP5).
    expect(onStairs()).toEqual({ 'Known after 2 more right answers': ['casa↑'] });
    expect(endRows()).toEqual([]);
    expect(screen.queryByRole('button', { name: 'Known' })).toBeNull();
    expect(records('es').casa).toEqual({ box: 3, due: NOW + 7 * DAY_MS, step: 3, level: 1, passes: 1, answers: 'r' });
  });

  it('a miss at Produce starts the passes again', async () => {
    await save(['casa']);
    saveRecord('es', 'casa', { box: 3, due: NOW, step: 3, level: 1, passes: 2 });
    await open();
    await start();
    await answer(false);
    expect(records('es').casa?.passes).toBeUndefined();
  });

  it('a word that passed Produce in three sessions gets Keep practising and Known; Known changes its level, and can be changed back', async () => {
    // With "Let Practice move words between levels" off, the end screen only offers the move.
    practiceMovesLevels.value = false;
    await save(['casa']);
    saveRecord('es', 'casa', { box: 3, due: NOW, step: 3, level: 1, passes: 2 });
    await open();
    await start();
    await answer(true);
    expect(screen.getByText('Done for today')).toBeTruthy();
    // A row only to offer the new level: the stairs show the rest (GP5).
    expect(endRows()).toEqual(['casa']);
    const keep = screen.getByRole('button', { name: 'Keep practising' });
    expect(keep.getAttribute('aria-pressed')).toBe('true');
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Known' })));
    expect(vocabulary.level('es', 'casa')).toBe(2);
    expect(screen.getByRole('button', { name: 'Known' }).getAttribute('aria-pressed')).toBe('true');
    // It stands on the top step while the reader calls it Known.
    expect(onStairs()).toEqual({ Known: ['casa↑'] });
    await act(async () => void fireEvent.click(keep));
    expect(vocabulary.level('es', 'casa')).toBe(1);
  });

  it('ends any-words practice with how many words are Known, and Close', async () => {
    await save(['casa']);
    saveRecord('es', 'casa', { box: 1, due: NOW, step: 1, level: 1 });
    modal.value = 'practice';
    await open();
    await start();
    await answer(true);
    // Plain counts by level in place of a bar against the saved words (RK4, RK8).
    expect(document.querySelector('.practice-end .practice-known-heading')?.textContent).toBe('Your words in Spanish');
    expect(document.querySelector('.practice-end .practice-known-line')?.textContent).toBe('0 Known · 1 Learning');
    expect(document.querySelector('.practice-end .practice-known .practice-ready-bar')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Practise again' })).toBeNull();
    // No second Close above the frame's last row (round E, CF9): the frame's Close ends it.
    expect(document.querySelector('.practice-end-actions .btn-primary')).toBeNull();
    await act(() => void fireEvent.click(within(document.querySelector<HTMLElement>('.frame-last')!).getByRole('button', { name: 'Close' })));
    expect(modal.value).toBeNull();
  });
});

describe('practice: levels set the starting step (P8)', () => {
  it('spreads the levels over the steps, and starts each word at its level\'s step', async () => {
    levels.value = THREE_LEVELS;
    await save(['a1', 'b1', 'c1', 'x1', 'y1', 'z1']);
    await save(['seen'], 3);
    await save(['familiar'], 4);
    await open();
    await start();
    // Oldest saved first: the New words at Recognise, then Seen at Choose, then Familiar at Produce. With no
    // sentence to fill, Seen's Choose card has nothing fair to offer and is shown at Produce (CH3).
    expect(dots()).toEqual(['now:0', 'ahead:0', 'ahead:0', 'ahead:0', 'ahead:0']);
    cleanup();
    sessionSize.value = 20;
    await open();
    await start();
    await waitFor(() => expect(dots().slice(-2)).toEqual(['ahead:3', 'ahead:3']));
  });

  it('leaves a level set to Not practised out of practice', async () => {
    levels.value = THREE_LEVELS;
    chosenStartSteps.value = { '3': 'off' };
    await save(['seen'], 3);
    await open();
    expect(screen.getByRole('status').textContent).toBe('Nothing to practise right now.');
  });

  it('starts a word marked up or down in the book at its new level\'s step', async () => {
    levels.value = THREE_LEVELS;
    chosenStartSteps.value = { '3': 1 };
    await save(['casa'], 3);
    saveRecord('es', 'casa', { box: 2, due: NOW, step: 3, level: 1 });
    await open();
    await start();
    expect(dots()).toEqual(['now:1']);
  });

  it('suggests the next level once a word climbs into its step, saying why; Move to changes the level and keeps the step', async () => {
    // With "Let Practice move words between levels" off, the end screen only offers the move.
    practiceMovesLevels.value = false;
    levels.value = THREE_LEVELS;
    chosenStartSteps.value = { '3': 1 };
    await save(['casa', 'perro', 'gato']);
    await open();
    await start();
    await answer(true);
    await answer(false);
    await answer(true);
    for (let i = 0; i < 2 && !document.querySelector('.practice-end'); i++) await answer(true);
    expect(document.querySelector('.practice-calm')?.textContent).toBe('2 words are ready for a new level.');
    expect([...document.querySelectorAll('.practice-end-ask')].map((p) => p.textContent)).toEqual(['Ready for Seen?', 'Ready for Seen?']);
    expect(screen.getAllByRole('button', { name: 'Keep New' })).toHaveLength(2);
    await act(async () => void fireEvent.click(screen.getAllByRole('button', { name: 'Move to Seen' })[0]!));
    expect(vocabulary.level('es', 'casa')).toBe(3);
    expect(records('es').casa).toMatchObject({ step: 1, level: 3 });
  });

  it('Move all up gives every word offered one its new level, and its named Undo puts them back (R21 D)', async () => {
    // With "Let Practice move words between levels" off, the end screen only offers the move.
    practiceMovesLevels.value = false;
    levels.value = THREE_LEVELS;
    chosenStartSteps.value = { '3': 1 };
    await save(['casa', 'perro', 'gato']);
    await open();
    await start();
    await answer(true);
    await answer(false);
    await answer(true);
    for (let i = 0; i < 2 && !document.querySelector('.practice-end'); i++) await answer(true);
    const moveAll = screen.getByRole('button', { name: 'Move all 2 up' });
    await act(async () => void fireEvent.click(moveAll));
    expect(vocabulary.level('es', 'casa')).toBe(3);
    expect(vocabulary.level('es', 'gato')).toBe(3);
    expect(screen.getAllByRole('button', { name: 'Move to Seen' }).map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'true']);
    // It stays where it was pressed, greyed out now that nothing is left to move.
    expect((screen.getByRole('button', { name: 'Move all 2 up' }) as HTMLButtonElement).disabled).toBe(true);
    const toast = toasts.value.at(-1)!;
    expect(toast.message).toBe('2 words moved up.');
    await act(async () => void (await toast.undo!()));
    expect(vocabulary.level('es', 'casa')).toBe(1);
    expect(vocabulary.level('es', 'gato')).toBe(1);
    expect(screen.getAllByRole('button', { name: 'Keep New' }).map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'true']);
  });

  it('says "Done for today" once every due word was practised today, with Close as the way on when there is no book to read (R21 D)', async () => {
    await save(['casa', 'perro']);
    await open();
    await start();
    await answer(false);
    await answer(true);
    for (let i = 0; i < 4 && !document.querySelector('.practice-end'); i++) await answer(true);
    // casa was missed: due again at once, but it was practised today.
    expect(screen.getByText('Done for today')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Practise \d+ more/ })).toBeNull();
  });

  it('offers "Practise 5 more" while words are still due, and it starts them (R21 D)', async () => {
    const words = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8', 'a9'];
    await save(words);
    // Practised before and due now (rule 9): practised on an earlier day, their time has come.
    for (const word of words) saveRecord('es', word, { box: 1, due: NOW });
    await open();
    await start();
    // The first session takes 5, the smallest size (R21 D); 4 are left, all of them due.
    for (let i = 0; i < 5; i++) await answer(true);
    expect(screen.getByText('5 words practised today')).toBeTruthy();
    const more = screen.getByRole('button', { name: 'Practise 4 more' });
    await act(() => void fireEvent.click(more));
    await lookupsSettle();
    expect(dots()).toEqual(['now:0', 'ahead:0', 'ahead:0', 'ahead:0']);
    for (let i = 0; i < 4; i++) await answer(true);
    expect(screen.getByText('Done for today')).toBeTruthy();
  });

  it('offers no "Practise N more" for words never practised: they are not due (rule 9)', async () => {
    // "Practise 4 more" offered 4 words with no card yet, while Practice's start said none of them was due.
    newADay.value = 20;
    await save(['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8', 'a9']);
    await loadPractice();
    await open();
    await start();
    for (let i = 0; i < 5; i++) await answer(true);
    // The start page offers those 4 as new words of the day, so it is not said that nothing is left today (three readers, 26 Dec 2026).
    expect(practiceRound('es', NOW)?.words).toHaveLength(4);
    expect(screen.getByText('5 words practised today')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Practise \d+ more/ })).toBeNull();
  });

  it('says that nothing more is due once the new words of the day are practised', async () => {
    await save(['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8', 'a9']);
    await loadPractice();
    await open();
    await start();
    for (let i = 0; i < 5; i++) await answer(true);
    expect(practiceRound('es', NOW)).toBeNull();
    expect(screen.getByText('Done for today')).toBeTruthy();
  });

  describe('new words among the words due today', () => {
    async function openWith(due: number, fresh: number) {
      const again = Array.from({ length: due }, (_, i) => `repaso${i}`);
      await save([...again, ...Array.from({ length: fresh }, (_, i) => `nueva${i}`)]);
      for (const word of again) saveRecord('es', word, { box: 1, due: NOW - DAY_MS, step: 0, level: 1 });
      await loadPractice();
      await open();
    }
    const pick = (name: string) => act(() => void fireEvent.click(within(screen.getByRole('group', { name: 'How many words?' })).getByRole('button', { name })));
    /** The words of the session kept to go on with, once a card of it is answered. */
    async function sessionWords(): Promise<string[]> {
      await answer(true);
      const { pausedRun } = await import('../src/practice/paused');
      const { session } = pausedRun('es', NOW)!;
      return [...session.answered, ...session.queue];
    }

    it('come in a session of 12 although 30 words are due', async () => {
      await openWith(30, 30);
      await pick('12');
      await start();
      const words = await sessionWords();
      expect(words).toHaveLength(12);
      expect(words.filter((word) => word.startsWith('nueva'))).toHaveLength(5);
    });

    it('do not come with All, which takes the words due', async () => {
      await openWith(6, 30);
      await pick('All');
      expect(screen.getByRole('button', { name: 'Start with 6 words' })).toBeTruthy();
    });

    it('are at most as many as the reader chose for a day, and the start says how many words there are today', async () => {
      await openWith(3, 30);
      await pick('12');
      expect(screen.getByText('There are only 8 words to practise today.')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Start with 8 words' })).toBeTruthy();
    });
  });

  it('draws in Help the step each of the reader\'s levels starts on', async () => {
    levels.value = THREE_LEVELS;
    chosenStartSteps.value = { '4': 'off' };
    const { PracticeLevelsHelp } = await import('../src/app/components/practice/PracticeLevelsHelp');
    render(<PracticeLevelsHelp />);
    const cells = [...document.querySelectorAll('.help-levels-row:last-child .help-levels-cell')].map((c) => c.textContent);
    expect(cells).toEqual(['not saved, not practised', 'Recognise', 'Choose', 'not practised', 'not practised']);
  });

  it('leaves where a level starts in practice off its card in Marks: it is chosen on the Practice page (DD10)', async () => {
    levels.value = THREE_LEVELS;
    const { requestSettingsPlace } = await import('../src/app/settings-book');
    const { SettingsBook } = await import('../src/app/components/settings/SettingsBook');
    requestSettingsPlace({ page: 'levels' });
    render(<SettingsBook />);
    await act(async () => void fireEvent.click(await screen.findByRole('button', { name: 'Change Seen' })));
    expect(screen.queryAllByRole('button', { name: /in practice:/ })).toEqual([]);
  });

  it('chooses where each of the reader\'s levels starts in practice on the Practice page, stored when changed', async () => {
    levels.value = THREE_LEVELS;
    const { requestSettingsPlace } = await import('../src/app/settings-book');
    const { SettingsBook } = await import('../src/app/components/settings/SettingsBook');
    requestSettingsPlace({ page: 'practice' });
    render(<SettingsBook />);
    const seen = await screen.findByRole('group', { name: 'In practice, Seen words start at' });
    expect(within(seen).getByRole('button', { name: 'Choose' }).getAttribute('aria-pressed')).toBe('true');
    await act(() => void fireEvent.click(within(seen).getByRole('button', { name: 'Left out' })));
    expect(chosenStartSteps.value).toEqual({ '3': 'off' });
    expect(localStorage.getItem('hilight-practice-start-steps')).toBe('{"3":"off"}');
    // Produce is stored under the code it had before Choose came (2), Choose under 3.
    await act(() => void fireEvent.click(within(seen).getByRole('button', { name: 'Produce' })));
    expect(localStorage.getItem('hilight-practice-start-steps')).toBe('{"3":2}');
    await act(() => void fireEvent.click(within(seen).getByRole('button', { name: 'Choose' })));
    expect(localStorage.getItem('hilight-practice-start-steps')).toBe('{"3":3}');
  });
});

describe('practice settings', () => {
  it('keep only whether saved phrases come up on the Practice page', async () => {
    const { requestSettingsPlace } = await import('../src/app/settings-book');
    requestSettingsPlace({ page: 'practice' });
    render(<App />);
    await act(() => void (modal.value = 'settings'));
    await screen.findByRole('heading', { name: 'Practice' });
    const phrases = screen.getByRole('checkbox', { name: 'Include saved phrases in practice' });
    expect((phrases as HTMLInputElement).checked).toBe(true);
    expect(screen.queryByRole('button', { name: /^Cards per session|^Front of a card|^Sentence on cards|^Answers change levels/ })).toBeNull();
    await act(() => void fireEvent.click(phrases));
    expect(practicePhrases.value).toBe('off');
  });

  it('keep how many new words come a day, and when they pause, at the top of the Practice page', async () => {
    const { PracticePage } = await import('../src/app/components/settings/PracticePage');
    render(<PracticePage />);
    const [aDay, pause] = screen.getAllByRole('group');
    expect(aDay).toBe(screen.getByRole('group', { name: 'New words a day' }));
    expect(pause).toBe(screen.getByRole('group', { name: 'Pause new words when more than this many are due' }));
    const chosen = (row: HTMLElement) => within(row).getAllByRole('button').filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent);
    expect([chosen(aDay!), chosen(pause!)]).toEqual([['5'], ['40']]);
    await act(() => void fireEvent.click(within(aDay!).getByRole('button', { name: 'None' })));
    await act(() => void fireEvent.click(within(pause!).getByRole('button', { name: 'Never' })));
    expect([chosen(aDay!), chosen(pause!)]).toEqual([['None'], ['Never']]);
    expect([localStorage.getItem('hilight-new-words-a-day'), localStorage.getItem('hilight-new-words-pause-above')]).toEqual(['0', 'never']);
  });

  it('reads "after the words" from an older version as mixed in', async () => {
    const { readPhraseOrder } = await import('../src/practice/settings');
    expect(readPhraseOrder('after')).toBe('mixed');
    expect(readPhraseOrder('nonsense')).toBeUndefined();
  });
});

describe('phrases in practice (P9)', () => {
  const phrase = (words: string[], translation: string | null, saved: string, note?: string) => ({
    language: 'es',
    id: words.join(' '),
    text: words.join(' '),
    words,
    translation,
    sentence: `Y el suelo ${words.join(' ')} de pasos.`,
    book: null,
    level: 1 as const,
    saved,
    ...(note ? { note } : {}),
  });

  beforeEach(async () => {
    await phraseStore.put(phrase(['no', 'mostraba', 'señales'], 'showed no signs', '2026-11-01T00:00:00Z'));
    await phraseStore.put(phrase(['de', 'vez'], null, '2026-11-02T00:00:00Z', 'de vez en cuando'));
  });

  const cardText = () => document.querySelector('.practice-card')?.textContent ?? '';

  it('come in turn with the words, labelled Phrase, as bars among the dots; answers go to their own records', async () => {
    await save(['casa', 'perro', 'gato']);
    // Two more phrases with translations at a level not practised now: a phrase's wrong choices are other phrases'.
    await phraseStore.put({ ...phrase(['a', 'menudo'], 'often', '2026-10-01T00:00:00Z'), level: 2 as const });
    await phraseStore.put({ ...phrase(['sin', 'embargo'], 'however', '2026-10-02T00:00:00Z'), level: 2 as const });
    await open();
    await start();
    // With three other phrases saved, the one with no definition is picked from its gap at Recognise too (R21 D).
    expect(dots()).toEqual(['now:0', 'ahead phrase:0', 'ahead:0', 'ahead phrase:0', 'ahead:0']);
    await answer(true);
    expect(cardText()).toContain('Phrase');
    expect(cardText()).toContain('no mostraba señales');
    // Recognise among the other phrases' translations, never a word's meaning (Ane, 10 Dec: one kind beside another).
    expect(choices()).toContain('showed no signs');
    expect(choices().filter((c) => c !== 'showed no signs').every((c) => ['often', 'however'].includes(c))).toBe(true);
    await act(() => void fireEvent.click(screen.getByRole('button', { name: /showed no signs/ })));
    await act(() => void fireEvent.click(screen.getByRole('button', { name: /^Next/ })));
    expect(records('es', PHRASE_PRACTICE_KEY)['no mostraba señales']).toMatchObject({ box: 1, step: 1 });
    expect(records('es')['no mostraba señales']).toBeUndefined();
    expect(vocabulary.level('es', 'mostraba')).toBe(0);
  });

  it('a phrase saved with no definition is practised from its sentence with a gap, its back offering Get it (PD7)', async () => {
    practicePhrases.value = 'mixed';
    await open();
    await start();
    await answer(true);
    expect(cardText()).toContain('Phrase: fill in the gap');
    expect(cardText()).not.toContain('de vez');
    expect(document.querySelector('.practice-sentence .practice-blank')?.getAttribute('aria-label')).toBe('hidden phrase');
    await act(() => void fireEvent.click(screen.getByRole('button', { name: 'Show the phrase' })));
    expect(cardText()).toContain('de vez en cuando');
    expect(cardText()).toContain('No definition yet');
    expect(cardText()).not.toContain('No definition was saved');
    expect(screen.getByRole('button', { name: 'Get definition' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add a definition' })).toBeTruthy();
    // The reader's own definition is kept with the phrase.
    await act(() => void fireEvent.click(screen.getByRole('button', { name: 'Add a definition' })));
    await act(() => void fireEvent.input(screen.getByRole('textbox', { name: 'Your definition' }), { target: { value: 'now and then' } }));
    await act(() => void fireEvent.click(screen.getByRole('button', { name: 'Done' })));
    await waitFor(() => expect(phraseStore.get('es', 'de vez')?.definition).toEqual({ text: 'now and then', from: 'yours' }));
    // The card shows it once the store's change has reached it, a moment after the store has it.
    await waitFor(() => expect(cardText()).toContain('now and then'));
    expect(cardText()).toContain('Yours');
  });

  it('a gap phrase missed comes back one step easier: three phrases to pick for the gap, shown by its dot (R21 D, priya-7)', async () => {
    await phraseStore.put(phrase(['a', 'la', 'vez'], 'at the same time', '2026-11-03T00:00:00Z'));
    practicePhrases.value = 'mixed';
    saveRecord('es', 'de vez', { box: 2, due: NOW, step: 1, level: 1 }, PHRASE_PRACTICE_KEY);
    await open();
    await start();
    // At Remember: the gap is recalled, with nothing to pick from.
    expect(cardText()).toContain('Phrase: fill in the gap');
    expect(choices()).toEqual([]);
    expect(dots()[0]).toBe('now phrase:1');
    await answer(false);
    expect(records('es', PHRASE_PRACTICE_KEY)['de vez']).toMatchObject({ step: 0, missed: true });
    cleanup();
    await open();
    await start();
    // One step easier: the same gap, and three of the reader's phrases to pick the one that fills it.
    expect(dots()[0]).toBe('now phrase:0');
    expect(document.querySelector('.practice-sentence .practice-blank')).not.toBeNull();
    expect(choices().sort()).toEqual(['a la vez', 'de vez', 'no mostraba señales']);
    await act(() => void fireEvent.click(screen.getByRole('button', { name: /de vez/ })));
    expect(cardText()).toContain('de vez');
    await act(() => void fireEvent.click(screen.getByRole('button', { name: /^Next/ })));
    expect(records('es', PHRASE_PRACTICE_KEY)['de vez']).toMatchObject({ step: 1 });
  });

  it("never offers a grammar pattern's name for a phrase's gap (break test, 18 Dec)", async () => {
    // A pattern is saved under words such as "voy a -ar"; its name, "ir a + infinitive", gave itself away beside phrases.
    await phraseStore.put({ ...phrase(['voy', 'a', '-ar'], null, '2026-11-03T00:00:00Z'), text: 'ir a + infinitive', definition: { text: 'be going to', from: 'dictionary' } });
    practicePhrases.value = 'mixed';
    saveRecord('es', 'de vez', { box: 2, due: NOW, step: 0, level: 1, missed: true }, PHRASE_PRACTICE_KEY);
    await open();
    await start();
    expect(cardText()).toContain('Phrase: fill in the gap');
    expect(choices()).not.toContain('ir a + infinitive');
  });

  it('Say it blanks the whole phrase', async () => {
    saveRecord('es', 'no mostraba señales', { box: 2, due: NOW, step: 2, level: 1 }, PHRASE_PRACTICE_KEY);
    await open();
    await start();
    expect(cardText()).toContain('showed no signs');
    expect(document.querySelector('.practice-sentence .practice-blank')?.getAttribute('aria-label')).toBe('hidden phrase');
  });

  it('My phrases: every saved phrase, not only the due ones, with the same dots and end screen (FS4)', async () => {
    await loadPractice();
    await save(['casa', 'perro']);
    // Answered four days ago and due in three: still taken, after the due one.
    saveRecord('es', 'de vez', { box: 3, due: NOW + 3 * DAY_MS, step: 1, level: 1 }, PHRASE_PRACTICE_KEY);
    await open();
    await act(() => void fireEvent.click(screen.getByRole('button', { name: 'Phrases' })));
    expect(screen.getByText('You have 2 saved Spanish phrases.')).toBeTruthy();
    await start();
    expect(dots().every((dot) => dot.includes('phrase'))).toBe(true);
    expect(dots()).toHaveLength(2);
    expect(cardText()).toContain('no mostraba señales');
    await answer(true);
    await answer(true);
    // casa and perro are still new words to review.
    expect(screen.getByText('2 phrases practised today')).toBeTruthy();
    // Five steps: a phrase is never asked at Choose.
    expect(document.querySelectorAll('.word-stairs-step')).toHaveLength(5);
    expect(document.querySelectorAll('.word-stairs-word')).toHaveLength(2);
  });

  it('a phrase missed near Known goes down the stairs as far as its steps do', async () => {
    await loadPractice();
    saveRecord('es', 'no mostraba señales', { box: 3, due: NOW, step: 3, level: 1, passes: 2 }, PHRASE_PRACTICE_KEY);
    saveRecord('es', 'de vez', { box: 3, due: NOW + 9 * DAY_MS, step: 1, level: 1 }, PHRASE_PRACTICE_KEY);
    await open();
    await start();
    await answer(false);
    for (let i = 0; i < 6 && !document.querySelector('.practice-end'); i++) await answer(true);
    // One right answer was left; missed, it is asked at Remember again.
    expect(document.querySelector<HTMLElement>('.word-stairs-word')!.dataset.leftBefore).toBe('1');
    expect(onStairs()).toEqual({ 'Known after 4 more right answers': ['no mostraba señales↓'] });
  });

  it('My phrases says why it has nothing: all known today', async () => {
    saveRecord('es', 'no mostraba señales', { box: 1, due: NOW + DAY_MS, step: 1, level: 1 }, PHRASE_PRACTICE_KEY);
    saveRecord('es', 'de vez', { box: 3, due: NOW + 7 * DAY_MS, step: 2, level: 1 }, PHRASE_PRACTICE_KEY);
    // A word is still due: with nothing left at all, "Done for today" says it.
    await save(['casa']);
    saveRecord('es', 'casa', { box: 1, due: NOW });
    await open();
    await act(() => void fireEvent.click(screen.getByRole('button', { name: 'Phrases' })));
    expect(screen.getByRole('status').textContent).toBe('You knew all 2 of your saved phrases today.');
  });

  it('Vocab\'s Practice button opens My phrases chosen while the list shows them (FS4)', async () => {
    const { openPractice } = await import('../src/app/state');
    openPractice('phrases');
    await open();
    expect(screen.getByRole('button', { name: 'Phrases' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('off: words alone', async () => {
    await save(['casa']);
    practicePhrases.value = 'off';
    await open();
    await start();
    // One word alone has no other meanings to choose from: Remember.
    expect(dots()).toEqual(['now:1']);
  });
});

describe('the warm-up (P4)', () => {
  /** A book whose section 1 is "Chapter III", with the words given. */
  function bookWith(text: string): Book {
    return {
      title: 'Ratón Pérez',
      author: '',
      language: 'es',
      toc: [{ label: 'Chapter III', location: { sectionIndex: 1, fragment: null }, children: [] }],
      sectionCount: 2,
      section: async () => ({ index: 1, html: '', css: '' }) as never,
      textBlocks: async (i: number) => (i === 1 ? [text] : ['Fin del capítulo.']),
      resolve: () => null,
      close: () => {},
    };
  }

  it('from a chapter\'s end: starts at once with the words that come up most, and ends with the bar grown and "Start the chapter", with Practise more beside it', async () => {
    await save(['rabo', 'regalo', 'bigote', 'sombrero']);
    await vocabulary.set('es', [{ word: 'el', level: 2 }]);
    const book = bookWith('El rabo y el regalo. El rabo, el rabo y el bigote. Otro regalo.');
    (reader.book as { value: Book | null }).value = book;
    const { nextChapter } = await import('../src/app/warm-up');
    const ahead = (await nextChapter(book, 'es', 0)) as PagesAhead;
    expect(ahead.label).toBe('Chapter III');
    warmUpRequest.value = { ahead, size: 5 };
    modal.value = 'practice';
    await open({}, 'Warm-up');
    await lookupsSettle();
    // Three of the saved words come up, the commonest first; sombrero does not.
    expect(dots()).toHaveLength(3);
    expect(currentWord()).toBe('rabo');
    // Started from the chapter's end, not from Practice's start: Close goes back to the book, no "‹ Practice" (Ane, 10 Dec).
    expect(document.querySelector('.frame-last-back-only')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Practice$/ })).toBeNull();
    expect(document.querySelector('.frame-last')?.textContent).toContain('Close');
    for (let i = 0; i < 3; i++) await answer(true);
    expect(screen.getByText('Ready for Chapter III')).toBeTruthy();
    // GT2: the chapter with the share before → now, and a key of two totals.
    expect(document.querySelector('.practice-end-share-head')!.textContent).toMatch(/^Chapter III\d+% → \d+%$/);
    const [known, withLearning] = [...document.querySelectorAll('.known-share-key li')].map((line) => line.textContent);
    // Each total after an "Aa" in its level's look (GP1).
    expect(known).toMatch(/^Aa\d+% Known$/);
    expect(withLearning).toMatch(/^Aa\d+% if you count the Learning words you got right$/);
    expect(screen.getByRole('button', { name: 'Practise more' })).toBeTruthy();
    await act(() => void fireEvent.click(screen.getByRole('button', { name: 'Start the chapter' })));
    expect(modal.value).toBe(null);
    expect(reader.goTo).toHaveBeenCalledWith({ sectionIndex: 1, fragment: null });
  });

  it('from the book\'s end: ends with "Back to the book", which leaves the reader at the end (promise N-practice-02)', async () => {
    await save(['rabo', 'regalo', 'bigote']);
    const book = bookWith('El rabo y el regalo. El rabo, el rabo y el bigote. Otro regalo.');
    (reader.book as { value: Book | null }).value = book;
    const { nextChapter } = await import('../src/app/warm-up');
    const ahead = (await nextChapter(book, 'es', 0)) as PagesAhead;
    vi.mocked(reader.goTo).mockClear();
    warmUpRequest.value = { ahead, size: 5, bookEnd: true };
    modal.value = 'practice';
    await open({}, 'Warm-up');
    await lookupsSettle();
    for (let i = dots().length; i > 0; i--) await answer(true);
    expect(screen.queryByText(/^Ready for/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Start the chapter' })).toBeNull();
    await act(() => void fireEvent.click(screen.getByRole('button', { name: 'Back to the book' })));
    expect(modal.value).toBe(null);
    expect(reader.goTo).not.toHaveBeenCalled();
  });
});

describe('practice: checking and fixing a definition (PD1 to PD8)', () => {
  /** casa with two senses: "chest" first, as a dictionary could wrongly give it. */
  const twoSenses = async (_lang: string, word: string): Promise<LookupResult> => ({
    ok: true,
    entry: { word, phonetic: '', definitions: [{ partOfSpeech: 'noun', text: 'chest' }, { partOfSpeech: 'noun', text: 'house, home' }] },
  });

  it('at Produce, picks another definition from the sheet: the card asks it at once and says so without naming the word; Undo puts it back', async () => {
    vi.mocked(lookupWord).mockImplementation(twoSenses);
    await save(['casa']);
    saveRecord('es', 'casa', { box: 2, due: NOW, step: 3, level: 1 });
    await open({ sentenceFor: (word) => `La ${word} es grande.` });
    await start();
    expect(document.querySelector('.practice-meaning')?.textContent).toBe('chest');
    await act(() => void fireEvent.click(screen.getByRole('button', { name: 'Check or fix the definition' })));
    const sheet = document.querySelector<HTMLElement>('.practice-definitions-sheet')!;
    expect(within(sheet).getByRole('heading').textContent).toBe('Definitions');
    await act(() => void fireEvent.click(within(sheet).getByRole('button', { name: 'house, home' })));
    expect(document.querySelector('.practice-definitions-sheet')).toBeNull();
    expect(document.querySelector('.practice-meaning')?.textContent).toBe('house, home');
    expect(pickedSense('es', 'casa')).toBe('house, home');
    expect(document.querySelector('.practice-card-message')?.textContent).toContain('Practice now uses this definition.');
    // The word is still to be produced: nothing showed it.
    expect(document.querySelector('.practice-sentence .practice-blank')).toBeTruthy();
    await act(() => void fireEvent.click(screen.getByRole('button', { name: 'Undo' })));
    await lookupsSettle();
    expect(document.querySelector('.practice-meaning')?.textContent).toBe('chest');
    expect(pickedSense('es', 'casa')).toBeNull();
  });

  it('asks the definition the reader picked in the word panel', async () => {
    vi.mocked(lookupWord).mockImplementation(twoSenses);
    pickSense('es', 'casa', 'house, home');
    await save(['casa']);
    saveRecord('es', 'casa', { box: 2, due: NOW, step: 3, level: 1 });
    await open({ sentenceFor: (word) => `La ${word} es grande.` });
    await start();
    expect(document.querySelector('.practice-meaning')?.textContent).toBe('house, home');
  });
});

describe('practice: moving words between levels (Ane, 10 Dec)', () => {
  it('moves a word up once it climbs into the next level\'s step, and its row puts it back', async () => {
    levels.value = THREE_LEVELS;
    chosenStartSteps.value = { '3': 1 };
    await save(['casa']);
    await open();
    await start();
    await answer(true);
    // Moved at the answer, and the record keeps its step under the new level.
    expect(vocabulary.level('es', 'casa')).toBe(3);
    // Alone in its session, with no other meanings to pick from, it was asked at Remember and went on to Choose.
    expect(records('es').casa).toMatchObject({ step: 2, level: 3 });
    expect(document.querySelector('.practice-calm')?.textContent).toBe('1 word moved up to Seen.');
    // N-practice-01: the row names the level the word went to, never "a level".
    expect(document.querySelector('.practice-end-change')?.textContent).toBe('moved up to Seen');
    expect(screen.getByRole('button', { name: 'Seen' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByRole('button', { name: /^Move all/ })).toBeNull();
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'New' })));
    expect(vocabulary.level('es', 'casa')).toBe(1);
    expect(records('es').casa).toMatchObject({ step: 2, level: 1 });
  });

  it('moves a word down one level when a miss takes it below its level\'s starting step, never below the lowest', async () => {
    levels.value = THREE_LEVELS;
    chosenStartSteps.value = { '3': 1 };
    await save(['casa', 'perro'], 3);
    await save(['gato'], 1);
    saveRecord('es', 'casa', { box: 1, due: NOW, step: 1, level: 3 });
    saveRecord('es', 'perro', { box: 1, due: NOW, step: 3, level: 3 });
    saveRecord('es', 'gato', { box: 1, due: NOW, step: 0, level: 1 });
    await open();
    await start();
    for (let i = 0; i < 12 && !document.querySelector('.practice-end'); i++) await answer(false);
    // casa fell from Remember (where Seen starts) to Recognise: New. perro stays Seen at Choose. gato stays New.
    expect(vocabulary.level('es', 'casa')).toBe(1);
    expect(vocabulary.level('es', 'perro')).toBe(3);
    expect(vocabulary.level('es', 'gato')).toBe(1);
    expect(records('es').casa).toMatchObject({ step: 0, level: 1 });
    expect(document.querySelector('.practice-calm')?.textContent).toBe('1 word moved down to New.');
  });

  it('makes a word Known after its third on-time pass of Produce; it comes back when due, and a miss takes it back down', async () => {
    await save(['casa']);
    saveRecord('es', 'casa', { box: 3, due: NOW, step: 3, level: 1, passes: 2 });
    await open();
    await start();
    await answer(true);
    expect(vocabulary.level('es', 'casa')).toBe(2);
    expect(records('es').casa).toMatchObject({ level: 2 });
    expect(onStairs()).toEqual({ Known: ['casa↑'] });
    expect(screen.getByRole('button', { name: 'Known' }).getAttribute('aria-pressed')).toBe('true');
    cleanup();
    modal.value = null;
    // Due again: the word Practice made Known comes back, at Produce, and a miss moves it to Learning.
    saveRecord('es', 'casa', { ...records('es').casa!, due: NOW });
    await open();
    await start();
    expect(document.querySelector('.practice-card')).toBeTruthy();
    await answer(false);
    expect(vocabulary.level('es', 'casa')).toBe(1);
  });

  it('never brings a word the reader marked Known, and with the setting off leaves every level alone', async () => {
    await save(['casa'], 2);
    await save(['perro']);
    saveRecord('es', 'casa', { box: 3, due: NOW, step: 3, level: 1 });
    saveRecord('es', 'perro', { box: 3, due: NOW, step: 3, level: 1, passes: 2 });
    practiceMovesLevels.value = false;
    await open();
    await start();
    expect(currentWord()).not.toBe('casa');
    await answer(true);
    expect(vocabulary.level('es', 'perro')).toBe(1);
    expect(vocabulary.level('es', 'casa')).toBe(2);
  });

  it('Previous takes back a move with its answer', async () => {
    levels.value = THREE_LEVELS;
    chosenStartSteps.value = { '3': 1 };
    await save(['casa']);
    await open();
    await start();
    await answer(true);
    expect(vocabulary.level('es', 'casa')).toBe(3);
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: /^(Previous card|Back to casa)/ })));
    expect(vocabulary.level('es', 'casa')).toBe(1);
    expect(records('es').casa).toBeUndefined();
  });
});
