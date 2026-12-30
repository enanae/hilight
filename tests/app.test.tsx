import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { findDialog } from './find-dialog';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { changeLanguage } from '../src/app/book-language';
import { openBookFiles } from '../src/app/open-book';
import { retryDefinition } from '../src/app/open-word';
import { App } from '../src/app/App';
import { RELEASE_NOTES_URL } from '../src/app/feedback';
import { loadReadingPart } from '../src/app/reading-part-loader';
import { SHORTCUTS } from '../src/app/shortcuts';
import { FONT_SIZE, definition, fontSample, fontSize, justify, language, lineSpacing, modal, showError, showNotice, showUndo, toasts } from '../src/app/state';
import { getDictionarySetting } from '../src/dictionary/settings';

// Taps and changes to the words are not answered here: the reader is a stand-in.
vi.mock('../src/app/actions', () => ({}));
vi.mock('../src/app/book-reader', async () => {
  const { signal } = await import('@preact/signals');
  return {
    reader: {
      book: signal(null),
      sectionIndex: signal(0),
      busy: signal(false),
      progress: signal(null),
      sectionLengths: signal([]),
      counts: signal({ 0: 0, 1: 0, 2: 0 }),
      partLabel: signal(null),
      partFragment: signal<string | null | undefined>(undefined),
      mount: vi.fn(() => () => {}),
      firstStop: vi.fn(() => null),
      stepsStartAt: vi.fn(),
    },
  };
});
vi.mock('../src/app/book-language', () => ({ changeLanguage: vi.fn(async () => {}) }));
vi.mock('../src/app/open-book', () => ({ openBookFile: vi.fn(async () => {}), openBookFiles: vi.fn(), closeBook: vi.fn() }));
vi.mock('../src/app/mark-chapter', () => ({ markChapterKnown: vi.fn(async () => {}) }));
vi.mock('../src/app/open-word', () => ({ retryDefinition: vi.fn() }));
vi.mock('../src/app/pressed-word', () => ({
  pressedWordRect: () => null,
  sentenceRect: () => null,
  pressedWordSpan: () => null,
  pressedWordScroller: () => null,
}));
vi.mock('../src/app/word-in-vocabulary', () => ({ openCardInVocabulary: vi.fn() }));

const entry = {
  word: 'casas',
  phonetic: '/ˈka.sas/',
  definitions: [{ partOfSpeech: 'Noun', text: 'plural of casa' }],
  lemma: 'casa',
  lemmaDefinitions: [{ partOfSpeech: 'Noun', text: 'house' }],
};

// The dialogs and panels load on demand. Importing them once here keeps the
// first findBy... of a test from waiting for Vite to transform them cold.
beforeAll(async () => {
  await Promise.all([
    // The reading app comes after the start page (main.tsx): here it is there before the first render.
    loadReadingPart(),
    import('../src/app/components/settings/SettingsBook'),
    ...['HelpModal', 'AnalyserQuestion', 'TocPanel', 'VocabPanel'].map((name) => import(`../src/app/components/${name}.tsx`)),
  ]);
}, 30_000);

beforeEach(() => {
  modal.value = null;
  definition.value = null;
  toasts.value = [];
  language.value = 'en';
  localStorage.clear();
});

afterEach(cleanup);

describe('App', () => {
  it('shows the upload area while no book is open', () => {
    const { container } = render(<App />);
    expect(screen.getByRole('button', { name: 'Open a book' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Read books in the language you are learning' })).toBeTruthy();
    // The language is chosen when a book opens: no selector before one is open.
    expect(container.querySelector('.app-header select')).toBeNull();
    expect(container.querySelector('.upload-area')?.classList.contains('hidden')).toBe(false);
    expect(container.querySelector('.reader-area')?.classList.contains('open')).toBe(false);
    expect(screen.getByRole('link', { name: 'Project Gutenberg' })).toBeTruthy();
  });

  describe('a file dropped on the window', () => {
    const drop = (types: string[], files: File[] = []) => {
      const event = new Event('drop', { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'dataTransfer', { value: { types, files } });
      document.body.dispatchEvent(event);
      return event;
    };

    it('opens the files, wherever it lands, and keeps the browser from taking the file', async () => {
      render(<App />);
      const files = [new File(['x'], 'a.epub'), new File(['y'], 'b.epub')];
      const event = drop(['Files'], files);
      expect(event.defaultPrevented).toBe(true);
      // Through later-actions.ts, which waits for the reading app's code.
      await vi.waitFor(() => expect(openBookFiles).toHaveBeenCalledWith(files));
    });

    it('does not take words dragged from its own page, or a selection from elsewhere, for a book', async () => {
      render(<App />);
      vi.mocked(openBookFiles).mockClear();
      const selection = [new File(['x'], '_com.apple.Pasteboard.0x42hq.webarchive')];
      expect(drop(['Files'], selection).defaultPrevented).toBe(true);
      document.body.dispatchEvent(new Event('dragstart', { bubbles: true }));
      expect(drop(['Files'], [new File(['x'], 'a.epub')]).defaultPrevented).toBe(true);
      expect(openBookFiles).not.toHaveBeenCalled();
      // The next one comes from outside again.
      drop(['Files'], [new File(['x'], 'b.epub')]);
      await vi.waitFor(() => expect(openBookFiles).toHaveBeenCalledTimes(1));
    });

    it('opens a book also after a drag that the word panel has stopped', async () => {
      render(<App />);
      vi.mocked(openBookFiles).mockClear();
      const panel = document.body.appendChild(document.createElement('div'));
      panel.addEventListener('dragstart', (event) => event.preventDefault());
      panel.dispatchEvent(new Event('dragstart', { bubbles: true, cancelable: true }));
      panel.remove();
      drop(['Files'], [new File(['x'], 'a.epub')]);
      await vi.waitFor(() => expect(openBookFiles).toHaveBeenCalledTimes(1));
    });

    it('leaves dragged text and links alone', () => {
      vi.mocked(openBookFiles).mockClear();
      render(<App />);
      for (const types of [['text/plain'], ['text/uri-list', 'text/plain']]) {
        const event = drop(types);
        expect(event.defaultPrevented).toBe(false);
      }
      expect(openBookFiles).not.toHaveBeenCalled();
    });
  });

  it('opens Settings from the header on Reading, and the text size steps from dot to dot within its range on Page and text', async () => {
    render(<App />);
    // The header's button; the toolbar's menu has a Settings item too.
    fireEvent.click(within(screen.getByRole('banner')).getByRole('button', { name: 'Settings' }));
    const dialog = await findDialog('Settings');
    fireEvent.click(within(dialog).getByRole('button', { name: /^Page and text/ }));
    const book = screen.getByRole('dialog', { name: /^Page and text/ });
    act(() => void (fontSize.value = 17));
    const larger = within(book).getByRole<HTMLButtonElement>('button', { name: 'Larger text' });
    // A size kept from before the dots steps to the next dot: 17, then 18, then 20.
    fireEvent.click(larger);
    expect(fontSize.value).toBe(18);
    expect(book.querySelectorAll('.size-stop-on')).toHaveLength(1);
    fireEvent.click(larger);
    expect(fontSize.value).toBe(20);
    expect(book.querySelector('.try-value')?.textContent).toBe('20 px');
    // The book card shows the book at that size.
    expect(book.querySelector<HTMLElement>('.book-card-text > div')?.style.getPropertyValue('--hl-font-size')).toBe('20px');
    act(() => void (fontSize.value = FONT_SIZE.min));
    const smaller = within(book).getByRole<HTMLButtonElement>('button', { name: 'Smaller text' });
    expect(smaller.disabled).toBe(true);
    fireEvent.click(smaller);
    expect(fontSize.value).toBe(FONT_SIZE.min);
    act(() => void (fontSize.value = 18));
  });

  it('has four tabs, and sets line spacing, the right edge and the layout of vertical books on Page and text', async () => {
    render(<App />);
    act(() => void (modal.value = 'settings'));
    const dialog = await findDialog('Settings');
    const tabs = [...dialog.querySelectorAll('.place-tab')].map((tab) => tab.textContent);
    expect(tabs).toEqual(['Reading', 'Practice', 'Language', 'Data']);
    fireEvent.click(within(dialog).getByRole('button', { name: /^Page and text/ }));
    fireEvent.click(within(within(dialog).getByRole('radiogroup', { name: 'Line spacing' })).getByRole('radio', { name: 'Loose' }));
    expect(lineSpacing.value).toBe('loose');
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Justify text' }));
    expect(justify.value).not.toBe('auto');
    act(() => {
      lineSpacing.value = 'normal';
      justify.value = 'auto';
    });
  });

  it('shows the default book language on Language, its one home, and choosing another calls changeLanguage', async () => {
    render(<App />);
    act(() => void (modal.value = 'settings'));
    const dialog = await findDialog('Settings');
    fireEvent.click(within(dialog).getByRole('tab', { name: 'Language' }));
    const pill = within(dialog).getByRole('button', { name: 'Default book language: English' });
    fireEvent.click(pill);
    fireEvent.click(within(dialog).getByRole('menuitemradio', { name: 'Korean' }));
    expect(changeLanguage).toHaveBeenCalledWith('ko');
  });

  it('shows a notice toast', async () => {
    render(<App />);
    const region = document.getElementById('live-region')!;
    expect(region.getAttribute('aria-live')).toBe('polite');
    act(() => showNotice('Reading it as Korean'));
    expect(screen.getByText('Reading it as Korean', { selector: '.notice-toast *' })).toBeTruthy();
    // Said by the page's live region, which was there before the notice.
    await waitFor(() => expect(region.textContent).toBe('Reading it as Korean'));
    expect(document.getElementById('live-region')).toBe(region);
  });

  /** Settings open at Language, with "your own dictionary service (one that returns JSON)" chosen. */
  async function chooseOwnDictionary(): Promise<HTMLElement> {
    act(() => void (modal.value = 'settings'));
    const dialog = await findDialog('Settings');
    fireEvent.click(within(dialog).getByRole('tab', { name: 'Language' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Dictionary: Wiktionary' }));
    fireEvent.click(within(dialog).getByRole('menuitemradio', { name: 'your own dictionary service (one that returns JSON)' }));
    return dialog;
  }

  it('saves a custom dictionary link for the current language when the field is left, and keeps the dialog open', async () => {
    render(<App />);
    const dialog = await chooseOwnDictionary();
    // Nothing is saved until there is an address.
    expect(getDictionarySetting('en')).toBeNull();
    const field = within(dialog).getByRole('textbox', { name: 'Dictionary link' });
    fireEvent.blur(field);
    expect(within(dialog).getByRole('alert').textContent).toBe('Enter a dictionary link above, or choose Wiktionary.');
    fireEvent.input(field, { target: { value: 'https://example.org/{lang}/{word}' } });
    fireEvent.blur(field);
    expect(getDictionarySetting('en')).toEqual({ customUrl: 'https://example.org/{lang}/{word}' });
    expect(within(dialog).getAllByRole('status').some((s) => s.textContent === 'Saved')).toBe(true);
    expect(modal.value).toBe('settings');

    fireEvent.input(field, { target: { value: 'https://example.org/{word}' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(getDictionarySetting('en')).toEqual({ customUrl: 'https://example.org/{word}' });

    fireEvent.click(within(dialog).getByRole('button', { name: 'Dictionary: your own dictionary service (one that returns JSON)' }));
    fireEvent.click(within(dialog).getByRole('menuitemradio', { name: 'Wiktionary' }));
    expect(getDictionarySetting('en')).toBeNull();
    expect(within(dialog).queryByRole('textbox', { name: 'Dictionary link' })).toBeNull();
  });

  it('saves a typed dictionary link when Escape closes Settings, and shows it under Data too', async () => {
    render(<App />);
    const dialog = await chooseOwnDictionary();
    const field = within(dialog).getByRole('textbox', { name: 'Dictionary link' });
    fireEvent.input(field, { target: { value: 'https://example.org/{word}' } });
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(getDictionarySetting('en')).toEqual({ customUrl: 'https://example.org/{word}' });
    // Language is a tab, not a step in: Escape closes Settings (round E, CF8).
    expect(modal.value).toBeNull();

    act(() => void (modal.value = 'settings'));
    const again = await findDialog('Settings');
    fireEvent.click(within(again).getByRole('tab', { name: 'Data' }));
    fireEvent.click(within(again).getByRole('button', { name: /HiLight looks up words from your book in your dictionary/ }));
    expect(within(again).getByRole('button', { name: 'Dictionary: your own dictionary service (one that returns JSON): Change dictionary' })).toBeTruthy();
    act(() => void (modal.value = null));
  });

  // Promise F-039: with the reader's own dictionary chosen but no link saved yet, words still go to Wiktionary.
  it('says words go to Wiktionary until a link of your own is saved (F-039)', async () => {
    render(<App />);
    act(() => void (modal.value = 'settings'));
    const dialog = await findDialog('Settings');
    fireEvent.click(within(dialog).getByRole('tab', { name: 'Language' }));
    // An earlier test may have left the choice made, in memory: the pill is opened by either name.
    fireEvent.click(within(dialog).getByRole('button', { name: /^Dictionary: / }));
    fireEvent.click(within(dialog).getByRole('menuitemradio', { name: 'your own dictionary service (one that returns JSON)' }));
    expect(getDictionarySetting('en')).toBeNull();
    fireEvent.click(within(dialog).getByRole('tab', { name: 'Data' }));
    expect(within(dialog).getByRole('button', { name: /HiLight looks up words from your book in Wiktionary/ })).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('tab', { name: 'Language' }));
    fireEvent.click(within(dialog).getByRole('button', { name: /^Dictionary: your own dictionary service/ }));
    fireEvent.click(within(dialog).getByRole('menuitemradio', { name: 'Wiktionary' }));
    act(() => void (modal.value = null));
  });

  it('closes a dialog on Escape', async () => {
    render(<App />);
    act(() => void (modal.value = 'settings'));
    fireEvent.keyDown(await screen.findByRole('dialog'), { key: 'Escape' });
    expect(modal.value).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('lists every shortcut in the help dialog, on its Keys tab', async () => {
    render(<App />);
    fireEvent.keyDown(document.body, { key: '?' });
    // The frame shows first while the dialog's code arrives (lazy.tsx).
    const dialog = await waitFor(() => {
      const found = screen.getByRole('dialog', { name: 'Help' });
      expect(found.classList.contains('modal-frame')).toBe(false);
      return found;
    });
    fireEvent.click(within(dialog).getByRole('tab', { name: 'Keyboard' }));
    for (const shortcut of SHORTCUTS) expect(dialog.textContent).toContain(shortcut.help);
    expect([...dialog.querySelectorAll('.card-section-title')].map((h) => h.textContent)).toEqual(['Reading', 'In a definition', 'General']);
    expect(dialog.querySelectorAll('.help-keys dt kbd').length).toBe(SHORTCUTS.length);
  });

  it('draws Help as Settings does: tabs Reading, Your words and Keys, rows that go one step in, and Close at the bottom (SP2, SP3)', async () => {
    render(<App />);
    fireEvent.keyDown(document.body, { key: '?' });
    const dialog = await findDialog('Help');
    expect([...dialog.querySelectorAll('.place-tab')].map((t) => t.textContent)).toEqual(['Reading', 'Your words', 'Keyboard']);
    // Reading: a key of four marked sample words, the tips and their switch.
    expect([...dialog.querySelectorAll('.help-key-name')].map((n) => n.textContent)).toEqual(['Unknown', 'Learning', 'Known', 'Ignored']);
    expect(dialog.querySelectorAll('.help-tip').length).toBe(4);
    within(dialog).getByRole('button', { name: 'Turn tips off' });
    // The reading screen is one step in: its map with four pins, and back to Help.
    fireEvent.click(within(dialog).getByRole('button', { name: 'The reading screen' }));
    const pins = [...dialog.querySelectorAll<HTMLElement>('button')].filter((b) => b.classList.contains('help-pin'));
    expect(pins.map((p) => p.getAttribute('aria-label'))).toEqual(['1. Home and your books', '2. A marked word', '3. The bottom bar', '4. The menu']);
    expect(dialog.querySelector('.help-map-note')!.textContent).toMatch(/^2\. A marked word\./);
    fireEvent.click(pins[2]!);
    expect(dialog.querySelector('.help-map-note')!.textContent).toMatch(/^3\. The bottom bar\..*open Contents/);
    fireEvent.click(dialog.querySelector<HTMLElement>('.frame-back')!);
    // Your words: where they are kept, what is sent, practice, writing to the maker and the sources.
    fireEvent.click(within(dialog).getByRole('tab', { name: 'Your words' }));
    expect(dialog.textContent).toContain('once a day');
    for (const name of ['Privacy', 'Practice and your levels', 'Sources and licences']) within(dialog).getByRole('button', { name: new RegExp(name) });
    for (const name of ['Send feedback', 'Report a problem']) within(dialog).getByRole('link', { name });
    // Close is in the frame's last row (round E); no × in the title bar.
    const close = within(dialog).getByRole('button', { name: 'Close' });
    expect(close.closest('.frame-last')).not.toBeNull();
    expect(dialog.querySelector('.modal-header button')).toBeNull();
    expect(dialog.textContent).not.toMatch(/Focus mode|toolbar|Word by word/i);
  });

  it('names the version in Help and links to its release notes (launch checklist 5.5)', async () => {
    render(<App />);
    fireEvent.keyDown(document.body, { key: '?' });
    const dialog = await findDialog('Help');
    fireEvent.click(within(dialog).getByRole('tab', { name: 'Your words' }));
    expect(dialog.textContent).toContain(`Version ${__APP_VERSION__}`);
    expect(within(dialog).getByRole('link', { name: 'Release notes' }).getAttribute('href')).toBe(RELEASE_NOTES_URL);
  });

  it('opens the Data page from Help\'s Privacy button', async () => {
    render(<App />);
    fireEvent.keyDown(document.body, { key: '?' });
    const dialog = await findDialog('Help');
    fireEvent.click(within(dialog).getByRole('tab', { name: 'Your words' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Privacy' }));
    expect(modal.value).toBe('settings');
  });

  it('says what the app sends, from the start screen, on the Data page, with a hello to GitHub discussions and a problem to GitHub issues', async () => {
    render(<App />);
    const hello = screen.getByRole('link', { name: 'Send feedback' });
    expect(hello.getAttribute('href')).toBe('https://github.com/enanae/hilight/discussions/new?category=say-hello');
    const problem = screen.getByRole('link', { name: 'Report a problem' });
    expect(problem.getAttribute('href')).toMatch(/^https:\/\/github\.com\/enanae\/hilight\/issues\/new\?/);
    // One description of what goes out: Settings at the Data page (story DD8).
    fireEvent.click(screen.getByRole('button', { name: 'Privacy' }));
    const dialog = await findDialog('Privacy');
    expect(dialog.textContent).toContain('Services HiLight connects to');
    expect(dialog.textContent).toContain("Wikimedia's privacy policy");
    expect(dialog.textContent).toContain('GoatCounter');
    // What goes out only when the reader asks (launch checklist 5.1): Listen's online voice and the share sheet too.
    expect(dialog.textContent).toContain('Online voices');
    expect(dialog.textContent).toContain('An app you choose');
  });

  it('shows the sample sentence in the book language on the book card without a book', async () => {
    render(<App />);
    language.value = 'ar';
    act(() => void (modal.value = 'settings'));
    const dialog = await findDialog('Settings');
    fireEvent.click(within(dialog).getByRole('button', { name: /^Page and text/ }));
    // Set in the book's own stylesheet, inside the card's shadow root.
    const card = () => dialog.querySelector<HTMLElement>('.book-card-text > div')!.shadowRoot!.querySelector<HTMLElement>('.book-content')!;
    expect(card().lang).toBe('ar');
    expect(card().querySelector('p')!.dir).toBe('rtl');
    expect(card().textContent).toBe(fontSample('ar').text);
    act(() => void (language.value = 'de'));
    expect(card().lang).toBe('de');
    expect(card().textContent).toBe(fontSample('de').text);
    // Split as the book splits its words: never the whole of a Japanese sentence one word (walk of 21 Dec 2026).
    act(() => void (language.value = 'ja'));
    const words = [...card().querySelectorAll<HTMLElement>('.hl-word')].map((span) => span.textContent);
    expect(card().textContent).toBe(fontSample('ja').text);
    expect(words.length).toBeGreaterThan(3);
    expect(words.every((word) => word !== null && [...word].length < 6)).toBe(true);
  });

  it('shows an undo toast whose button runs the undo and dismisses it', async () => {
    render(<App />);
    const undo = vi.fn(async () => {});
    act(() => showUndo('Marked 3 words as known', undo));
    fireEvent.click(await screen.findByRole('button', { name: 'Undo 3 words' }));
    expect(undo).toHaveBeenCalledOnce();
    expect(screen.queryByText('Marked 3 words as known', { selector: '.toast-area *' })).toBeNull();
  });

  it('keeps an undo or a notice on no timer, until the next step outside it, and replaces it with a newer one (MA9)', async () => {
    vi.useFakeTimers();
    try {
      render(<App />);
      act(() => showUndo('Marked 3 words as known', async () => {}));
      act(() => void vi.advanceTimersByTime(10 * 60 * 1000));
      expect(screen.getByText('Marked 3 words as known', { selector: '.toast-area *' })).toBeTruthy();
      // A newer toast of the same kind replaces it.
      act(() => showUndo('Marked 5 words', async () => {}));
      expect(screen.queryByText('Marked 3 words as known', { selector: '.toast-area *' })).toBeNull();
      // Reading is not a step; a press outside the toast is.
      act(() => void vi.advanceTimersByTime(60 * 1000));
      expect(screen.getByText('Marked 5 words', { selector: '.toast-area *' })).toBeTruthy();
      act(() => void fireEvent.click(document.body));
      expect(screen.queryByText('Marked 5 words', { selector: '.toast-area *' })).toBeNull();
      act(() => showNotice('Second'));
      act(() => void fireEvent.keyDown(document.body, { key: 'Tab' }));
      expect(screen.getByText('Second', { selector: '.toast-area *' })).toBeTruthy();
      act(() => void fireEvent.keyDown(document.body, { key: 'ArrowDown' }));
      expect(screen.queryByText('Second', { selector: '.toast-area *' })).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps an error through every step, until closed (MA7)', async () => {
    render(<App />);
    act(() => showError('Broken'));
    act(() => void fireEvent.click(document.body));
    expect(screen.getByText('Broken', { selector: '.toast-area *' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByText('Broken', { selector: '.toast-area *' })).toBeNull();
  });

  it('reports a failed undo', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<App />);
    act(() => showUndo('Marked 3 words as known', () => Promise.reject(new Error('db closed'))));
    fireEvent.click(await screen.findByRole('button', { name: 'Undo 3 words' }));
    expect(await screen.findByText('Could not undo that action. Please try again.')).toBeTruthy();
  });

  it('shows a definition with its dictionary form, and closes it on Escape', async () => {
    render(<App />);
    act(() => {
      definition.value = { word: 'casas', anchor: new DOMRect(10, 10, 40, 16), result: null };
    });
    // The panel's code is loaded when it is first opened, which takes over a second on a busy computer.
    expect(await screen.findByText('Looking up…', {}, { timeout: 5000 })).toBeTruthy();
    act(() => {
      definition.value = { ...definition.value!, result: { ok: true, entry } };
    });
    const popup = await screen.findByRole('dialog', { name: 'Definition of casas' });
    // The low panel (the only one since 10 Dec): the word, its dictionary form and the definition on one line, and the
    // way to the word's page in Vocabulary. No tabs.
    expect(popup.querySelector('.word-panel-low-base')?.textContent).toBe('casa');
    expect(popup.querySelector('.word-panel-low-gloss')?.textContent).toBe('plural of casa');
    expect(within(popup).getByRole('button', { name: 'Open in Vocabulary' })).toBeTruthy();
    expect(within(popup).queryByRole('tab')).toBeNull();
    // Named by the word as shown, in the book's language, which comes before Close (audit findings 6 and 16).
    const name = document.getElementById('hl-popup-name')!;
    expect(name.closest('[lang]')?.getAttribute('lang')).toBe(language.value);
    const close = screen.getByRole('button', { name: 'Close' });
    expect(name.compareDocumentPosition(close) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(definition.value).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('says when a word has no definition or the dictionary cannot be reached', async () => {
    render(<App />);
    const anchor = new DOMRect(10, 10, 40, 16);
    act(() => {
      definition.value = { word: 'xyz', anchor, result: { ok: false, reason: 'not-found' } };
    });
    expect((await screen.findByRole('dialog')).textContent).toContain('No definition was found.');
    // Nothing to ask again for a word the dictionary does not have.
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    act(() => {
      definition.value = { word: 'xyz', anchor, result: { ok: false, reason: 'offline' } };
    });
    expect(await screen.findByText('Could not reach the dictionary')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });

  it("shows the entries of a compound's parts when the compound has none", async () => {
    render(<App />);
    const part = (word: string, text: string) => ({ word, phonetic: '', definitions: [{ partOfSpeech: 'Noun', text }] });
    act(() => {
      definition.value = {
        word: '이웃사람',
        parts: ['이웃', '사람'],
        partEntries: [part('이웃', 'neighbour'), part('사람', 'person')],
        anchor: new DOMRect(10, 10, 40, 16),
        result: { ok: false, reason: 'not-found' },
      };
    });
    const popup = await screen.findByRole('dialog');
    const line = popup.querySelector('.word-panel-low-gloss')?.textContent ?? '';
    expect(line).toContain('neighbour');
    expect(line).toContain('person');
  });

  it('says when the dictionary is slow, and Try again looks the word up again', async () => {
    render(<App />);
    act(() => {
      definition.value = { word: 'casas', anchor: new DOMRect(10, 10, 40, 16), result: { ok: false, reason: 'timeout' } };
    });
    expect(await screen.findByText('The dictionary took too long')).toBeTruthy();
    vi.mocked(retryDefinition).mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retryDefinition).toHaveBeenCalledOnce();
    expect(definition.value).not.toBeNull();
  });

  it('closes the definition on its close button and on a press outside it', async () => {
    render(<App />);
    const anchor = new DOMRect(10, 10, 40, 16);
    act(() => {
      definition.value = { word: 'casas', anchor, result: { ok: true, entry } };
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Close' }));
    expect(definition.value).toBeNull();

    act(() => {
      definition.value = { word: 'casas', anchor, result: { ok: true, entry } };
    });
    await screen.findByRole('dialog');
    fireEvent.pointerDown(document.body);
    expect(definition.value).toBeNull();
  });
});
