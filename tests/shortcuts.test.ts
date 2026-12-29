import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reader as mockedReader } from '../src/app/book-reader';
import { markChapterKnown } from '../src/app/mark-chapter';
import { closeBook } from '../src/app/open-book';
import { handleKeydown } from '../src/app/shortcuts';
import { defineWord } from '../src/app/open-word';
import { endChangingPanel, isChangingPanel } from '../src/app/own-word-panel';
import { toasts } from '../src/app/toasts';
import { startWordMode } from '../src/app/word-mode';
import { closeLightSurfaces, deskOpen, textSheetOpen } from '../src/app/light-surfaces';
import { definition, modal, panel } from '../src/app/state';
import type { Book } from '../src/types';

vi.mock('../src/app/book-reader', async () => {
  const { signal } = await import('@preact/signals');
  return {
    reader: {
      book: signal(null),
      rtl: signal(false),
      pageForward: vi.fn(async () => {}),
      pageBack: vi.fn(async () => {}),
      setLevel: vi.fn(async () => {}),
      firstStop: vi.fn(() => null),
      stepsStartAt: vi.fn(),
      endControls: vi.fn(() => []),
      leadControls: vi.fn(() => []),
    },
  };
});
vi.mock('../src/app/open-book', () => ({ closeBook: vi.fn() }));
vi.mock('../src/app/mark-chapter', () => ({ markChapterKnown: vi.fn(async () => {}) }));
vi.mock('../src/app/open-word', () => ({
  // The definition popup's keys (popup-keys.ts); no word is pressed here.
  defineWord: vi.fn(),
}));
vi.mock('../src/app/pressed-word', () => ({ pressedWordSpan: () => null, scrollerOf: () => null, wordPieces: (span: HTMLElement) => [span] }));

vi.mock('../src/app/word-mode', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/app/word-mode')>()),
  startWordMode: vi.fn(() => true),
}));

// The mock's signals are writable; the real reader exposes them read-only.
const reader = mockedReader as unknown as {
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
    vi.mocked(startWordMode).mockReturnValueOnce(false);
    press('ArrowRight');
    expect(reader.pageForward).toHaveBeenCalledOnce();
    press('k');
    expect(markChapterKnown).toHaveBeenCalledOnce();
  });

  it('ignores keys typed into form fields', () => {
    press('k', {}, document.createElement('input'));
    press('k', {}, document.createElement('select'));
    expect(markChapterKnown).not.toHaveBeenCalled();
  });

  it('keeps a definition open (the word-by-word mode) on another key, which does nothing else, and closes it on Escape', () => {
    definition.value = { word: 'casa', anchor: new DOMRect(), result: null };
    press('k');
    expect(definition.value).not.toBeNull();
    expect(markChapterKnown).not.toHaveBeenCalled();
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
    expect(markChapterKnown).not.toHaveBeenCalled();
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
    expect(markChapterKnown).not.toHaveBeenCalled();
    expect(reader.pageForward).not.toHaveBeenCalled();
    press('t');
    expect(panel.value).toBe('toc');
  });

  it('ignores letter shortcuts combined with Ctrl or Cmd', () => {
    press('w', { ctrlKey: true });
    press('w', { metaKey: true });
    expect(closeBook).not.toHaveBeenCalled();
    press('w');
    expect(closeBook).toHaveBeenCalledOnce();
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

  it('opens the first word on screen with the forward arrow, and turns the page only when there is none (Q5)', () => {
    vi.mocked(startWordMode).mockReturnValueOnce(true);
    press('ArrowRight');
    expect(startWordMode).toHaveBeenCalledOnce();
    expect(reader.pageForward).not.toHaveBeenCalled();
    vi.mocked(startWordMode).mockReturnValueOnce(false);
    press('ArrowRight');
    expect(reader.pageForward).toHaveBeenCalledOnce();
  });

  it('mirrors the left and right arrows in a right-to-left section', () => {
    press('ArrowLeft');
    expect(reader.pageBack).toHaveBeenCalledOnce();
    reader.rtl.value = true;
    vi.mocked(startWordMode).mockReturnValueOnce(false);
    press('ArrowLeft');
    expect(reader.pageForward).toHaveBeenCalledOnce();
    press('ArrowRight');
    expect(reader.pageBack).toHaveBeenCalledTimes(2);
    press(' ');
    expect(reader.pageForward).toHaveBeenCalledTimes(2);
  });
});

describe('a key held down', () => {
  it('runs a moving key for every repeat', () => {
    vi.mocked(startWordMode).mockReturnValueOnce(false);
    press('ArrowRight', { repeat: true });
    press(' ', { repeat: true });
    press('ArrowLeft', { repeat: true });
    expect(reader.pageForward).toHaveBeenCalledTimes(2);
    expect(reader.pageBack).toHaveBeenCalledTimes(1);
  });

  it('runs every other shortcut once: K, T, V, R, W, ? and the word mode start ignore repeats', () => {
    for (const key of ['k', 't', 'v', 'r', 'w', '?', 'Tab', 'Enter']) press(key, { repeat: true });
    expect(markChapterKnown).not.toHaveBeenCalled();
    expect(closeBook).not.toHaveBeenCalled();
    expect(startWordMode).not.toHaveBeenCalled();
    expect(panel.value).toBeNull();
    expect(modal.value).toBeNull();
    press('k');
    expect(markChapterKnown).toHaveBeenCalledOnce();
  });

  it('closes one layer per press of Escape, not one per repeat', () => {
    panel.value = 'toc';
    press('Escape', { repeat: true });
    expect(panel.value).toBe('toc');
    press('Escape');
    expect(panel.value).toBeNull();
  });
});

describe('Escape on the footline with nothing open', () => {
  it('lets go of the button', () => {
    const footline = document.createElement('div');
    footline.id = 'footline';
    const button = document.createElement('button');
    button.className = 'footline-row';
    footline.append(button);
    document.body.replaceChildren(footline);
    button.focus();
    press('Escape', {}, button);
    expect(document.activeElement).not.toBe(button);
  });
});

describe('the desk and the Text sheet', () => {
  beforeEach(closeLightSurfaces);
  afterEach(closeLightSurfaces);

  it('closes the desk before what a shortcut key opens', () => {
    deskOpen.value = true;
    press('t');
    expect(deskOpen.value).toBe(false);
    expect(panel.value).toBe('toc');
    deskOpen.value = true;
    press('?');
    expect(deskOpen.value).toBe(false);
    expect(modal.value).toBe('help');
  });

  it('closes the Text sheet on Tab and does not start the words; a second Tab starts them', () => {
    textSheetOpen.value = true;
    expect(press('Tab').defaultPrevented).toBe(true);
    expect(textSheetOpen.value).toBe(false);
    expect(startWordMode).not.toHaveBeenCalled();
    press('Tab');
    expect(startWordMode).toHaveBeenCalledOnce();
  });

  it('does the same on Enter and with the desk', () => {
    textSheetOpen.value = true;
    press('Enter');
    deskOpen.value = true;
    press('Enter');
    expect(textSheetOpen.value || deskOpen.value).toBe(false);
    expect(startWordMode).not.toHaveBeenCalled();
  });

  it('leaves the Text sheet open on Shift+Tab, which moves to the footline, and on arrows, which turn the page behind the sheet', () => {
    textSheetOpen.value = true;
    press('Tab', { shiftKey: true });
    press('ArrowRight');
    expect(textSheetOpen.value).toBe(true);
    expect(reader.pageForward).toHaveBeenCalledOnce();
    expect(startWordMode).not.toHaveBeenCalled();
  });

  it('only closes the desk on the forward arrow, as on Tab', () => {
    deskOpen.value = true;
    press('ArrowRight');
    expect(deskOpen.value).toBe(false);
    expect(startWordMode).not.toHaveBeenCalled();
    expect(reader.pageForward).not.toHaveBeenCalled();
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
    expect(markChapterKnown).toHaveBeenCalledOnce();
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

  describe('E, to arrange the word panel', () => {
    const firstStop = (mockedReader as unknown as { firstStop: ReturnType<typeof vi.fn> }).firstStop;

    afterEach(endChangingPanel);

    it('opens a word that the reader did not ask for', () => {
      const span = document.createElement('span');
      firstStop.mockReturnValueOnce({ span, onScreen: true });
      press('e');
      expect(defineWord).toHaveBeenCalledWith(span, 'arrange');
      expect(isChangingPanel()).toBe(true);
    });

    it('says so where there is no word', () => {
      press('e');
      expect(isChangingPanel()).toBe(false);
      expect(toasts.value.at(-1)?.message).toBe('There are no words to select here.');
    });
  });

  describe('at the end of a chapter', () => {
    const endReader = reader as unknown as {
      endControls: ReturnType<typeof vi.fn>;
      firstStop: ReturnType<typeof vi.fn>;
    };

    function showEnd(): HTMLButtonElement[] {
      const footline = document.createElement('button');
      footline.id = 'btn-desk';
      const buttons = ['Mark them Known', 'Go on to Chapter 2'].map((name) => {
        const button = document.createElement('button');
        button.textContent = name;
        button.tabIndex = -1;
        return button;
      });
      document.body.replaceChildren(...buttons, footline);
      endReader.endControls.mockReturnValue(buttons);
      return buttons;
    }

    afterEach(() => endReader.endControls.mockReturnValue([]));

    it('takes Tab from the page to its first button when no word to stop at is on screen', () => {
      const [first] = showEnd();
      expect(press('Tab').defaultPrevented).toBe(true);
      expect(document.activeElement).toBe(first);
      expect(startWordMode).not.toHaveBeenCalled();
    });

    it('still opens the first word on screen first, and Enter always does', () => {
      const [first] = showEnd();
      endReader.firstStop.mockReturnValueOnce({ span: document.createElement('span'), onScreen: true });
      press('Tab');
      expect(startWordMode).toHaveBeenCalledOnce();
      expect(document.activeElement).not.toBe(first);
      press('Enter');
      expect(startWordMode).toHaveBeenCalledTimes(2);
    });

    it('goes along its buttons with Tab and Shift+Tab, then on to the footline', () => {
      const [first, second] = showEnd();
      first!.focus();
      expect(press('Tab', {}, first).defaultPrevented).toBe(true);
      expect(document.activeElement).toBe(second);
      press('Tab', { shiftKey: true }, second);
      expect(document.activeElement).toBe(first);
      press('Tab', {}, second);
      expect(document.activeElement?.id).toBe('btn-desk');
    });

    it('goes on from the definition\'s last control to the first button, closing the definition', () => {
      const [first] = showEnd();
      definition.value = { word: 'casa' } as never;
      const popup = document.createElement('div');
      popup.className = 'hl-popup';
      const close = document.createElement('button');
      popup.append(close);
      document.body.append(popup);
      close.focus();
      expect(press('Tab', {}, close).defaultPrevented).toBe(true);
      expect(document.activeElement).toBe(first);
      expect(definition.value).toBeNull();
    });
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
