import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { findDialog } from './find-dialog';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { changeLanguage, openBookFiles, retryDefinition, toggleFocusMode } from '../src/app/actions';
import { App } from '../src/app/App';
import { SHORTCUTS } from '../src/app/shortcuts';
import { FONT_SIZE, definition, fontSample, fontSize, justify, language, lineSpacing, modal, panel, showError, showNotice, showUndo, toasts, verticalText } from '../src/app/state';
import { getDictionarySetting } from '../src/dictionary/settings';

vi.mock('../src/app/actions', async () => {
  const { signal } = await import('@preact/signals');
  return {
    reader: {
      book: signal(null),
      sectionIndex: signal(0),
      busy: signal(false),
      counts: signal({ 0: 0, 1: 0, 2: 0 }),
      partLabel: signal(null),
      mount: vi.fn(() => () => {}),
      firstStop: vi.fn(() => null),
    },
    changeLanguage: vi.fn(async () => {}),
    openBookFile: vi.fn(async () => {}),
    openBookFiles: vi.fn(),
    closeBook: vi.fn(),
    markChapterKnown: vi.fn(async () => {}),
    toggleFocusMode: vi.fn(),
    retryDefinition: vi.fn(),
    pressedWordRect: () => null,
    pressedWordSpan: () => null,
    pressedWordScroller: () => null,
  };
});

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
  await Promise.all(
    ['SettingsModal', 'HelpModal', 'AnalyserQuestion', 'TocPanel', 'VocabPanel'].map((name) => import(`../src/app/components/${name}.tsx`)),
  );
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
    expect(screen.getByRole('button', { name: 'Open an epub' })).toBeTruthy();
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

    it('opens the files, wherever it lands, and keeps the browser from taking the file', () => {
      render(<App />);
      const files = [new File(['x'], 'a.epub'), new File(['y'], 'b.epub')];
      const event = drop(['Files'], files);
      expect(event.defaultPrevented).toBe(true);
      expect(openBookFiles).toHaveBeenCalledWith(files);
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

  it('opens the settings dialog from the header, and its stepper sets the text size within its range', async () => {
    render(<App />);
    // The header's button; the toolbar's menu has a Settings item too.
    fireEvent.click(within(screen.getByRole('banner')).getByRole('button', { name: 'Settings' }));
    // The frame shows first while the dialog's code arrives (lazy.tsx).
    await screen.findByRole('button', { name: 'Larger text' });
    const dialog = screen.getByRole('dialog', { name: 'Settings' });
    act(() => void (fontSize.value = 18));
    const larger = within(dialog).getByRole<HTMLButtonElement>('button', { name: 'Larger text' });
    fireEvent.click(larger);
    fireEvent.click(larger);
    expect(fontSize.value).toBe(20);
    expect(dialog.querySelector('.settings-stepper output')?.textContent).toBe('20');
    expect(dialog.querySelector<HTMLElement>('.font-preview')?.style.getPropertyValue('--hl-font-size')).toBe('20px');
    act(() => void (fontSize.value = FONT_SIZE.min));
    const smaller = within(dialog).getByRole<HTMLButtonElement>('button', { name: 'Smaller text' });
    expect(smaller.disabled).toBe(true);
    fireEvent.click(smaller);
    expect(fontSize.value).toBe(FONT_SIZE.min);
    act(() => void (fontSize.value = 18));
  });

  it('lists the settings in sections, the line spacing and justification as radio groups', async () => {
    render(<App />);
    act(() => void (modal.value = 'settings'));
    const dialog = await findDialog('Settings');
    const headings = [...dialog.querySelectorAll('.settings-section h3')].map((h) => h.textContent);
    // No book is open: the language section is about the default.
    expect(headings.slice(0, 4)).toEqual(['Appearance', 'Word levels', 'Word by word', 'Practice']);
    expect(headings.slice(-2)).toEqual(['Dictionary', 'Privacy']);
    fireEvent.click(within(within(dialog).getByRole('radiogroup', { name: 'Line spacing' })).getByRole('radio', { name: 'Loose' }));
    expect(lineSpacing.value).toBe('loose');
    fireEvent.click(within(within(dialog).getByRole('radiogroup', { name: 'Justify text' })).getByRole('radio', { name: 'Off' }));
    expect(justify.value).toBe('off');
    const vertical = within(dialog).getByRole<HTMLInputElement>('switch', { name: 'Vertical text' });
    fireEvent.click(vertical);
    expect(verticalText.value).toBe(vertical.checked ? 'book' : 'off');
    act(() => {
      lineSpacing.value = 'normal';
      justify.value = 'auto';
      verticalText.value = 'off';
    });
  });

  it('shows the book language in the settings dialog, and changing it calls changeLanguage', async () => {
    render(<App />);
    act(() => void (modal.value = 'settings'));
    const dialog = await findDialog('Settings');
    const select = within(dialog).getByRole<HTMLSelectElement>('combobox', { name: 'Book language' });
    expect(select.value).toBe('en');
    fireEvent.change(select, { target: { value: 'ko' } });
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

  it('saves a custom dictionary URL for the current language when the field is left, and keeps the dialog open', async () => {
    render(<App />);
    act(() => void (modal.value = 'settings'));
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
    fireEvent.change(screen.getByRole('combobox', { name: 'Dictionary for English' }), { target: { value: 'custom' } });
    // Nothing is saved until there is an address.
    expect(getDictionarySetting('en')).toBeNull();
    const field = screen.getByRole('textbox', { name: 'URL template' });
    fireEvent.blur(field);
    expect(screen.getByRole('alert').textContent).toBe('Enter a dictionary link above, or switch back to Wiktionary.');
    fireEvent.input(field, { target: { value: 'https://example.org/{lang}/{word}' } });
    fireEvent.blur(field);
    expect(getDictionarySetting('en')).toEqual({ customUrl: 'https://example.org/{lang}/{word}' });
    expect(screen.getAllByRole('status').some((s) => s.textContent === 'Saved')).toBe(true);
    expect(modal.value).toBe('settings');

    fireEvent.input(field, { target: { value: 'https://example.org/{word}' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(getDictionarySetting('en')).toEqual({ customUrl: 'https://example.org/{word}' });

    fireEvent.change(screen.getByRole('combobox', { name: 'Dictionary for English' }), { target: { value: 'wiktionary' } });
    expect(getDictionarySetting('en')).toBeNull();
    expect(screen.queryByRole('textbox', { name: 'URL template' })).toBeNull();
  });

  it('saves a typed dictionary URL when Escape closes Settings, and Reset to default goes back to Wiktionary', async () => {
    render(<App />);
    act(() => void (modal.value = 'settings'));
    fireEvent.change(screen.getByRole('combobox', { name: 'Dictionary for English' }), { target: { value: 'custom' } });
    const field = screen.getByRole('textbox', { name: 'URL template' });
    fireEvent.input(field, { target: { value: 'https://example.org/{word}' } });
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(modal.value).toBeNull();
    expect(getDictionarySetting('en')).toEqual({ customUrl: 'https://example.org/{word}' });

    act(() => void (modal.value = 'settings'));
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'URL template' }).value).toBe('https://example.org/{word}');
    fireEvent.click(screen.getByRole('button', { name: 'Reset to default' }));
    expect(getDictionarySetting('en')).toBeNull();
    expect(screen.getByRole<HTMLSelectElement>('combobox', { name: 'Dictionary for English' }).value).toBe('wiktionary');
    act(() => void (modal.value = null));
  });

  it('closes a dialog on Escape', async () => {
    render(<App />);
    act(() => void (modal.value = 'settings'));
    fireEvent.keyDown(await screen.findByRole('dialog'), { key: 'Escape' });
    expect(modal.value).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('lists every shortcut in the help dialog', async () => {
    render(<App />);
    fireEvent.keyDown(document.body, { key: '?' });
    // The frame shows first while the dialog's code arrives (lazy.tsx).
    const dialog = await waitFor(() => {
      const found = screen.getByRole('dialog', { name: 'Help' });
      expect(found.classList.contains('modal-frame')).toBe(false);
      return found;
    });
    for (const shortcut of SHORTCUTS) expect(dialog.textContent).toContain(shortcut.help);
  });

  it('leaves only the way out in the focus bar', () => {
    const { container } = render(<App />);
    const bar = container.querySelector<HTMLElement>('#focus-bar')!;
    const exit = within(bar).getByRole('button', { name: 'Exit focus mode' });
    expect(exit.title).toBe('Show the full toolbar and bottom bar again (F)');
    expect(within(bar).getAllByRole('button')).toHaveLength(1);
    fireEvent.click(exit);
    expect(toggleFocusMode).toHaveBeenCalledOnce();
    panel.value = null;
  });

  it('explains the toolbar, the word-by-word mode and the fix-this-word link in the help dialog, shortcuts last before the credits', async () => {
    render(<App />);
    fireEvent.keyDown(document.body, { key: '?' });
    const dialog = await findDialog('Help');
    const headings = [...dialog.querySelectorAll('h3')].map((h) => h.textContent);
    expect(headings.slice(0, 5)).toEqual(['With a finger', 'With a mouse', 'In a definition', 'Toolbar', 'Word by word']);
    expect(headings.indexOf('Keyboard shortcuts')).toBe(headings.indexOf('Credits') - 1);
    // The shortcut sections are headings under "Keyboard shortcuts", one level down.
    expect([...dialog.querySelectorAll('.help-keyboard h4')].map((h) => h.textContent)).toEqual(['Reading', 'Word by word', 'General']);
    // The toolbar's terms are its buttons' visible names.
    const terms = [...dialog.querySelectorAll('.help-touch dt')].map((t) => t.textContent);
    for (const label of ['Contents', 'Text', 'Word by word', 'Vocab', 'More', 'Fix this word']) expect(terms).toContain(label);
    // The keys are chips; the shortcuts section is hidden by a media query on touch screens (style.css).
    expect(dialog.querySelectorAll('.help-keyboard dt kbd').length).toBe(SHORTCUTS.length);
  });

  it('says what the app sends, from the start screen, with a feedback link to GitHub issues', async () => {
    render(<App />);
    const feedback = screen.getByRole('link', { name: 'Send feedback' });
    expect(feedback.getAttribute('href')).toMatch(/^https:\/\/github\.com\/enanae\/hilight\/issues\/new\?/);
    fireEvent.click(screen.getByRole('button', { name: 'What HiLight sends' }));
    const dialog = await findDialog('What HiLight sends');
    const terms = [...dialog.querySelectorAll('dt')].map((t) => t.textContent);
    expect(terms).toEqual(['Words you look up', 'Your own dictionary', 'Phrases you translate', 'The app itself']);
  });

  it('previews the font in the book language', async () => {
    render(<App />);
    language.value = 'ar';
    act(() => void (modal.value = 'settings'));
    const dialog = await findDialog('Settings');
    // Set in the book's own stylesheet, inside the preview's shadow root.
    const preview = dialog.querySelector<HTMLElement>('.font-preview')!.shadowRoot!.querySelector<HTMLElement>('.book-content')!;
    expect(preview.lang).toBe('ar');
    expect(preview.dir).toBe('rtl');
    expect(preview.textContent).toBe(fontSample('ar').text);
    act(() => void (language.value = 'de'));
    expect(preview.lang).toBe('de');
    expect(preview.dir).toBe('ltr');
    act(() => void (language.value = 'xx'));
    expect(preview.textContent).toBe('The quick brown fox jumps over the lazy dog.');
    expect(preview.lang).toBe('en');
  });

  it('shows an undo toast whose button runs the undo and dismisses it', async () => {
    render(<App />);
    const undo = vi.fn(async () => {});
    act(() => showUndo('Marked 3 words as known', undo));
    fireEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    expect(undo).toHaveBeenCalledOnce();
    expect(screen.queryByText('Marked 3 words as known', { selector: '.toast-area *' })).toBeNull();
  });

  it('keeps an undo toast for 20 s, until it is dismissed, used or replaced by another', async () => {
    vi.useFakeTimers();
    try {
      render(<App />);
      act(() => showUndo('Marked 3 words as known', async () => {}));
      act(() => void vi.advanceTimersByTime(15 * 1000));
      expect(screen.getByText('Marked 3 words as known', { selector: '.toast-area *' })).toBeTruthy();
      // A newer toast of the same kind replaces it; the older one's timer cannot touch the new one.
      act(() => showUndo('Marked 5 words', async () => {}));
      expect(screen.queryByText('Marked 3 words as known', { selector: '.toast-area *' })).toBeNull();
      act(() => void vi.advanceTimersByTime(15 * 1000));
      expect(screen.getByText('Marked 5 words', { selector: '.toast-area *' })).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
      expect(screen.queryByText('Marked 5 words', { selector: '.toast-area *' })).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('still hides notice and error toasts after their time, and an old timer does not remove a newer toast', async () => {
    vi.useFakeTimers();
    try {
      render(<App />);
      act(() => showNotice('First'));
      act(() => void vi.advanceTimersByTime(5000));
      act(() => showNotice('Second'));
      act(() => void vi.advanceTimersByTime(4000));
      expect(screen.getByText('Second', { selector: '.toast-area *' })).toBeTruthy();
      act(() => void vi.advanceTimersByTime(4000));
      expect(screen.queryByText('Second', { selector: '.toast-area *' })).toBeNull();
      act(() => showError('Broken'));
      act(() => void vi.advanceTimersByTime(5000));
      expect(screen.queryByText('Broken', { selector: '.toast-area *' })).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('reports a failed undo', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<App />);
    act(() => showUndo('Marked 3 words as known', () => Promise.reject(new Error('db closed'))));
    fireEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    expect(await screen.findByText('Could not undo that action. Please try again.')).toBeTruthy();
  });

  it('shows a definition with its dictionary form, and closes it on Escape', async () => {
    render(<App />);
    act(() => {
      definition.value = { word: 'casas', anchor: new DOMRect(10, 10, 40, 16), result: null };
    });
    expect(await screen.findByText('Looking up…')).toBeTruthy();
    act(() => {
      definition.value = { ...definition.value!, result: { ok: true, entry } };
    });
    const popup = await screen.findByRole('dialog', { name: 'Definition of casas' });
    expect(popup.textContent).toContain('/ˈka.sas/');
    expect(popup.querySelector('em')?.textContent).toBe('Noun');
    expect(popup.querySelector('.hl-popup-related')?.textContent).toContain('house');
    // Named by the word as shown, in the book's language, which comes before the close button (audit findings 6 and 16).
    const name = document.getElementById('hl-popup-name')!;
    expect(name.closest('[lang]')?.getAttribute('lang')).toBe(language.value);
    const close = screen.getByRole('button', { name: 'Close definition' });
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
    expect((await screen.findByRole('dialog')).textContent).toContain('No definition found for "xyz"');
    act(() => {
      definition.value = { word: 'xyz', anchor, result: { ok: false, reason: 'offline' } };
    });
    expect(await screen.findByText('Could not connect to the dictionary. Check your internet connection and try again.')).toBeTruthy();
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
    const text = (await screen.findByRole('dialog')).textContent;
    expect(text).toContain('No dictionary entry for "이웃사람" as a whole. Here are its parts:');
    expect(text).toContain('이웃');
    expect(text).toContain('neighbour');
    expect(text).toContain('person');
  });

  it('says when the dictionary is slow, and Try again looks the word up again', async () => {
    render(<App />);
    act(() => {
      definition.value = { word: 'casas', anchor: new DOMRect(10, 10, 40, 16), result: { ok: false, reason: 'timeout' } };
    });
    expect(await screen.findByText('The dictionary is taking too long to respond. Try again in a moment.')).toBeTruthy();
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
    fireEvent.click(await screen.findByRole('button', { name: 'Close definition' }));
    expect(definition.value).toBeNull();

    act(() => {
      definition.value = { word: 'casas', anchor, result: { ok: true, entry } };
    });
    await screen.findByRole('dialog');
    fireEvent.pointerDown(document.body);
    expect(definition.value).toBeNull();
  });
});
