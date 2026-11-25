import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { changeLanguage, retryDefinition, toggleFocusMode } from '../src/app/actions';
import { App } from '../src/app/App';
import { SHORTCUTS } from '../src/app/shortcuts';
import { definition, fontSample, fontSize, language, modal, panel, showError, showNotice, showUndo, toasts } from '../src/app/state';
import { getDictionarySetting } from '../src/dictionary/settings';

vi.mock('../src/app/actions', async () => {
  const { signal } = await import('@preact/signals');
  return {
    reader: {
      book: signal(null),
      sectionIndex: signal(0),
      busy: signal(false),
      counts: signal({ unknown: 0, learning: 0, known: 0 }),
      partLabel: signal(null),
      review: { active: signal(false), includeKnown: signal(false), focused: () => null },
      mount: vi.fn(() => () => {}),
      startReview: vi.fn(),
    },
    changeLanguage: vi.fn(async () => {}),
    openBookFile: vi.fn(async () => {}),
    closeBook: vi.fn(),
    markChapterKnown: vi.fn(async () => {}),
    toggleFocusMode: vi.fn(),
    retryDefinition: vi.fn(),
    pressedWordRect: () => null,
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
    expect(screen.getByRole('button', { name: 'Open an epub file' })).toBeTruthy();
    expect(container.querySelector('.upload-area')?.classList.contains('hidden')).toBe(false);
    expect(container.querySelector('.reader-area')?.classList.contains('open')).toBe(false);
    expect(screen.getByRole('link', { name: 'Project Gutenberg' })).toBeTruthy();
  });

  it('opens the settings dialog from the header, and its slider sets the font size', async () => {
    render(<App />);
    // The header's button; the toolbar's menu has a Settings item too.
    fireEvent.click(within(screen.getByRole('banner')).getByRole('button', { name: 'Settings' }));
    const dialog = await screen.findByRole('dialog', { name: 'Settings' });
    const slider = dialog.querySelector<HTMLInputElement>('input[type="range"]')!;
    fireEvent.input(slider, { target: { value: '20' } });
    expect(fontSize.value).toBe(20);
    expect(dialog.querySelector<HTMLElement>('.font-preview')?.style.getPropertyValue('--hl-font-size')).toBe('20px');
  });

  it('shows the book language first in the settings dialog, and changing it calls changeLanguage', async () => {
    render(<App />);
    act(() => void (modal.value = 'settings'));
    const dialog = await screen.findByRole('dialog', { name: 'Settings' });
    expect(dialog.querySelector('.settings-section h3')?.textContent).toBe('Language');
    const select = within(dialog).getByRole<HTMLSelectElement>('combobox', { name: 'Book language' });
    expect(select.value).toBe('en');
    fireEvent.change(select, { target: { value: 'ko' } });
    expect(changeLanguage).toHaveBeenCalledWith('ko');
  });

  it('shows a notice toast', async () => {
    render(<App />);
    act(() => showNotice('Reading it as Korean'));
    expect((await screen.findByRole('status')).textContent).toBe('Reading it as Korean');
  });

  it('saves a custom dictionary URL for the current language', async () => {
    render(<App />);
    act(() => void (modal.value = 'settings'));
    fireEvent.change(screen.getByRole('combobox', { name: 'Provider:' }), { target: { value: 'custom' } });
    fireEvent.input(screen.getByRole('textbox'), { target: { value: 'https://example.org/{lang}/{word}' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(getDictionarySetting('en')).toEqual({ customUrl: 'https://example.org/{lang}/{word}' });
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
    const dialog = await screen.findByRole('dialog', { name: 'Help' });
    for (const shortcut of SHORTCUTS) expect(dialog.textContent).toContain(shortcut.help);
  });

  it('names the focus bar buttons for what they do, and opens the contents from it', () => {
    const { container } = render(<App />);
    const bar = container.querySelector<HTMLElement>('#focus-bar')!;
    const menu = within(bar).getByRole('button', { name: 'Menu' });
    expect(menu.title).toBe('Show menus (F)');
    expect(bar.textContent).not.toContain('Back');
    fireEvent.click(menu);
    expect(toggleFocusMode).toHaveBeenCalledOnce();
    fireEvent.click(within(bar).getByRole('button', { name: 'Contents' }));
    expect(panel.value).toBe('toc');
    for (const name of ['Vocab', 'Help']) expect(within(bar).getByRole('button', { name })).toBeTruthy();
    panel.value = null;
  });

  it('explains the toolbar, review mode and the fix-this-word link in the help dialog, shortcuts last before the credits', async () => {
    render(<App />);
    fireEvent.keyDown(document.body, { key: '?' });
    const dialog = await screen.findByRole('dialog', { name: 'Help' });
    const headings = [...dialog.querySelectorAll('h3')].map((h) => h.textContent);
    expect(headings.slice(0, 3)).toEqual(['How to use', 'Toolbar', 'Review']);
    expect(headings.indexOf('Keyboard shortcuts')).toBe(headings.indexOf('Credits') - 1);
    // The shortcut sections are headings under "Keyboard shortcuts", one level down.
    expect([...dialog.querySelectorAll('.help-keyboard h4')].map((h) => h.textContent)).toEqual(['Reading', 'Review Mode', 'General']);
    for (const label of ['☰ Contents', '✓ Mark known', '▶ Review', '📚 Vocab', 'Fix this word']) expect(dialog.textContent).toContain(label);
  });

  it('previews the font in the book language', async () => {
    render(<App />);
    language.value = 'ar';
    act(() => void (modal.value = 'settings'));
    const dialog = await screen.findByRole('dialog', { name: 'Settings' });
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
    expect(screen.queryByText('Marked 3 words as known')).toBeNull();
  });

  it('keeps an undo toast for 20 s, until it is dismissed, used or replaced by another', async () => {
    vi.useFakeTimers();
    try {
      render(<App />);
      act(() => showUndo('Marked 3 words as known', async () => {}));
      act(() => void vi.advanceTimersByTime(15 * 1000));
      expect(screen.getByText('Marked 3 words as known')).toBeTruthy();
      // A newer toast of the same kind replaces it; the older one's timer cannot touch the new one.
      act(() => showUndo('Marked 5 words', async () => {}));
      expect(screen.queryByText('Marked 3 words as known')).toBeNull();
      act(() => void vi.advanceTimersByTime(15 * 1000));
      expect(screen.getByText('Marked 5 words')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
      expect(screen.queryByText('Marked 5 words')).toBeNull();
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
      expect(screen.getByText('Second')).toBeTruthy();
      act(() => void vi.advanceTimersByTime(4000));
      expect(screen.queryByText('Second')).toBeNull();
      act(() => showError('Broken'));
      act(() => void vi.advanceTimersByTime(5000));
      expect(screen.queryByText('Broken')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('reports a failed undo', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<App />);
    act(() => showUndo('Marked 3 words as known', () => Promise.reject(new Error('db closed'))));
    fireEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    expect(await screen.findByText('Undo failed. Check the console for details.')).toBeTruthy();
  });

  it('shows a definition with its dictionary form, and closes it on Escape', async () => {
    render(<App />);
    act(() => {
      definition.value = { word: 'casas', anchor: new DOMRect(10, 10, 40, 16), result: null };
    });
    expect(await screen.findByText('Looking up...')).toBeTruthy();
    act(() => {
      definition.value = { ...definition.value!, result: { ok: true, entry } };
    });
    const popup = await screen.findByRole('dialog', { name: 'Definition of casas' });
    expect(popup.textContent).toContain('/ˈka.sas/');
    expect(popup.querySelector('em')?.textContent).toBe('Noun');
    expect(popup.querySelector('.hl-popup-related')?.textContent).toContain('house');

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
    expect(await screen.findByText('Could not connect. Check your internet connection.')).toBeTruthy();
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
    expect(text).toContain('No definition found for "이웃사람". Its parts:');
    expect(text).toContain('이웃');
    expect(text).toContain('neighbour');
    expect(text).toContain('person');
  });

  it('says when the dictionary is slow, and Try again looks the word up again', async () => {
    render(<App />);
    act(() => {
      definition.value = { word: 'casas', anchor: new DOMRect(10, 10, 40, 16), result: { ok: false, reason: 'timeout' } };
    });
    expect(await screen.findByText('The dictionary is slow to answer.')).toBeTruthy();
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
