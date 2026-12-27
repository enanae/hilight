import { meaningParts } from '../src/app/components/word-panel/senses';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineWord, retryDefinition } from '../src/app/open-word';
import { openBookFile } from '../src/app/open-book';
import { reader } from '../src/app/book-reader';
import '../src/app/actions';
import { dropWordListQuestion, packForPractice, reloadForAnalyser, setAnalyserEnabled } from '../src/app/analysers';
import { AnalyserQuestion } from '../src/app/components/AnalyserQuestion';
import { WordListQuestion } from '../src/app/components/WordListQuestion';
import { DefinitionPopup } from '../src/app/components/DefinitionPopup';
import { pressesAreDeliberate } from './support/deliberate-press';
import { StoragePage } from '../src/app/components/settings/StoragePage';
import { Toasts } from '../src/app/components/Toasts';
import { analyserDownloaded, analyserHeld, analyserStates, analyserTimes, chineseVariant, definition, language, modal, toasts } from '../src/app/state';
import { chineseScript } from '../src/text/chinese-script';
import { lookupWord } from '../src/dictionary/lookup';
import { openEpub } from '../src/epub/epub';
import { analyserFor, analyserTimings, analyserWasStarted, isAnalyserDownloaded, isAnalyserLoaded, loadAnalyser, otherAnalyserHeld, removeAnalyserData, unloadAnalyser } from '../src/text/analysers/index';
import { setAnalyser, type Token } from '../src/text/tokenizer';
import type { Book, LookupResult } from '../src/types';
import { vocabulary } from '../src/vocab/vocabulary';

const openBook = await vi.hoisted(async () => {
  const { signal } = await import('@preact/signals');
  return signal<Book | null>(null);
});

vi.mock('../src/epub/epub', async (importOriginal) => ({ ...(await importOriginal<typeof import('../src/epub/epub')>()), openEpub: vi.fn() }));
vi.mock('../src/dictionary/lookup', () => ({ lookupWord: vi.fn(), fetchLemmas: vi.fn() }));
vi.mock('../src/reader/reader', async () => {
  const { signal } = await import('@preact/signals');
  return {
    createReader: () => ({
      book: openBook,
      stepsStartAt: vi.fn(),
      busy: signal(false),
      open: vi.fn(async (book: Book) => void (openBook.value = book)),
      position: () => ({ sectionIndex: 0, scrollFraction: 0 }),
      sectionIndex: signal(0),
      headedFor: () => null,
      progress: signal(null),
      partLabel: signal(null),
      partFragment: signal<string | null | undefined>(undefined),
      setLanguage: vi.fn(),
      whenMarked: vi.fn(async () => {}),
      showLead: vi.fn(() => () => {}),
    }),
  };
});
vi.mock('../src/text/analysers/index', () => ({
  analyserFor: vi.fn((language: string) =>
    language === 'ja' ? { language: 'ja', name: 'Japanese', sizeMb: 17.8, memoryMb: 115, credit: 'IPADIC dictionary', benefit: 'Verbs become whole words.' }
      : null,
  ),
  isAnalyserDownloaded: vi.fn(),
  analyserBytesStored: vi.fn(async () => 0),
  analyserTimings: vi.fn(),
  analyserWasStarted: vi.fn(),
  removeAnalyserData: vi.fn(),
  isAnalyserLoaded: vi.fn(),
  loadAnalyser: vi.fn(),
  otherAnalyserHeld: vi.fn(),
  unloadAnalyser: vi.fn(),
  remakeWords: vi.fn(),
  setLanguagePack: vi.fn(),
  removeOtherLanguagePacks: vi.fn(() => Promise.resolve()),
  languagePackSizeMb: vi.fn(() => 0),
  allAnalysers: vi.fn(() => []),
  analyserBookText: { blocks: () => Promise.resolve([]) },
  analyserRefined: { notify: () => {} },
  analyserHoldsShownBook: vi.fn(() => false),
  analyserOpensKeptBook: vi.fn(async () => {}),
  prepareAnalyser: vi.fn(() => Promise.resolve()),
  prepareAnalyserWords: vi.fn(() => Promise.resolve()),
}));

/** A stand-in for the Japanese analyser: 開け is a form of 開ける, anything else is one word without a dictionary form. */
const fakeAnalyser = {
  tokenize: (text: string): Token[] => [text === '開け' ? { text, isWord: true, lemma: '開ける' } : { text, isWord: true }],
};

/** A stand-in for the Chinese analyser: 电话 and 電話 are one word, saved in the reader's script. */
const fakeChinese = {
  tokenize: (text: string): Token[] => {
    const known = text === '电话' || text === '電話';
    return [known ? { text, isWord: true, lemma: chineseScript() === 'traditional' ? '電話' : '电话' } : { text, isWord: true, lemma: text }];
  },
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
      <WordListQuestion />
      <Toasts />
    </>
  );
}

const answers = () => JSON.parse(localStorage.getItem('hilight-analysers') ?? '{}');

beforeEach(async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  // A word list question left by the previous test.
  dropWordListQuestion();
  // Cancels a load left running by the previous test.
  setAnalyserEnabled('ja', false);
  setAnalyserEnabled('zh', false);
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
  chineseVariant.value = 'tw';
  await vocabulary.set('zh', vocabulary.saved('zh').map((w) => ({ word: w.word, level: 0 })));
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
      setAnalyser(code, code === 'zh' ? fakeChinese : fakeAnalyser);
    });
  vi.mocked(analyserTimings).mockReset().mockReturnValue(null);
  vi.mocked(analyserWasStarted).mockReset().mockImplementation((code) => started.has(code));
  vi.mocked(otherAnalyserHeld).mockReset().mockImplementation((code) => [...started].find((other) => other !== code) ?? null);
  started.clear();
  stored = false;
  vi.mocked(isAnalyserDownloaded).mockReset().mockImplementation(async () => stored);
  vi.mocked(removeAnalyserData)
    .mockReset()
    .mockImplementation(async () => void (stored = false));
  vi.mocked(lookupWord).mockReset().mockReturnValue(new Promise(() => {}));
});

afterEach(cleanup);

/** What the low line shows of a definition (meaningParts' gloss). */
const LINE_OF = (text: string) => meaningParts(text).gloss;

describe('asking whether to download the word list (story O3)', () => {
  const question = () => screen.findByRole('region', { name: 'This book is in Japanese.' });

  it('asks before a Japanese book’s first page when no answer is stored, and not for an English book', async () => {
    render(<Screen />);
    await act(() => openTestBook('en', ENGLISH));
    expect(screen.queryByRole('region')).toBeNull();

    void openTestBook('ja', JAPANESE);
    const page = await question();
    expect(page.textContent).toContain('Japanese has no spaces between words. HiLight uses a language pack (a one-time download of about 18 MB)');
    expect(page.textContent).toMatch(/With the language pack, opening a long book may take longer on an older (phone|tablet|iPhone|iPad|computer)\./);
    expect(loadAnalyser).not.toHaveBeenCalled();
    expect(within(page).getAllByRole('button').map((b) => b.textContent)).toEqual(['Download and start reading', 'Start without it']);
  });

  it('says the word list is already on this device instead of naming a download', async () => {
    stored = true;
    render(<Screen />);
    void openTestBook('ja', JAPANESE);
    const page = await question();
    await waitFor(() => expect(page.textContent).toContain('(already on this device)'));
    expect(within(page).getByRole('button', { name: 'Start reading with it' })).toBeTruthy();
  });

  it('on Download and start reading stores yes, opens the book, then loads the analyser and highlights the page again', async () => {
    render(<Screen />);
    const opened = openTestBook('ja', JAPANESE);
    vi.mocked(reader.setLanguage).mockClear();
    fireEvent.click(within(await question()).getByRole('button', { name: 'Download and start reading' }));
    expect(answers()).toEqual({ ja: 'yes' });
    await act(() => opened);
    expect(loadAnalyser).toHaveBeenCalledWith('ja', expect.any(Function));
    // Ready once the saved words are in the pack's forms, and the page is highlighted again with it then.
    await waitFor(() => expect(analyserStates.value.ja).toEqual({ kind: 'on' }));
    expect(reader.setLanguage).toHaveBeenLastCalledWith('ja');
    expect(screen.queryByRole('region')).toBeNull();
  });

  it('on Start without it stores no and does not load; the next Japanese book is not asked', async () => {
    render(<Screen />);
    const opened = openTestBook('ja', JAPANESE);
    fireEvent.click(within(await question()).getByRole('button', { name: 'Start without it' }));
    await act(() => opened);
    expect(answers()).toEqual({ ja: 'no' });
    expect(loadAnalyser).not.toHaveBeenCalled();

    await act(() => openTestBook('ja', JAPANESE));
    expect(screen.queryByRole('region')).toBeNull();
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
        'Could not download the Japanese language pack. Check your internet connection, then press Try again.',
      ),
    ).toBeTruthy();
    expect(toasts.value).toHaveLength(1);
    // Once, when the book was opened in Japanese; not again after the failure.
    expect(reader.setLanguage).toHaveBeenCalledOnce();
    expect(analyserStates.value.ja).toEqual({ kind: 'failed', reason: null });

    // Try again on the message line loads it again (launch checklist 2.6); still offline, it says so again, once.
    const first = toasts.value[0];
    vi.mocked(loadAnalyser).mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(loadAnalyser).toHaveBeenCalledOnce());
    await waitFor(() => expect(toasts.value.length === 1 && toasts.value[0] !== first).toBe(true));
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
        'Could not load the Japanese language pack, so HiLight finds words in a simpler way for now. Press Try again to load it.',
      ),
    ).toBeTruthy();
  });
});

describe('word data on the Storage page', () => {
  /** The row of the language's word data. */
  const row = () => screen.getByText('Japanese language pack').closest<HTMLElement>('.stored-row')!;

  it('lists the data on this device with its size, and Remove asks first, then turns the analyser off and deletes it', async () => {
    language.value = 'ja';
    stored = true;
    setAnalyserEnabled('ja', true);
    await waitFor(() => expect(analyserStates.value.ja).toEqual({ kind: 'on' }));
    vi.mocked(reader.setLanguage).mockClear();

    render(<StoragePage onGo={() => {}} />);
    await waitFor(() => expect(row().textContent).toContain('18\u00a0MB'));
    fireEvent.click(within(row()).getByRole('button', { name: 'Remove Japanese language pack' }));
    expect(removeAnalyserData).not.toHaveBeenCalled();
    pressesAreDeliberate();
    fireEvent.click(within(row()).getByRole('button', { name: 'Remove Japanese language pack' }));
    await waitFor(() => expect(removeAnalyserData).toHaveBeenCalledWith('ja'));
    expect(answers()).toEqual({ ja: 'no' });
    expect(reader.setLanguage).toHaveBeenCalledWith('ja');
    await waitFor(() => expect(row().textContent).toContain('Removed. You can download it again.'));
    expect(within(row()).getByRole('button', { name: 'Download Japanese language pack' })).toBeTruthy();
  });

  it('offers to get the data of the language being read when it is not on this device', async () => {
    language.value = 'ja';
    render(<StoragePage onGo={() => {}} />);
    await waitFor(() => expect(row().textContent).toContain('For finding the words in Japanese text'));
    expect(row().closest('.card-section')?.textContent).toMatch(/^Downloads that are not on this computer/);
    fireEvent.click(within(row()).getByRole('button', { name: 'Download Japanese language pack' }));
    expect(answers()).toEqual({ ja: 'yes' });
    expect(loadAnalyser).toHaveBeenCalledWith('ja', expect.any(Function));
    // Downloaded: the row stays where the button was pressed, and can be removed there.
    act(() => void (analyserDownloaded.value = { ja: true }));
    expect(row().textContent).toContain('Downloaded.');
    expect(row().closest('.card-section')?.textContent).toMatch(/^Downloads that are not on this computer/);
    expect(within(row()).getByRole('button', { name: 'Remove Japanese language pack' })).toBeTruthy();
  });

  it('leaves out the data of other languages that is not on this device', async () => {
    language.value = 'es';
    render(<StoragePage onGo={() => {}} />);
    await waitFor(() => expect(screen.queryByText('Korean language pack')).toBeNull());
    expect(screen.queryByText('Japanese language pack')).toBeNull();
  });

  it('shows the download progress and a failure, which Get tries again', async () => {
    language.value = 'ja';
    render(<StoragePage onGo={() => {}} />);
    act(() => void (analyserStates.value = { ja: { kind: 'loading', progress: 0.42 } }));
    expect(row().textContent).toContain('Downloading: 42%');

    act(() => void (analyserStates.value = { ja: { kind: 'failed', reason: null } }));
    expect(row().textContent).toContain('Could not load the Japanese language pack. Press Download to try again.');
    fireEvent.click(within(row()).getByRole('button', { name: 'Download Japanese language pack' }));
    expect(loadAnalyser).toHaveBeenCalledWith('ja', expect.any(Function));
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
    expect(lookupWord).toHaveBeenCalledWith('ja', '言い聞かせる', { fresh: false, signal: expect.any(AbortSignal), printed: '言い聞かせた', opening: true, before: '' });
    const popup = await screen.findByRole('dialog');
    // The low line: the printed form with its reading over its kanji alone (furigana, Ane 17 Dec), then the dictionary form.
    expect(popup.querySelector('.word-panel-low-word')?.textContent).toBe('言いい聞きかせた');
    expect([...popup.querySelectorAll('.word-panel-low-word rt')].map((rt) => rt.textContent)).toEqual(['い', 'き']);
    expect(popup.querySelector('.word-panel-low-base')?.textContent).toBe('言い聞かせる');
    host.remove();
  });

  it('shows a gloss at once, before the lookup returns', async () => {
    language.value = 'ja';
    const host = page('<span class="hl-word" data-word="猫" data-reading="ねこ" data-gloss="cat">猫</span>');
    render(<DefinitionPopup />);
    act(() => defineWord(host.querySelector<HTMLElement>('.hl-word')!));
    const popup = await screen.findByRole('dialog');
    expect(popup.querySelector('.word-panel-low-word rt')?.textContent).toBe('ねこ');
    expect(popup.querySelector('.word-panel-low-gloss')?.textContent).toBe('cat');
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
    expect(popup.querySelector('.word-panel-low-word rt')?.textContent).toBe('diànhuà');
    expect(popup.querySelector('.word-panel-low-gloss')?.textContent).toBe(LINE_OF('telephone; phone call'));

    await act(async () => answer({ ok: true, entry: { word: '電話', phonetic: '', definitions: [{ partOfSpeech: 'noun', text: 'telephone call' }] } }));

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
    await waitFor(() => expect(definition.value?.result).toBeTruthy());
    expect(popup.querySelector('.word-panel-low-gloss')?.textContent).toBe(LINE_OF('to learn; to study'));
    expect(popup.textContent).not.toContain('No definition was found.');
    host.remove();
  });

  it('adds nothing for a word without analyser data', () => {
    language.value = 'es';
    const host = page('<span class="hl-word" data-word="casa">Casa</span>');
    defineWord(host.querySelector<HTMLElement>('.hl-word')!);
    expect(definition.value).toEqual({ word: 'casa', anchor: expect.anything(), openedBy: 'reader', context: expect.anything(), result: null });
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
    expect(await screen.findByText('1 saved Japanese word is now listed under its dictionary form.')).toBeTruthy();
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
    // Nothing converted again: no new Undo (the line that said the first one was taken back may still be there).
    expect(toasts.value.filter((toast) => toast.kind === 'undo')).toEqual([]);
  });

  it('moves words marked while the pack is off when it is on again, and no word marked with it', async () => {
    language.value = 'ja';
    await vocabulary.set('ja', [{ word: '猫', level: 2 }]);
    render(<Screen />);
    act(() => setAnalyserEnabled('ja', true));
    await waitFor(() => expect(localStorage.getItem('hilight-analysers-converted')).toBe('["ja"]'));
    // Marked with the pack: right as it is, though the pack alone reads it as another word.
    await vocabulary.set('ja', [{ word: '開け', level: 2 }]);
    await vocabulary.set('ja', [{ word: '開け', level: 2, changed: Date.now() - 60_000 }], { exact: true, dated: true });
    act(() => setAnalyserEnabled('ja', false));
    act(() => setAnalyserEnabled('ja', true));
    await waitFor(() => expect(analyserStates.value.ja).toEqual({ kind: 'on' }));
    expect(vocabulary.level('ja', '開け')).toBe(2);

    act(() => setAnalyserEnabled('ja', false));
    await vocabulary.set('ja', [{ word: '開け', level: 1 }]);
    act(() => setAnalyserEnabled('ja', true));
    await waitFor(() => expect(vocabulary.level('ja', '開ける')).toBe(1));
    expect(vocabulary.level('ja', '開け')).toBe(0);
    expect(vocabulary.level('ja', '猫')).toBe(2);
    await waitFor(() => expect(localStorage.getItem('hilight-marked-without-pack')).toBe('{}'));
  });

  it('Undo keeps a dictionary form the reader changed since', async () => {
    language.value = 'ja';
    await vocabulary.set('ja', [{ word: '開け', level: 1 }]);
    render(<Screen />);
    act(() => setAnalyserEnabled('ja', true));
    expect(await screen.findByText('1 saved Japanese word is now listed under its dictionary form.')).toBeTruthy();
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

describe('Chinese words in the script the reader chose', () => {
  it('moves words saved in Simplified to Traditional, and back when the reader picks the mainland', async () => {
    language.value = 'zh';
    await vocabulary.set('zh', [{ word: '电话', level: 1 }]);
    render(<Screen />);
    act(() => setAnalyserEnabled('zh', true));
    expect(await screen.findByText('1 saved Chinese word is now written in Traditional characters.')).toBeTruthy();
    expect(vocabulary.saved('zh')).toEqual([{ word: '電話', level: 1 }]);

    act(() => void (chineseVariant.value = 'cn'));
    expect(await screen.findByText('1 saved Chinese word is now written in Simplified characters.')).toBeTruthy();
    expect(vocabulary.saved('zh')).toEqual([{ word: '电话', level: 1 }]);

    act(() => void (chineseVariant.value = 'tw'));
    await waitFor(() => expect(vocabulary.saved('zh')).toEqual([{ word: '電話', level: 1 }]));
    // Either spelling shows the level (src/vocab/both-scripts.ts).
    expect(vocabulary.level('zh', '电话')).toBe(1);
  });
});

describe('Practice opened with no book shown', () => {
  beforeEach(() => localStorage.setItem('hilight-analysers', JSON.stringify({ ja: 'yes' })));

  it('starts a pack that is on the device', async () => {
    vi.mocked(isAnalyserDownloaded).mockResolvedValue(true);
    await act(() => packForPractice('ja'));
    expect(loadAnalyser).toHaveBeenCalledWith('ja', expect.any(Function));
  });

  it('downloads nothing', async () => {
    vi.mocked(isAnalyserDownloaded).mockResolvedValue(false);
    await act(() => packForPractice('ja'));
    expect(loadAnalyser).not.toHaveBeenCalled();
  });

  it('leaves a pack the reader turned off alone', async () => {
    localStorage.setItem('hilight-analysers', JSON.stringify({ ja: 'no' }));
    vi.mocked(isAnalyserDownloaded).mockResolvedValue(true);
    await act(() => packForPractice('ja'));
    expect(loadAnalyser).not.toHaveBeenCalled();
  });
});

describe('one analyser per page (safety epic, S13)', () => {
  const CHINESE = '我打电话给朋友。';
  const reloads = vi.fn();
  const kept = vi.fn<() => Promise<boolean>>();

  beforeEach(() => {
    reloads.mockReset();
    reloadForAnalyser.reload = reloads;
    localStorage.setItem('hilight-analysers', JSON.stringify({ ja: 'yes', zh: 'yes' }));
    const real = vi.mocked(analyserFor).getMockImplementation()!;
    vi.mocked(analyserFor).mockImplementation((code) => (code === 'zh' ? { ...real('ja')!, language: 'zh', name: 'Chinese' } : real(code)));
    return () => vi.mocked(analyserFor).mockImplementation(real);
  });

  it('reloads, once the book is kept, instead of starting a second analyser', async () => {
    await act(() => openTestBook('ja', JAPANESE));
    await waitFor(() => expect(analyserStates.value.ja).toEqual({ kind: 'on' }));
    await act(() => openTestBook('zh', CHINESE));
    await waitFor(() => expect(reloads).toHaveBeenCalledTimes(1));
    expect(loadAnalyser).not.toHaveBeenCalledWith('zh', expect.anything());
  });

  it('starts the analyser here when the book could not be kept, so the reader keeps their book', async () => {
    await act(() => openTestBook('ja', JAPANESE));
    await waitFor(() => expect(analyserStates.value.ja).toEqual({ kind: 'on' }));
    const real = reloadForAnalyser.shownBookKept;
    kept.mockResolvedValue(false);
    vi.mocked(openEpub).mockResolvedValue(fakeBook('zh', CHINESE));
    // The shelf refuses the book: no room.
    reloadForAnalyser.shownBookKept = kept;
    setAnalyserEnabled('zh', true);
    await waitFor(() => expect(loadAnalyser).toHaveBeenCalledWith('zh', expect.any(Function)));
    expect(reloads).not.toHaveBeenCalled();
    reloadForAnalyser.shownBookKept = real;
  });

  it('starts the first analyser without a reload', async () => {
    await act(() => openTestBook('zh', CHINESE));
    await waitFor(() => expect(analyserStates.value.zh).toEqual({ kind: 'on' }));
    expect(reloads).not.toHaveBeenCalled();
  });
});
