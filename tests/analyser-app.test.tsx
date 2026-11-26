import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineWord, openBookFile, reader, retryDefinition } from '../src/app/actions';
import { setAnalyserEnabled } from '../src/app/analysers';
import { AnalyserQuestion } from '../src/app/components/AnalyserQuestion';
import { DefinitionPopup } from '../src/app/components/DefinitionPopup';
import { SettingsModal } from '../src/app/components/SettingsModal';
import { Toasts } from '../src/app/components/Toasts';
import { analyserDownloaded, analyserHeld, analyserStates, analyserTimes, definition, language, modal, toasts } from '../src/app/state';
import { lookupWord } from '../src/dictionary/lookup';
import { openEpub } from '../src/epub/epub';
import { analyserTimings, analyserWasStarted, isAnalyserDownloaded, isAnalyserLoaded, loadAnalyser, removeAnalyserData, unloadAnalyser } from '../src/text/analysers/index';
import { setAnalyser, type Token } from '../src/text/tokenizer';
import type { Book, LookupResult } from '../src/types';
import { vocabulary } from '../src/vocab/vocabulary';

const openBook = await vi.hoisted(async () => {
  const { signal } = await import('@preact/signals');
  return signal<Book | null>(null);
});

vi.mock('../src/epub/epub', () => ({ openEpub: vi.fn() }));
vi.mock('../src/dictionary/lookup', () => ({ lookupWord: vi.fn(), fetchLemmas: vi.fn() }));
vi.mock('../src/reader/reader', async () => {
  const { signal } = await import('@preact/signals');
  return {
    createReader: () => ({
      book: openBook,
      busy: signal(false),
      open: vi.fn(async (book: Book) => void (openBook.value = book)),
      position: () => ({ sectionIndex: 0, scrollFraction: 0 }),
      setLanguage: vi.fn(),
    }),
  };
});
vi.mock('../src/text/analysers/index', () => ({
  analyserFor: vi.fn((language: string) =>
    language === 'ja' ? { language: 'ja', name: 'Japanese', sizeMb: 17.8, memoryMb: 115, credit: 'IPADIC dictionary', benefit: 'Verbs become whole words.' }
      : null,
  ),
  isAnalyserDownloaded: vi.fn(),
  analyserTimings: vi.fn(),
  analyserWasStarted: vi.fn(),
  removeAnalyserData: vi.fn(),
  isAnalyserLoaded: vi.fn(),
  loadAnalyser: vi.fn(),
  unloadAnalyser: vi.fn(),
}));

/** A stand-in for the Japanese analyser: 開け is a form of 開ける, anything else is one word without a dictionary form. */
const fakeAnalyser = {
  tokenize: (text: string): Token[] => [text === '開け' ? { text, isWord: true, lemma: '開ける' } : { text, isWord: true }],
};

const loaded = new Set<string>();
/** Languages the fake analyser was started for, kept after unloading like the real one. */
const started = new Set<string>();
/** Whether the fake analyser file is on the device. */
let stored = false;

function fakeBook(language: string, text: string): Book {
  return {
    title: `A ${language} book`,
    author: 'Someone',
    language,
    toc: [],
    sectionCount: 1,
    textBlocks: async () => [text],
    section: async () => ({ index: 0, html: '', css: '' }),
    resolve: () => null,
    close: () => {},
  };
}

async function openTestBook(languageCode: string, text: string): Promise<void> {
  vi.mocked(openEpub).mockResolvedValue(fakeBook(languageCode, text));
  await openBookFile(new File(['x'], 'book.epub'));
}

const JAPANESE = '昔々、ある村におじいさんとおばあさんが住んでいました。';
const ENGLISH = 'Once upon a time there lived an old man in a small village';

/** The question dialog and the toasts, as the App renders them. */
function Screen() {
  return (
    <>
      {modal.value === 'analyser' && <AnalyserQuestion />}
      <Toasts />
    </>
  );
}

const answers = () => JSON.parse(localStorage.getItem('hilight-analysers') ?? '{}');

beforeEach(async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  // Cancels a load left running by the previous test.
  setAnalyserEnabled('ja', false);
  localStorage.clear();
  toasts.value = [];
  modal.value = null;
  definition.value = null;
  analyserStates.value = {};
  analyserDownloaded.value = {};
  analyserHeld.value = {};
  analyserTimes.value = {};
  openBook.value = null;
  language.value = 'en';
  loaded.clear();
  setAnalyser('ja', null);
  await vocabulary.set('ja', vocabulary.saved('ja').map((w) => ({ word: w.word, level: 0 })));
  vi.mocked(reader.setLanguage).mockClear();
  vi.mocked(unloadAnalyser).mockReset().mockImplementation((code) => {
    loaded.delete(code);
    setAnalyser(code, null);
  });
  vi.mocked(isAnalyserLoaded).mockImplementation((code) => loaded.has(code));
  vi.mocked(loadAnalyser)
    .mockReset()
    .mockImplementation(async (code, onProgress) => {
      onProgress?.(0.5);
      loaded.add(code);
      started.add(code);
      setAnalyser(code, fakeAnalyser);
    });
  vi.mocked(analyserTimings).mockReset().mockReturnValue(null);
  vi.mocked(analyserWasStarted).mockReset().mockImplementation((code) => started.has(code));
  started.clear();
  stored = false;
  vi.mocked(isAnalyserDownloaded).mockReset().mockImplementation(async () => stored);
  vi.mocked(removeAnalyserData)
    .mockReset()
    .mockImplementation(async () => void (stored = false));
  vi.mocked(lookupWord).mockReset().mockReturnValue(new Promise(() => {}));
});

afterEach(cleanup);

describe('asking whether to download the analyser', () => {
  it('asks when a Japanese book opens and no answer is stored, and not for an English book', async () => {
    render(<Screen />);
    await act(() => openTestBook('en', ENGLISH));
    expect(screen.queryByRole('dialog')).toBeNull();

    await act(() => openTestBook('ja', JAPANESE));
    const dialog = await screen.findByRole('dialog', { name: 'Better word splitting for Japanese' });
    expect(dialog.textContent).toContain('Verbs become whole words.');
    expect(dialog.textContent).toContain('17.8 MB');
    expect(loadAnalyser).not.toHaveBeenCalled();
    // Opened by the book, not from a control: no focus ring on the close button, even after keys were used.
    expect(within(dialog).getByRole('button', { name: 'Close' }).hasAttribute('data-quiet-focus')).toBe(true);
  });

  it('says the data is already on this device instead of naming a download', async () => {
    stored = true;
    render(<Screen />);
    await act(() => openTestBook('ja', JAPANESE));
    const dialog = await screen.findByRole('dialog', { name: 'Better word splitting for Japanese' });
    await waitFor(() => expect(dialog.textContent).toContain('already on this device'));
    expect(dialog.textContent).not.toContain('17.8 MB');
  });

  it('on Download stores yes, loads the analyser, then highlights the page again', async () => {
    render(<Screen />);
    await act(() => openTestBook('ja', JAPANESE));
    vi.mocked(reader.setLanguage).mockClear();
    fireEvent.click(await screen.findByRole('button', { name: 'Download' }));
    expect(answers()).toEqual({ ja: 'yes' });
    expect(loadAnalyser).toHaveBeenCalledWith('ja', expect.any(Function));
    await waitFor(() => expect(reader.setLanguage).toHaveBeenCalledWith('ja'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(analyserStates.value.ja).toEqual({ kind: 'on' });
  });

  it('on Not now stores no and does not load', async () => {
    render(<Screen />);
    await act(() => openTestBook('ja', JAPANESE));
    fireEvent.click(await screen.findByRole('button', { name: 'Not now' }));
    expect(answers()).toEqual({ ja: 'no' });
    expect(loadAnalyser).not.toHaveBeenCalled();

    await act(() => openTestBook('ja', JAPANESE));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('with a stored yes, shows the book first and then loads without asking', async () => {
    localStorage.setItem('hilight-analysers', JSON.stringify({ ja: 'yes' }));
    let finish = () => {};
    vi.mocked(loadAnalyser).mockImplementation(
      (code) =>
        new Promise<void>((resolve) => {
          finish = () => {
            loaded.add(code);
            resolve();
          };
        }),
    );
    render(<Screen />);
    await act(() => openTestBook('ja', JAPANESE));
    expect(openBook.value).not.toBeNull();
    expect(loadAnalyser).toHaveBeenCalledOnce();
    expect(screen.queryByRole('dialog')).toBeNull();
    vi.mocked(reader.setLanguage).mockClear();
    await act(async () => {});
    expect(reader.setLanguage).not.toHaveBeenCalled();

    finish();
    await waitFor(() => expect(reader.setLanguage).toHaveBeenCalledWith('ja'));
  });

  it('when the load fails, says so once and leaves the page as it is', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    localStorage.setItem('hilight-analysers', JSON.stringify({ ja: 'yes' }));
    vi.mocked(loadAnalyser).mockRejectedValue(new TypeError('Failed to fetch'));
    render(<Screen />);
    await act(() => openTestBook('ja', JAPANESE));
    expect(
      await screen.findByText(
        'Could not load the Japanese word data. Downloading it needs an internet connection. Reading continues with basic word splitting. You can try again under Settings.',
      ),
    ).toBeTruthy();
    expect(toasts.value).toHaveLength(1);
    // Once, when the book was opened in Japanese; not again after the failure.
    expect(reader.setLanguage).toHaveBeenCalledOnce();
    expect(analyserStates.value.ja).toEqual({ kind: 'failed' });
  });

  it('when a file already on the device fails to start, does not ask for a connection', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    localStorage.setItem('hilight-analysers', JSON.stringify({ ja: 'yes' }));
    stored = true;
    vi.mocked(loadAnalyser).mockRejectedValue(new Error('WASM failed to start'));
    render(<Screen />);
    await act(() => openTestBook('ja', JAPANESE));
    expect(
      await screen.findByText(
        'Could not load the Japanese word data. Reading continues with basic word splitting. You can try again under Settings.',
      ),
    ).toBeTruthy();
  });
});

describe('the Word analysis settings', () => {
  it('shows the state, the size and the credit, and the switch unloads and highlights again', async () => {
    language.value = 'ja';
    setAnalyserEnabled('ja', true);
    await waitFor(() => expect(analyserStates.value.ja).toEqual({ kind: 'on' }));
    vi.mocked(reader.setLanguage).mockClear();

    render(<SettingsModal />);
    const toggle = screen.getByRole<HTMLInputElement>('switch', { name: 'Japanese' });
    expect(toggle.checked).toBe(true);
    expect(screen.getByText('In use')).toBeTruthy();
    expect(document.body.textContent).toContain('Verbs become whole words. 17.8 MB download. It takes about 115 MB of memory while in use.');
    expect(screen.queryByRole('button', { name: 'Remove data' })).toBeNull();

    fireEvent.click(toggle);
    expect(unloadAnalyser).toHaveBeenCalledWith('ja');
    expect(reader.setLanguage).toHaveBeenCalledWith('ja');
    expect(answers()).toEqual({ ja: 'no' });
    expect(await screen.findByText('Not in use. Its memory is freed when the page reloads.')).toBeTruthy();
  });

  it('shows that the data is on this device, and Remove data turns the analyser off and deletes it', async () => {
    language.value = 'ja';
    stored = true;
    setAnalyserEnabled('ja', true);
    await waitFor(() => expect(analyserStates.value.ja).toEqual({ kind: 'on' }));
    vi.mocked(reader.setLanguage).mockClear();

    render(<SettingsModal />);
    expect(await screen.findByText(/17\.8 MB, on this device/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Remove data' }));
    await waitFor(() => expect(removeAnalyserData).toHaveBeenCalledWith('ja'));
    expect(answers()).toEqual({ ja: 'no' });
    expect(reader.setLanguage).toHaveBeenCalledWith('ja');
    expect(await screen.findByText(/17\.8 MB download/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Remove data' })).toBeNull();
    expect(screen.getByRole<HTMLInputElement>('switch', { name: 'Japanese' }).checked).toBe(false);
  });

  it('shows the download progress and a failure with a way to try again', async () => {
    render(<SettingsModal />);
    act(() => void (analyserStates.value = { ja: { kind: 'loading', progress: 0.42 } }));
    expect(screen.getByText('Downloading 42%')).toBeTruthy();

    act(() => void (analyserStates.value = { ja: { kind: 'failed' } }));
    expect(screen.getByText('Could not be loaded')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(loadAnalyser).toHaveBeenCalledWith('ja', expect.any(Function));
  });
});

describe('start timings and held memory in Settings', () => {
  it('shows the last start, saves it, and words a first download and a cached start differently', async () => {
    language.value = 'ja';
    vi.mocked(analyserTimings).mockReturnValue({ downloadMs: 7700, startMs: 2100, cached: false });
    setAnalyserEnabled('ja', true);
    await waitFor(() => expect(analyserStates.value.ja).toEqual({ kind: 'on' }));
    expect(JSON.parse(localStorage.getItem('hilight-analyser-timings') ?? '{}')).toEqual({ ja: { downloadMs: 7700, startMs: 2100, cached: false } });

    render(<SettingsModal />);
    expect(screen.getByText('Last start: 9.8 s (7.7 s to download, 2.1 s to start).')).toBeTruthy();
    act(() => void (analyserTimes.value = { ja: { downloadMs: 300, startMs: 2100, cached: true } }));
    expect(screen.getByText('Last start: 2.4 s (0.3 s to read the file from this device, 2.1 s to start).')).toBeTruthy();
  });

  it('shows nothing about timings before a start', () => {
    render(<SettingsModal />);
    expect(document.body.textContent).not.toContain('Last start');
  });

  it('says the memory is held after switching off, with a Reload button, until it is switched on again', async () => {
    language.value = 'ja';
    setAnalyserEnabled('ja', true);
    await waitFor(() => expect(analyserStates.value.ja).toEqual({ kind: 'on' }));
    render(<SettingsModal />);
    expect(screen.queryByRole('button', { name: 'Reload' })).toBeNull();

    fireEvent.click(screen.getByRole('switch', { name: 'Japanese' }));
    expect(await screen.findByText('Not in use. Its memory is freed when the page reloads.')).toBeTruthy();
    const reload = vi.fn();
    vi.stubGlobal('location', { ...window.location, reload });
    fireEvent.click(screen.getByRole('button', { name: 'Reload' }));
    expect(reload).toHaveBeenCalledOnce();
    vi.unstubAllGlobals();
    vi.stubGlobal('matchMedia', () => ({ matches: false }));

    fireEvent.click(screen.getByRole('switch', { name: 'Japanese' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Reload' })).toBeNull());
    expect(screen.queryByText(/freed when the page reloads/)).toBeNull();
  });

  it('shows plain "Not in use" when the analyser was never started', async () => {
    render(<SettingsModal />);
    expect(screen.getByText('Not in use')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reload' })).toBeNull();
  });

  it('says the memory is held when a load switched off during start-up finishes starting', async () => {
    let cancelled!: () => void;
    vi.mocked(loadAnalyser).mockImplementation(
      (code) =>
        new Promise((_, reject) => {
          cancelled = () => {
            started.add(code);
            reject(new Error('The Japanese analyser was unloaded while loading'));
          };
        }),
    );
    setAnalyserEnabled('ja', true);
    setAnalyserEnabled('ja', false);
    render(<SettingsModal />);
    expect(screen.getByText('Not in use')).toBeTruthy();
    act(() => cancelled());
    expect(await screen.findByText('Not in use. Its memory is freed when the page reloads.')).toBeTruthy();
    expect(analyserHeld.value.ja).toBe(true);
  });
});

describe('the definition popup with an analyser', () => {
  function page(html: string): HTMLElement {
    const host = document.createElement('div');
    host.innerHTML = html;
    document.body.append(host);
    return host;
  }

  it('shows the printed form, its reading and the dictionary form, for a word in two pieces', async () => {
    language.value = 'ja';
    const host = page(
      '<span class="hl-word" data-word="言い聞かせる" data-reading="いいきかせた">言い聞</span>' +
        '<b><span class="hl-word" data-word="言い聞かせる" data-cont="">かせた</span></b>' +
        '<span class="hl-word" data-word="言い聞かせる">言い聞かせる</span>',
    );
    render(<DefinitionPopup />);
    act(() => defineWord(host.querySelector<HTMLElement>('[data-cont]')!));
    expect(definition.value).toMatchObject({ word: '言い聞かせる', printed: '言い聞かせた', reading: 'いいきかせた' });
    expect(lookupWord).toHaveBeenCalledWith('ja', '言い聞かせる', { fresh: false, signal: expect.any(AbortSignal) });
    const popup = await screen.findByRole('dialog');
    expect(popup.querySelector('.hl-popup-word')?.textContent).toBe('言い聞かせた · いいきかせた → 言い聞かせる');
    host.remove();
  });

  it('shows a gloss at once, before the lookup returns', async () => {
    language.value = 'ja';
    const host = page('<span class="hl-word" data-word="猫" data-reading="ねこ" data-gloss="cat">猫</span>');
    render(<DefinitionPopup />);
    act(() => defineWord(host.querySelector<HTMLElement>('.hl-word')!));
    const popup = await screen.findByRole('dialog');
    expect(popup.querySelector('.hl-popup-word')?.textContent).toBe('猫 · ねこ');
    expect(popup.querySelector('.hl-popup-defs')?.textContent).toBe('cat');
    expect(popup.textContent).toContain('Looking up...');
    host.remove();
  });

  it('asks the dictionary for the lookup form and shows it, the pinyin and the gloss with its source', async () => {
    language.value = 'zh';
    let answer: (result: LookupResult) => void = () => {};
    vi.mocked(lookupWord).mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const host = page(
      '<span class="hl-word" data-word="电话" data-reading="diànhuà" data-gloss="telephone; phone call" data-lookup="電話">电话</span>',
    );
    render(<DefinitionPopup />);
    act(() => defineWord(host.querySelector<HTMLElement>('.hl-word')!));
    expect(definition.value).toMatchObject({ word: '电话', lookup: '電話', glossSource: 'CC-CEDICT' });
    expect(lookupWord).toHaveBeenCalledWith('zh', '電話', { fresh: false, signal: expect.any(AbortSignal) });
    const popup = await screen.findByRole('dialog');
    expect(popup.querySelector('.hl-popup-word')?.textContent).toBe('电话 (電話) · diànhuà');
    expect(popup.querySelector('.hl-popup-defs')?.textContent).toBe('telephone; phone call');
    expect(popup.querySelector('.hl-popup-source')?.textContent).toBe('CC-CEDICT');
    expect(popup.textContent).toContain('Looking up...');

    await act(async () => answer({ ok: true, entry: { word: '電話', phonetic: '', definitions: [{ partOfSpeech: 'noun', text: 'telephone call' }] } }));
    // The entry adds to the gloss, so both are shown (one that only repeats it is not: see definition-popup.test.tsx).
    expect(popup.querySelectorAll('.hl-popup-defs')).toHaveLength(2);
    expect(popup.textContent).toContain('telephone; phone call');

    vi.mocked(lookupWord).mockResolvedValue({ ok: false, reason: 'not-found' });
    await act(async () => retryDefinition());
    expect(lookupWord).toHaveBeenLastCalledWith('zh', '電話', { fresh: true, signal: expect.any(AbortSignal) });
    host.remove();
  });

  it('keeps the gloss and says nothing when the dictionary has no entry', async () => {
    language.value = 'zh';
    vi.mocked(lookupWord).mockResolvedValue({ ok: false, reason: 'not-found' });
    const host = page('<span class="hl-word" data-word="学习" data-reading="xuéxí" data-gloss="to learn; to study" data-lookup="學習">学习</span>');
    render(<DefinitionPopup />);
    act(() => defineWord(host.querySelector<HTMLElement>('.hl-word')!));
    const popup = await screen.findByRole('dialog');
    await waitFor(() => expect(popup.textContent).not.toContain('Looking up...'));
    expect(popup.querySelector('.hl-popup-defs')?.textContent).toBe('to learn; to study');
    expect(popup.textContent).not.toContain('No definition found');
    host.remove();
  });

  it('adds nothing for a word without analyser data', () => {
    language.value = 'es';
    const host = page('<span class="hl-word" data-word="casa">Casa</span>');
    defineWord(host.querySelector<HTMLElement>('.hl-word')!);
    expect(definition.value).toEqual({ word: 'casa', anchor: expect.anything(), context: expect.anything(), result: null });
    host.remove();
  });
});

describe('converting words saved before the analyser', () => {
  it('moves them to their dictionary forms once, and Undo restores the old levels', async () => {
    language.value = 'ja';
    await vocabulary.set('ja', [
      { word: '開け', level: 1 },
      { word: '猫', level: 2 },
    ]);
    render(<Screen />);
    act(() => setAnalyserEnabled('ja', true));
    expect(await screen.findByText('Updated 1 saved Japanese word to its dictionary form')).toBeTruthy();
    expect(vocabulary.level('ja', '開ける')).toBe(1);
    expect(vocabulary.level('ja', '開け')).toBe(0);
    expect(vocabulary.level('ja', '猫')).toBe(2);

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(vocabulary.level('ja', '開け')).toBe(1));
    expect(vocabulary.level('ja', '開ける')).toBe(0);
    expect(vocabulary.level('ja', '猫')).toBe(2);

    act(() => setAnalyserEnabled('ja', false));
    act(() => setAnalyserEnabled('ja', true));
    await waitFor(() => expect(analyserStates.value.ja).toEqual({ kind: 'on' }));
    await waitFor(() => expect(reader.setLanguage).toHaveBeenCalledTimes(3));
    expect(vocabulary.level('ja', '開け')).toBe(1);
    expect(toasts.value).toEqual([]);
  });

  it('Undo keeps a dictionary form the reader changed since', async () => {
    language.value = 'ja';
    await vocabulary.set('ja', [{ word: '開け', level: 1 }]);
    render(<Screen />);
    act(() => setAnalyserEnabled('ja', true));
    expect(await screen.findByText('Updated 1 saved Japanese word to its dictionary form')).toBeTruthy();
    await vocabulary.set('ja', [{ word: '開ける', level: 2 }]);
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(vocabulary.level('ja', '開け')).toBe(1));
    expect(vocabulary.level('ja', '開ける')).toBe(2);
  });

  it('says nothing when no saved word changes', async () => {
    language.value = 'ja';
    await vocabulary.set('ja', [{ word: '猫', level: 2 }]);
    render(<Screen />);
    act(() => setAnalyserEnabled('ja', true));
    await waitFor(() => expect(reader.setLanguage).toHaveBeenCalledWith('ja'));
    expect(toasts.value).toEqual([]);
  });
});
