import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import 'fake-indexeddb/auto';
import { DefinitionPopup } from '../src/app/components/DefinitionPopup';
import { defineWord } from '../src/app/open-word';
import '../src/app/actions';
import { handleKeydown } from '../src/app/shortcuts';
import { coverLearning, definition, language, toasts } from '../src/app/state';
import { clearPopupUndo } from '../src/app/popup-undo';
import { headerNote } from '../src/app/panel-state';
import { sentenceAround } from '../src/app/sentence';
import { closePopup, MAX_PHRASE_WORDS, openPhrase, openSentence, phrase, phraseRange, phraseText, shownPhrase } from '../src/app/phrase-selection';
import { moveAfterMark } from '../src/app/word-mode';
import { phraseStore } from '../src/phrases/store';
import { forgetPhraseLookups } from '../src/phrases/dictionary';
import { highlightWords } from '../src/reader/highlighter';
import type { DictionaryEntry, LookupResult } from '../src/types';

const route = vi.hoisted(() => ({
  translationSupport: vi.fn(async (): Promise<unknown> => 'ready'),
  translate: vi.fn(async (text: string) => `[${text}]`),
  // The engine's word alignment, which a phrase's translation is read off in its sentence: none here.
  translateWord: vi.fn(async () => null),
  translationLink: () => 'https://translate.example/',
  targetLanguage: () => 'en',
  knownTranslation: () => null,
  TranslationDownloadError: class extends Error {},
  stopTranslationDownload: async () => {},
}));
vi.mock('../src/translate/translator', () => route);

const dictionary = vi.hoisted(() => ({
  meanings: {} as Record<string, string>,
  phrases: {} as Record<string, string>,
  running: 0,
  most: 0,
  calls: [] as string[],
}));
vi.mock('../src/dictionary/lookup', () => ({
  dictionaryAnsweredLately: () => false,
  lookupWord: vi.fn(async (_lang: string, word: string): Promise<LookupResult> => {
    dictionary.calls.push(word);
    dictionary.running++;
    dictionary.most = Math.max(dictionary.most, dictionary.running);
    await new Promise((resolve) => setTimeout(resolve, 5));
    dictionary.running--;
    const meaning = dictionary.meanings[word];
    if (!meaning) return { ok: false, reason: 'not-found' };
    const entry: DictionaryEntry = { word, phonetic: '', definitions: [{ partOfSpeech: 'noun', text: meaning }] };
    return { ok: true, entry };
  }),
  // A phrase's own entry (PD2): from `phrases`, as found under the first form that has one.
  lookupExact: vi.fn(async (_lang: string, forms: readonly string[]): Promise<LookupResult> => {
    const form = forms.find((f) => dictionary.phrases[f]);
    if (!form) return { ok: false, reason: 'not-found' };
    return { ok: true, entry: { word: form, phonetic: '', definitions: [{ partOfSpeech: 'phrase', text: dictionary.phrases[form]! }] } };
  }),
}));

let root: HTMLElement;

/** What the panel says to a screen reader (its live region), which the tests' queries leave out. */
async function said(text: string): Promise<void> {
  await waitFor(() => expect([...document.querySelectorAll('[aria-live]')].some((region) => region.textContent === text)).toBe(true));
}

function book(...paragraphs: string[]): HTMLElement[] {
  root = document.createElement('div');
  root.innerHTML = paragraphs.map((p) => `<p>${p}</p>`).join('');
  document.body.append(root);
  highlightWords(root, language.value!, () => 0);
  return [...root.querySelectorAll<HTMLElement>('.hl-word')];
}

beforeEach(() => {
  language.value = 'es';
  dictionary.meanings = { el: 'the', gato: 'cat', duerme: 'sleeps', mucho: 'a lot' };
  dictionary.phrases = {};
  forgetPhraseLookups();
  dictionary.running = 0;
  dictionary.most = 0;
  dictionary.calls = [];
  route.translationSupport.mockImplementation(async () => 'ready');
});

afterEach(async () => {
  act(() => closePopup());
  cleanup();
  root?.remove();
  vi.clearAllMocks();
  // A phrase closed without a level is kept as Unknown (story M4): each test starts with none saved.
  await new Promise((resolve) => setTimeout(resolve));
  for (const lang of ['es', 'fr']) for (const row of phraseStore.list(lang)) await phraseStore.remove(lang, row.id);
  toasts.value = [];
});

describe('phraseRange', () => {
  it('runs either way round, in reading order', () => {
    const words = book('El gato duerme mucho.');
    expect(phraseRange(words[2]!, words[0]!).words).toEqual(words.slice(0, 3));
    expect(phraseText(words.slice(1, 4))).toBe('gato duerme mucho');
  });

  it(`stops at ${MAX_PHRASE_WORDS} words, counted from the word it started on`, () => {
    const words = book(Array.from({ length: 15 }, (_, i) => `w${i}`).join(' '));
    const forward = phraseRange(words[0]!, words[14]!);
    expect(forward.words).toEqual(words.slice(0, 12));
    expect(forward.limit).toBe('words');
    const back = phraseRange(words[14]!, words[0]!);
    expect(back.words).toEqual(words.slice(3, 15));
    expect(back.focus).toBe(words[3]);
  });

  it('stays in the block it started in', () => {
    const words = book('El gato duerme.', 'Y sueña mucho.');
    const range = phraseRange(words[1]!, words[4]!);
    expect(range.words).toEqual(words.slice(1, 3));
    expect(range.limit).toBe('block');
    expect(phraseRange(words[4]!, words[1]!).words).toEqual(words.slice(3, 5));
  });

  it('keeps the punctuation inside the phrase', () => {
    const words = book('Sí, claro, gato.');
    expect(phraseText(words)).toBe('Sí, claro, gato');
  });
});

describe('the phrase sheet', () => {
  function open(from: number, to: number, ...paragraphs: string[]): HTMLElement[] {
    const words = book(...paragraphs);
    act(() => void openPhrase(words[from]!, words[to]!));
    render(<DefinitionPopup />);
    return words;
  }

  it('shows the phrase and its translation on one line, and tints its words while it is open', async () => {
    const words = open(0, 2, 'El gato duerme mucho.');
    expect(screen.getByRole('dialog', { name: 'Phrase: El gato duerme' })).toBeTruthy();
    await screen.findByText('[El gato duerme]');
    expect(route.translate).toHaveBeenCalledWith('El gato duerme', 'es', 'en');
    expect(document.querySelector('.word-panel-low-word')?.textContent).toBe('El gato duerme');
    // The words are tinted on the page while the sheet is open, and not after.
    expect(words.slice(0, 3).every((w) => w.classList.contains('hl-phrase'))).toBe(true);
    expect(words[3]!.classList.contains('hl-phrase')).toBe(false);
    act(() => closePopup());
    expect(words.some((w) => w.classList.contains('hl-phrase'))).toBe(false);
  });

  it('has the low word panel\'s band: no tabs, the levels with none picked, and Close', async () => {
    open(0, 2, 'El gato duerme mucho.');
    await screen.findByText('[El gato duerme]');
    expect(screen.queryAllByRole('tab')).toEqual([]);
    const levels = await screen.findByRole('group', { name: 'Phrase level' });
    expect(levels.querySelector('[aria-pressed="true"]')).toBeNull();
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy();
  });

  it('starts the download at once when Download is pressed, with no second question (A-009)', async () => {
    route.translationSupport.mockImplementation(async () => ({ kind: 'ask', downloadMb: 42, memoryMb: 196 }));
    open(0, 1, 'El gato duerme.');
    fireEvent.click(await screen.findByRole('button', { name: 'Download' }));
    await screen.findByText('[El gato]');
    expect(screen.queryByText('Download and translate')).toBeNull();
    expect(screen.queryByText(/The download is 42 MB/)).toBeNull();
  });

  it('offers a link where nothing can translate', async () => {
    route.translationSupport.mockImplementation(async () => 'none');
    open(0, 1, 'El gato duerme.');
    await screen.findByText('Google Translate');
  });

  it('says that no definition was found where the translator answers in the language of the book (沾了: 澾, Ane, 29 Dec 2026)', async () => {
    language.value = 'zh';
    route.translationSupport.mockImplementation(async () => 'ready');
    route.translate.mockImplementationOnce(async () => '澾');
    open(0, 1, '也跟着沾了光。');
    await screen.findByText('No definition found');
    expect(screen.getByText('Google Translate')).toBeTruthy();
    expect(screen.queryByText('澾')).toBeNull();
  });

  it('says so too when the translation has just been downloaded, and keeps the other ways to a definition', async () => {
    language.value = 'zh';
    route.translationSupport.mockImplementation(async () => ({ kind: 'ask', downloadMb: 42, memoryMb: 196 }));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    route.translate.mockImplementation(async () => '澾');
    onTestFinished(() => void route.translate.mockImplementation(async (text: string) => `[${text}]`));
    open(0, 1, '也跟着沾了光。');
    fireEvent.click(await screen.findByRole('button', { name: 'Download' }));
    await screen.findByText('No definition found');
    expect(screen.getByText('Google Translate')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add a definition' })).toBeTruthy();
  });

  it('says so to a screen reader when the phrase was cut at 12 words or at the end of the paragraph', async () => {
    const many = Array.from({ length: 14 }, (_, i) => `w${i}`).join(' ');
    open(0, 13, many);
    await said('A phrase can be up to 12 words long.');
    cleanup();
    open(1, 4, 'El gato duerme.', 'Y sueña mucho.');
    await said('A phrase cannot go past the end of a paragraph.');
  });
});

describe('a whole sentence in the phrase sheet', () => {
  function sentence(at: number, ...paragraphs: string[]): HTMLElement[] {
    const words = book(...paragraphs);
    const found = sentenceAround(words[at]!, 'es')!;
    act(() => void openSentence(found.spans, found.text));
    render(<DefinitionPopup />);
    return words;
  }

  beforeEach(() => {
    toasts.value = [];
    clearPopupUndo();
  });

  it('translates a sentence of more than 12 words with its punctuation, and saves it whole, saying so in the sheet only', async () => {
    const text = '«Uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince.»';
    sentence(3, `${text} Otra.`);
    await screen.findByText(`[${text}]`);
    expect(route.translate).toHaveBeenCalledWith(text, 'es', 'en');
    // Not cut, so nothing says it was.
    expect(screen.queryByText('A phrase can be up to 12 words long.')).toBeNull();
    const status = await screen.findByRole('group', { name: 'Phrase level' });
    fireEvent.click(within(status).getByRole('button', { name: /Learning/ }));
    await waitFor(() => expect(phraseStore.list('es')).toHaveLength(1));
    // No message after a level (Ane, 9 Dec).
    expect(headerNote.value).toBeNull();
    // The card is left at once, and the phrase gets its translation all the same.
    await waitFor(() => expect(phraseStore.list('es')[0]!.translation).toBe(`[${text}]`));
    const saved = phraseStore.list('es');
    expect(saved).toHaveLength(1);
    expect(saved[0]!.words).toHaveLength(15);
    expect(saved[0]!.text).toBe(text);
    expect(document.querySelector('.panel-message-line')).toBeNull();
    expect(toasts.value).toEqual([]);
    // No Undo after a level (Ane, 9 Dec): another level or Forget changes it.
    expect(screen.queryByRole('button', { name: /^Undo/ })).toBeNull();
  });

  it('shows a sentence of one word with its translation, and no level to pick', async () => {
    sentence(1, 'Antes. ¡Sí! Después.');
    await screen.findByText('[¡Sí!]');
    expect(document.querySelector('.word-panel-levels-none')).not.toBeNull();
  });
});

describe('Shift with an arrow', () => {
  const key = (k: string) => act(() => handleKeydown(new KeyboardEvent('keydown', { key: k, shiftKey: true, cancelable: true })));

  it("grows a word's definition into a phrase word by word, and shrinks it back to the word", async () => {
    const words = book('El gato duerme mucho.');
    render(<DefinitionPopup />);
    act(() => defineWord(words[1]!));
    key('ArrowRight');
    expect(phrase.value?.text).toBe('gato duerme');
    expect(definition.value).toBeNull();
    key('ArrowRight');
    expect(phrase.value?.text).toBe('gato duerme mucho');
    // The end of the paragraph: the sheet says so.
    key('ArrowRight');
    expect(phrase.value?.limit).toBe('block');
    await said('A phrase cannot go past the end of a paragraph.');
    key('ArrowLeft');
    key('ArrowLeft');
    expect(phrase.value).toBeNull();
    expect(definition.value?.word).toBe('gato');
    // Back past the word it started on: a phrase before it.
    key('ArrowLeft');
    expect(phrase.value?.text).toBe('El gato');
  });
});

describe('saving a phrase from its sheet (test readers A, B, C and E)', () => {
  function open(from: number, to: number, ...paragraphs: string[]): HTMLElement[] {
    const words = book(...paragraphs);
    act(() => void openPhrase(words[from]!, words[to]!));
    render(<DefinitionPopup />);
    return words;
  }
  beforeEach(async () => {
    toasts.value = [];
    clearPopupUndo();
    await phraseStore.load('es');
    for (const row of phraseStore.list('es')) await phraseStore.remove('es', row.id);
  });

  it('is named for the words on the page when a saved phrase is met again in another wording', async () => {
    const words = book('El gato duerme mucho. Los gatos duermen.');
    await phraseStore.put({ language: 'es', id: 'el gato', text: 'El gato', words: ['el', 'gato'], translation: null, sentence: null, book: null, level: 1, saved: new Date().toISOString() });
    act(() => void openPhrase(words[4]!, words[5]!, { savedId: 'el gato' }));
    render(<DefinitionPopup />);
    expect(screen.getByRole('dialog', { name: 'Phrase: Los gatos' })).toBeTruthy();
    // It shows the saved phrase's level.
    const status = await screen.findByRole('group', { name: 'Phrase level' });
    await waitFor(() => expect(within(status).getByRole('button', { name: /Learning/ }).getAttribute('aria-pressed')).toBe('true'));
  });

  it('saves with a level, shows no message (Ane, 9 Dec), and raises no toast when the panel closes', async () => {
    // "Go to the next word" turned off (Settings, Reading): the card stays on the phrase after a level.
    moveAfterMark.value = false;
    onTestFinished(() => void (moveAfterMark.value = true));
    open(0, 2, 'El gato duerme mucho.');
    expect(screen.queryByRole('button', { name: 'Save phrase' })).toBeNull();
    const status = await screen.findByRole('group', { name: 'Phrase level' });
    expect(status.querySelector('[aria-pressed="true"]')).toBeNull();
    fireEvent.click(within(status).getByRole('button', { name: /Learning/ }));
    await waitFor(() => expect(phraseStore.list('es')).toHaveLength(1));
    expect(phraseStore.list('es')[0]!.level).toBe(1);
    expect(document.querySelector('.panel-message-line')).toBeNull();
    await waitFor(() => expect(within(status).getByRole('button', { name: /Learning/ }).getAttribute('aria-pressed')).toBe('true'));
    // Saved: the levels stay for choosing another.
    expect(screen.getByRole('group', { name: 'Phrase level' })).toBeTruthy();
    act(() => closePopup());
    expect(toasts.value).toEqual([]);
  });

  it('does not save a phrase closed without a level (Ane, 4 Dec, in place of story M4)', async () => {
    open(0, 2, 'El gato duerme mucho.');
    await screen.findByRole('group', { name: 'Phrase level' });
    act(() => closePopup());
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(phraseStore.list('es')).toHaveLength(0);
    expect(toasts.value).toHaveLength(0);
  });

  it('saves as Unknown too', async () => {
    open(0, 2, 'El gato duerme mucho.');
    fireEvent.click(within(await screen.findByRole('group', { name: 'Phrase level' })).getByRole('button', { name: /Unknown/ }));
    await waitFor(() => expect(phraseStore.list('es')[0]?.level).toBe(0));
  });

  it('takes the number keys for the levels, with their chips on the buttons', async () => {
    // "Go to the next word" turned off (Settings, Reading): the card stays on the phrase after a level.
    moveAfterMark.value = false;
    onTestFinished(() => void (moveAfterMark.value = true));
    open(0, 2, 'El gato duerme mucho.');
    const status = await screen.findByRole('group', { name: 'Phrase level' });
    expect([...status.querySelectorAll('.key-chip')].map((chip) => chip.textContent)).toEqual(['1', '2', '3', 'I']);
    act(() => handleKeydown(new KeyboardEvent('keydown', { key: '3', code: 'Digit3' })));
    await waitFor(() => expect(phraseStore.list('es')[0]?.level).toBe(2));
    act(() => handleKeydown(new KeyboardEvent('keydown', { key: '2', code: 'Digit2' })));
    await waitFor(() => expect(phraseStore.list('es')[0]?.level).toBe(1));
  });

  it('goes on after a level as a word does, at once, and the phrase gets the translation that had not come yet', async () => {
    let arrive = (_: string): void => {};
    route.translate.mockImplementationOnce(() => new Promise<string>((resolve) => (arrive = resolve)));
    open(0, 2, 'El gato duerme mucho.');
    fireEvent.click(within(await screen.findByRole('group', { name: 'Phrase level' })).getByRole('button', { name: /Learning/ }));
    expect(shownPhrase()).toBeNull();
    await waitFor(() => expect(phraseStore.list('es')[0]?.translation).toBe('[El gato duerme]'));
    arrive('late');
  });

  it('has Previous and Next under the levels, as a word\'s popup has', async () => {
    open(1, 2, 'El gato duerme mucho.');
    const moves = screen.getByRole('group', { name: 'Step through words' });
    expect(within(moves).getByRole('button', { name: /Previous/ })).toBeTruthy();
    expect(within(moves).getByRole('button', { name: /Next/ })).toBeTruthy();
  });

  it('keeps a translation made later on a phrase saved without one', async () => {
    route.translationSupport.mockImplementation(async () => 'none');
    open(0, 1, 'El gato duerme mucho.');
    fireEvent.click(within(await screen.findByRole('group', { name: 'Phrase level' })).getByRole('button', { name: /Learning/ }));
    await waitFor(() => expect(phraseStore.list('es')).toHaveLength(1));
    expect(phraseStore.list('es')[0]!.translation).toBeNull();
    act(() => closePopup());
    cleanup();
    route.translationSupport.mockImplementation(async () => 'ready');
    // With the test on Learning words turned on (a setting, off unless chosen: Ane, 8 Dec), a Learning phrase opens on
    // Recall, its translation covered.
    coverLearning.value = true;
    onTestFinished(() => void (coverLearning.value = false));
    open(0, 1, 'El gato duerme mucho.');
    fireEvent.click(await screen.findByRole('button', { name: 'Show definition' }));
    await screen.findByText('[El gato]');
    await waitFor(() => expect(phraseStore.list('es')[0]!.translation).toBe('[El gato]'));
  });
});

describe('a phrase with no translation (stories PD1 to PD4)', () => {
  function open(from: number, to: number, ...paragraphs: string[]): HTMLElement[] {
    const words = book(...paragraphs);
    act(() => void openPhrase(words[from]!, words[to]!));
    render(<DefinitionPopup />);
    return words;
  }
  const pick = async (name: RegExp) => fireEvent.click(within(await screen.findByRole('group', { name: 'Phrase level' })).getByRole('button', { name }));

  it("shows the phrase's dictionary entry, headed by its form, and saves it with the phrase and its translation", async () => {
    dictionary.phrases = { 'echar de menos': 'to miss (someone or something)' };
    // The words' dictionary forms come from the lemma cache: "echo" is a form of echar.
    const { forms } = await import('../src/phrases/forms');
    forms.learn('es', 'echo', 'echar');
    open(0, 2, 'Echo de menos el mar.');
    await screen.findByText('echar de menos: to miss (someone or something)');
    // The device translates too, kept with the phrase.
    await waitFor(() => expect(route.translate).toHaveBeenCalled());
    await pick(/Learning/);
    await waitFor(() => expect(phraseStore.list('es')[0]?.definition).toEqual({ text: 'to miss (someone or something)', from: 'dictionary', head: 'echar de menos' }));
    const row = phraseStore.list('es')[0]!;
    expect(row.translation).toBe('[Echo de menos]');
  });

  it('says why there is none, and keeps a definition written before the level is picked as Yours', async () => {
    route.translationSupport.mockImplementation(async () => 'none');
    open(0, 1, 'El gato duerme mucho.');
    await screen.findByLabelText('There is no definition yet, because there is no translator for Spanish in this browser.');
    fireEvent.click(screen.getByRole('button', { name: 'Add a definition' }));
    fireEvent.input(screen.getByRole('textbox', { name: 'Your definition' }), { target: { value: '  the  cat ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    await screen.findByText('the cat');
    // Not saved by writing it (Ane's rule): only a level saves the phrase.
    expect(phraseStore.list('es')).toHaveLength(0);
    await pick(/Unknown/);
    await waitFor(() => expect(phraseStore.list('es')).toHaveLength(1));
    expect(phraseStore.list('es')[0]!.definition).toEqual({ text: 'the cat', from: 'yours' });
  });

  it('keeps a definition written before a level is picked when the panel closes, until the phrase is opened again (promise A-004)', async () => {
    route.translationSupport.mockImplementation(async () => 'none');
    open(0, 1, 'El perro come pan.');
    await screen.findByLabelText('There is no definition yet, because there is no translator for Spanish in this browser.');
    fireEvent.click(screen.getByRole('button', { name: 'Add a definition' }));
    const box = screen.getByRole('textbox', { name: 'Your definition' }) as HTMLInputElement;
    expect(box.placeholder).toBe('Your definition, saved when you pick a level');
    fireEvent.input(box, { target: { value: 'the dog' } });
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    await screen.findByText('the dog');
    cleanup();
    expect(phraseStore.list('es')).toHaveLength(0);
    open(0, 1, 'El perro come pan.');
    await screen.findByText('the dog');
    await pick(/Unknown/);
    await waitFor(() => expect(phraseStore.list('es')).toHaveLength(1));
    expect(phraseStore.list('es')[0]!.definition).toEqual({ text: 'the dog', from: 'yours' });
  });

  it('says a phone is offline, and promises nothing for a phrase that is not saved', async () => {
    route.translationSupport.mockImplementation(async () => ({ kind: 'ask', downloadMb: 42, memoryMb: 196 }));
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    try {
      open(0, 1, 'El gato duerme mucho.');
      await screen.findByLabelText('There is no definition yet, because you are offline.');
      expect(screen.getByRole('button', { name: 'Add a definition' })).toBeTruthy();
    } finally {
      online.mockRestore();
    }
  });

  it('says a download is needed, with Download and Add a definition, and downloads nothing until asked', async () => {
    route.translationSupport.mockImplementation(async () => ({ kind: 'ask', downloadMb: 42, memoryMb: 196 }));
    open(0, 1, 'El gato duerme mucho.');
    await screen.findByLabelText('There is no definition yet. To get one, download offline translation for Spanish (42 MB).');
    expect(screen.getByRole('button', { name: 'Download' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add a definition' })).toBeTruthy();
    expect(route.translate).not.toHaveBeenCalled();
  });
});

