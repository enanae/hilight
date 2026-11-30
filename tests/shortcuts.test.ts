import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as actions from '../src/app/actions';
import { handleKeydown } from '../src/app/shortcuts';
import { startWordMode } from '../src/app/word-mode';
import { definition, modal, panel } from '../src/app/state';
import type { Book } from '../src/types';

vi.mock('../src/app/actions', async () => {
  const { signal } = await import('@preact/signals');
  return {
    reader: {
      book: signal(null),
      rtl: signal(false),
      pageForward: vi.fn(async () => {}),
      pageBack: vi.fn(async () => {}),
      setLevel: vi.fn(async () => {}),
    },
    closeBook: vi.fn(),
    markChapterKnown: vi.fn(async () => {}),
    toggleFocusMode: vi.fn(),
    // The definition popup's keys (popup-keys.ts); no word is pressed here.
    defineWord: vi.fn(),
    pressedWordSpan: () => null,
    scrollerOf: () => null,
    wordPieces: (span: HTMLElement) => [span],
  };
});

vi.mock('../src/app/word-mode', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/app/word-mode')>()),
  startWordMode: vi.fn(() => true),
}));

// The mock's signals are writable; the real reader exposes them read-only.
const reader = actions.reader as unknown as {
  book: { value: Book | null };
  rtl: { value: boolean };
  pageForward(): Promise<void>;
  pageBack(): Promise<void>;
};

function press(key: string, init: KeyboardEventInit = {}, target: EventTarget = document.body): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key, cancelable: true, ...init });
  Object.defineProperty(event, 'target', { value: target });
  handleKeydown(event);
  return event;
}

beforeEach(() => {
  vi.clearAllMocks();
  reader.book.value = {} as Book;
  reader.rtl.value = false;
  definition.value = null;
  modal.value = null;
  panel.value = null;
});

describe('handleKeydown', () => {
  it('runs the reading shortcut for a key', () => {
    press('ArrowRight');
    expect(reader.pageForward).toHaveBeenCalledOnce();
    press('k');
    expect(actions.markChapterKnown).toHaveBeenCalledOnce();
  });

  it('ignores keys typed into form fields', () => {
    press('k', {}, document.createElement('input'));
    press('k', {}, document.createElement('select'));
    expect(actions.markChapterKnown).not.toHaveBeenCalled();
  });

  it('keeps a definition open (the word-by-word mode) on another key, which does nothing else, and closes it on Escape', () => {
    definition.value = { word: 'casa', anchor: new DOMRect(), result: null };
    press('k');
    expect(definition.value).not.toBeNull();
    expect(actions.markChapterKnown).not.toHaveBeenCalled();
    // The arrows are the mode's own keys (popup-keys.ts): they do not page.
    press('ArrowRight');
    expect(reader.pageForward).not.toHaveBeenCalled();
    press('Escape');
    expect(definition.value).toBeNull();
  });

  describe('with the definition popup on the page', () => {
    function showPopup(): { popup: HTMLElement; close: HTMLButtonElement; input: HTMLInputElement; save: HTMLButtonElement } {
      definition.value = { word: 'casa', anchor: new DOMRect(), result: null };
      const popup = document.createElement('div');
      popup.className = 'hl-popup';
      popup.tabIndex = -1;
      popup.innerHTML = '<button>Close</button><button disabled>Split here</button><input><button>Save</button>';
      document.body.replaceChildren(popup);
      const [close, , save] = popup.querySelectorAll('button');
      return { popup, close: close!, input: popup.querySelector('input')!, save: save! };
    }

    it('moves focus into it on Tab and Shift+Tab, and keeps it open on Shift alone', () => {
      const { popup } = showPopup();
      press('Shift', { shiftKey: true });
      expect(definition.value).not.toBeNull();
      const tab = press('Tab', { shiftKey: true });
      expect(tab.defaultPrevented).toBe(true);
      expect(document.activeElement).toBe(popup);
      expect(definition.value).not.toBeNull();
    });

    it('goes round its controls on Tab, skipping disabled ones', () => {
      const { popup, close, save } = showPopup();
      save.focus();
      expect(press('Tab', {}, save).defaultPrevented).toBe(true);
      expect(document.activeElement).toBe(close);
      press('Tab', { shiftKey: true }, close);
      expect(document.activeElement).toBe(save);
      popup.focus();
      press('Tab', { shiftKey: true }, popup);
      expect(document.activeElement).toBe(save);
      // In the middle, the browser moves focus.
      expect(press('Tab', {}, close).defaultPrevented).toBe(false);
      expect(definition.value).not.toBeNull();
    });

    it('works its buttons with Enter and Space, leaves its field alone, closes on Escape and stays on another key', () => {
      const { close, input } = showPopup();
      press('Enter', {}, close);
      press(' ', {}, close);
      press('k', {}, input);
      press('c', { metaKey: true }, close);
      expect(definition.value).not.toBeNull();
      press('Escape', {}, input);
      expect(definition.value).toBeNull();
      showPopup();
      press('x', {}, close);
      expect(definition.value).not.toBeNull();
    });
  });

  it('lets an open dialog react only to Escape, and the help dialog to ?', () => {
    modal.value = 'settings';
    press('k');
    press('?');
    expect(actions.markChapterKnown).not.toHaveBeenCalled();
    expect(modal.value).toBe('settings');
    press('Escape');
    expect(modal.value).toBeNull();

    modal.value = 'help';
    press('?');
    expect(modal.value).toBeNull();
  });

  it('skips shortcuts that need closed panels while a panel is open', () => {
    panel.value = 'vocab';
    press('k');
    press(' ');
    expect(actions.markChapterKnown).not.toHaveBeenCalled();
    expect(reader.pageForward).not.toHaveBeenCalled();
    press('t');
    expect(panel.value).toBe('toc');
  });

  it('ignores letter shortcuts combined with Ctrl or Cmd', () => {
    press('w', { ctrlKey: true });
    press('w', { metaKey: true });
    expect(actions.closeBook).not.toHaveBeenCalled();
    press('w');
    expect(actions.closeBook).toHaveBeenCalledOnce();
  });

  it('closes panels and dialogs on Escape in reading mode', () => {
    panel.value = 'toc';
    press('Escape');
    expect(panel.value).toBeNull();
  });

  it('leaves book shortcuts alone while no book is open, but still opens help', () => {
    reader.book.value = null;
    press('Tab');
    press('ArrowRight');
    expect(startWordMode).not.toHaveBeenCalled();
    expect(reader.pageForward).not.toHaveBeenCalled();
    press('?');
    expect(modal.value).toBe('help');
  });

  it('mirrors the left and right arrows in a right-to-left section', () => {
    press('ArrowLeft');
    expect(reader.pageBack).toHaveBeenCalledOnce();
    reader.rtl.value = true;
    press('ArrowLeft');
    expect(reader.pageForward).toHaveBeenCalledOnce();
    press('ArrowRight');
    expect(reader.pageBack).toHaveBeenCalledTimes(2);
    press(' ');
    expect(reader.pageForward).toHaveBeenCalledTimes(2);
  });
});

describe('handleKeydown with a focused control', () => {
  /** A button in the page, focused after a key press or after a pointer press. */
  function focusedButton(by: 'keyboard' | 'pointer'): HTMLButtonElement {
    const button = document.createElement('button');
    document.body.replaceChildren(button);
    window.dispatchEvent(by === 'keyboard' ? new KeyboardEvent('keydown', { key: 'Tab' }) : new Event('pointerdown'));
    button.focus();
    return button;
  }

  it('leaves Tab, Enter and Space to a button focused from the keyboard, and still runs letter shortcuts from it', () => {
    const button = focusedButton('keyboard');
    for (const key of ['Tab', 'Enter', ' ']) expect(press(key, {}, button).defaultPrevented).toBe(false);
    expect(startWordMode).not.toHaveBeenCalled();
    expect(reader.pageForward).not.toHaveBeenCalled();
    press('k', {}, button);
    expect(actions.markChapterKnown).toHaveBeenCalledOnce();
  });

  it('runs Space, Tab and Enter as shortcuts on a button that was clicked, which keeps focus', () => {
    const button = focusedButton('pointer');
    expect(press(' ', {}, button).defaultPrevented).toBe(true);
    expect(reader.pageForward).toHaveBeenCalledOnce();
    press('Tab', {}, button);
    expect(startWordMode).toHaveBeenCalledOnce();
    press('Enter', {}, button);
    expect(startWordMode).toHaveBeenCalledTimes(2);
  });

  it('lets Tab move focus when there is no word to stop at, as on a cover', () => {
    vi.mocked(startWordMode).mockReturnValueOnce(false);
    expect(press('Tab').defaultPrevented).toBe(false);
    expect(startWordMode).toHaveBeenCalledOnce();
    expect(press('Tab').defaultPrevented).toBe(true);
  });

  it('leaves Shift+Tab from the page to the browser in reading mode, so the buttons can be reached', () => {
    const tab = press('Tab', { shiftKey: true });
    expect(tab.defaultPrevented).toBe(false);
    expect(startWordMode).not.toHaveBeenCalled();
    press('Tab');
    expect(startWordMode).toHaveBeenCalledOnce();
  });

  it('closes a side panel on Escape typed into its field', () => {
    panel.value = 'vocab';
    const panelElement = document.createElement('div');
    panelElement.id = 'vocab-panel';
    const field = document.createElement('input');
    panelElement.append(field);
    document.body.replaceChildren(panelElement);
    press('k', {}, field);
    expect(panel.value).toBe('vocab');
    press('Escape', {}, field);
    expect(panel.value).toBeNull();
  });
});
