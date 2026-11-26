import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as actions from '../src/app/actions';
import { handleKeydown } from '../src/app/shortcuts';
import { definition, modal, panel } from '../src/app/state';
import type { Book } from '../src/types';

vi.mock('../src/app/actions', async () => {
  const { signal } = await import('@preact/signals');
  return {
    reader: {
      book: signal(null),
      rtl: signal(false),
      review: { active: signal(false), toggleFilter: vi.fn() },
      pageForward: vi.fn(async () => {}),
      pageBack: vi.fn(async () => {}),
      startReview: vi.fn(() => true),
      reviewMove: vi.fn(async () => {}),
    },
    closeBook: vi.fn(),
    defineFocused: vi.fn(),
    exitReview: vi.fn(),
    gradeFocused: vi.fn(async () => {}),
    markChapterKnown: vi.fn(async () => {}),
    repeatGradeAndAdvance: vi.fn(async () => {}),
    toggleFocusMode: vi.fn(),
    // The definition popup's keys (popup-keys.ts); no word is pressed here.
    defineWord: vi.fn(),
    pressedWordSpan: () => null,
    scrollerOf: () => null,
    wordPieces: (span: HTMLElement) => [span],
  };
});

// The mock's signals are writable; the real reader exposes them read-only.
const reader = actions.reader as unknown as {
  book: { value: Book | null };
  rtl: { value: boolean };
  review: { active: { value: boolean }; toggleFilter(): void };
  pageForward(): Promise<void>;
  pageBack(): Promise<void>;
  startReview(): boolean;
  reviewMove(move: string): Promise<void>;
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
  reader.review.active.value = false;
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

  it('closes an open definition popup and does nothing else with the key', () => {
    definition.value = { word: 'casa', anchor: new DOMRect(), result: null };
    press('k');
    expect(definition.value).toBeNull();
    expect(actions.markChapterKnown).not.toHaveBeenCalled();
    // The arrows are the popup's own keys now (popup-keys.ts): they do not page.
    definition.value = { word: 'casa', anchor: new DOMRect(), result: null };
    press('ArrowRight');
    expect(reader.pageForward).not.toHaveBeenCalled();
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

    it('works its buttons with Enter and Space, leaves its field alone, and closes on Escape or another key', () => {
      const { close, input } = showPopup();
      press('Enter', {}, close);
      press(' ', {}, close);
      press('k', {}, input);
      press('c', { metaKey: true }, close);
      expect(definition.value).not.toBeNull();
      press('Escape', {}, input);
      expect(definition.value).toBeNull();
      showPopup();
      reader.review.active.value = true;
      // A digit is the popup's (it marks the popup's word, here none), never review's grade.
      press('1', {}, close);
      expect(actions.gradeFocused).not.toHaveBeenCalled();
      press('x', {}, close);
      expect(definition.value).toBeNull();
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

  it('uses the review shortcuts while reviewing', () => {
    reader.review.active.value = true;
    const tab = press('Tab', { shiftKey: true });
    expect(reader.reviewMove).toHaveBeenCalledWith('prev');
    expect(tab.defaultPrevented).toBe(true);
    press('2');
    expect(actions.gradeFocused).toHaveBeenCalledWith(1);
    press('Enter');
    expect(actions.defineFocused).toHaveBeenCalledOnce();
    expect(reader.startReview).not.toHaveBeenCalled();
    press('Escape');
    expect(actions.exitReview).toHaveBeenCalledOnce();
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
    expect(reader.startReview).not.toHaveBeenCalled();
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

  it('mirrors the left and right arrows in review mode in a right-to-left section', () => {
    reader.review.active.value = true;
    const moves = () => {
      vi.mocked(reader.reviewMove).mockClear();
      for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'n']) press(key);
      return vi.mocked(reader.reviewMove).mock.calls.map(([move]) => move);
    };
    expect(moves()).toEqual(['prev', 'next', 'up', 'down', 'next']);
    reader.rtl.value = true;
    expect(moves()).toEqual(['next', 'prev', 'up', 'down', 'next']);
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
    expect(reader.startReview).not.toHaveBeenCalled();
    expect(reader.pageForward).not.toHaveBeenCalled();
    press('k', {}, button);
    expect(actions.markChapterKnown).toHaveBeenCalledOnce();
  });

  it('runs Space, Tab and Enter as shortcuts on a button that was clicked, which keeps focus', () => {
    const button = focusedButton('pointer');
    expect(press(' ', {}, button).defaultPrevented).toBe(true);
    expect(reader.pageForward).toHaveBeenCalledOnce();
    press('Tab', {}, button);
    expect(reader.startReview).toHaveBeenCalledOnce();
    reader.review.active.value = true;
    press(' ', {}, button);
    expect(actions.repeatGradeAndAdvance).toHaveBeenCalledOnce();
    press('Enter', {}, button);
    expect(actions.defineFocused).toHaveBeenCalledOnce();
  });

  it('lets Tab move focus when there is no word to review, as on a cover', () => {
    vi.mocked(reader.startReview).mockReturnValueOnce(false);
    expect(press('Tab').defaultPrevented).toBe(false);
    expect(reader.startReview).toHaveBeenCalledOnce();
    expect(press('Tab').defaultPrevented).toBe(true);
  });

  it('leaves Shift+Tab from the page to the browser in reading mode, so the buttons can be reached', () => {
    const tab = press('Tab', { shiftKey: true });
    expect(tab.defaultPrevented).toBe(false);
    expect(reader.startReview).not.toHaveBeenCalled();
    press('Tab');
    expect(reader.startReview).toHaveBeenCalledOnce();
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
