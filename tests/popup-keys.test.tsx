import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineWord } from '../src/app/open-word';
import { reader } from '../src/app/book-reader';
import { DefinitionPopup } from '../src/app/components/DefinitionPopup';
import { handleKeydown, SHORTCUTS } from '../src/app/shortcuts';
import { definition, language, levels } from '../src/app/state';
import { DEFAULT_LEVELS, parseLevels } from '../src/levels/config';
import { vocabulary } from '../src/vocab/vocabulary';
import { moveAfterMark, stopAtKnown } from '../src/app/word-mode';
import { headerNote } from '../src/app/panel-state';
import { openPhrase, shownPhrase } from '../src/app/phrase-selection';
import { highlightWords } from '../src/reader/highlighter';
// @ts-expect-error: a plain JavaScript tool, without types
import { LAYOUTS } from '../tools/keyboard/strokes.mjs';

/** The span of the word whose popup is open, and the word after it in the book. */
let pressed: HTMLElement;
let next: HTMLElement;

vi.mock('../src/app/pressed-word', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/app/pressed-word')>();
  return {
    ...actual,
    pressedWordSpan: () => pressed,
    pressedWordRect: () => null,
    sentenceRect: () => null,
    pressedWordScroller: () => null,
    scrollerOf: (span: HTMLElement) => span.closest('.epub-scroller'),
    wordPieces: (span: HTMLElement) => [span],
  };
});
vi.mock('../src/app/open-word', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/app/open-word')>();
  return { ...actual, defineWord: vi.fn() };
});
vi.mock('../src/app/book-reader', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/app/book-reader')>();
  const { signal } = await import('@preact/signals');
  const { vocabulary: vocab } = await import('../src/vocab/vocabulary');
  const { language: lang } = await import('../src/app/state');
  return {
    ...actual,
    reader: {
      ...actual.reader,
      book: signal(null),
      rtl: signal(false),
      vertical: signal(false),
      // The popup's status buttons call this too: it stores the level in the vocabulary.
      sectionIndex: signal(0),
      setLevel: vi.fn(async (span: HTMLElement, level: number) => void (await vocab.set(lang.value, [{ word: span.dataset.word!, level: level as 0 }]))),
      wordBeside: vi.fn(),
      wordOnLine: vi.fn(),
      crossFrom: vi.fn(async () => null),
      scrollToEndAfter: vi.fn(),
      firstStop: vi.fn(),
      stepsStartAt: vi.fn(),
      finishMarking: vi.fn(),
    },
  };
});

const mocked = reader as unknown as {
  rtl: { value: boolean };
  vertical: { value: boolean };
  setLevel: ReturnType<typeof vi.fn>;
  wordBeside: ReturnType<typeof vi.fn>;
  wordOnLine: ReturnType<typeof vi.fn>;
  crossFrom: ReturnType<typeof vi.fn>;
  scrollToEndAfter: ReturnType<typeof vi.fn>;
};

const entry = { word: 'casa', phonetic: '', definitions: [{ partOfSpeech: 'Noun', text: 'house' }] };

/** Whether the popup component is on the page; opening again only shows a word in it. */
let rendered = false;

function open(): HTMLElement {
  if (!rendered) render(<DefinitionPopup />);
  rendered = true;
  act(() => {
    definition.value = { word: 'casa', anchor: new DOMRect(20, 100, 40, 20), result: { ok: true, entry } };
  });
  return screen.getByRole('dialog');
}

/** A key press, by default on the page with focus outside the popup (opened by a long press). */
function press(init: KeyboardEventInit, target: Element = document.body): void {
  act(() => void fireEvent.keyDown(target, init));
}

function wordSpan(word: string): HTMLElement {
  const span = Object.assign(document.createElement('span'), { className: 'hl-word', textContent: word });
  span.dataset.word = word;
  document.body.append(span);
  return span;
}

beforeEach(async () => {
  language.value = 'es';
  levels.value = DEFAULT_LEVELS;
  moveAfterMark.value = false;
  stopAtKnown.value = false;
  await vocabulary.load('es');
  await vocabulary.set('es', [{ word: 'casa', level: 0 }]);
  pressed = wordSpan('casa');
  next = wordSpan('perro');
  mocked.wordBeside.mockReturnValue(next);
  mocked.wordOnLine.mockReturnValue(next);
  mocked.rtl.value = false;
  mocked.vertical.value = false;
  document.addEventListener('keydown', handleKeydown);
});

afterEach(() => {
  document.removeEventListener('keydown', handleKeydown);
  cleanup();
  rendered = false;
  act(() => void (definition.value = null));
  document.body.replaceChildren();
  levels.value = DEFAULT_LEVELS;
  vi.clearAllMocks();
});

describe('a level digit in the word-by-word mode', () => {
  it("sets the word's level as the status buttons do and stays on the word, with three levels", async () => {
    open();
    press({ key: '2', code: 'Digit2' });
    expect(mocked.setLevel).toHaveBeenCalledWith(pressed, 1);
    expect(definition.value?.word).toBe('casa');
    await vi.waitFor(() => expect(vocabulary.level('es', 'casa')).toBe(1));
    expect(defineWord).not.toHaveBeenCalled();

    press({ key: '3', code: 'Digit3' });
    expect(mocked.setLevel).toHaveBeenLastCalledWith(pressed, 2);
    // No fourth level: the key does nothing, and the popup stays.
    press({ key: '4', code: 'Digit4' });
    expect(mocked.setLevel).toHaveBeenCalledTimes(2);
    expect(definition.value).not.toBeNull();
  });

  it('follows the order of five levels', () => {
    levels.value = parseLevels([
      { id: 0, name: 'Unknown', color: 'violet', style: 'underline' },
      { id: 1, name: 'Learning', color: 'amber', style: 'highlight' },
      { id: 3, name: 'Nouns', color: 'teal', style: 'text' },
      { id: 4, name: 'Verbs', color: 'blue', style: 'text' },
      { id: 2, name: 'Known', color: 'green', style: 'none' },
    ]);
    open();
    press({ key: '4', code: 'Digit4' });
    expect(mocked.setLevel).toHaveBeenLastCalledWith(pressed, 4);
    press({ key: '5', code: 'Digit5' });
    expect(mocked.setLevel).toHaveBeenLastCalledWith(pressed, 2);
    press({ key: '3', code: 'Numpad3' });
    expect(mocked.setLevel).toHaveBeenLastCalledWith(pressed, 3);
  });

  it('works with focus inside the popup too, and leaves Num Lock off and Ctrl or Cmd alone', async () => {
    await vocabulary.set('es', [{ word: 'casa', level: 1 }]);
    const popup = open();
    press({ key: 'End', code: 'Numpad1' }, popup);
    press({ key: '1', code: 'Digit1', metaKey: true }, popup);
    expect(mocked.setLevel).not.toHaveBeenCalled();
    press({ key: '1', code: 'Digit1' }, screen.getByRole('dialog'));
    expect(mocked.setLevel).toHaveBeenCalledWith(pressed, 0);
    expect(definition.value).not.toBeNull();
  });

  it('types into a text field inside the popup', () => {
    const popup = open();
    const field = document.createElement('input');
    popup.append(field);
    press({ key: '2', code: 'Digit2' }, field);
    press({ key: '"', code: 'Digit2', shiftKey: true }, field);
    press({ key: 'n', code: 'KeyN' }, field);
    expect(mocked.setLevel).not.toHaveBeenCalled();
    expect(mocked.wordBeside).not.toHaveBeenCalled();
    expect(definition.value).not.toBeNull();
  });

  it('never passes keys to the reader while a note is being written, even with focus left on the page (E11)', () => {
    const popup = open();
    const field = document.createElement('textarea');
    popup.append(field);
    for (const [key, code] of [['2', 'Digit2'], ['n', 'KeyN'], ['s', 'KeyS'], ['ArrowRight', 'ArrowRight'], [' ', 'Space']]) {
      press({ key, code });
    }
    expect(mocked.setLevel).not.toHaveBeenCalled();
    expect(mocked.wordBeside).not.toHaveBeenCalled();
    expect(shownPhrase()).toBeNull();
    expect(definition.value).not.toBeNull();
  });

  it('moves focus into the open note field at the first typed letter, so that the rest is written there', () => {
    const popup = open();
    const field = document.createElement('textarea');
    popup.append(field);
    press({ key: 'ArrowDown', code: 'ArrowDown' });
    expect(document.activeElement).not.toBe(field);
    press({ key: 'h', code: 'KeyH' });
    expect(document.activeElement).toBe(field);
  });

  it("leaves Enter and Space to the writing view's own buttons", () => {
    const popup = open();
    popup.append(document.createElement('textarea'));
    const save = Object.assign(document.createElement('button'), { textContent: 'Save' });
    popup.append(save);
    press({ key: ' ', code: 'Space' }, save);
    expect(document.activeElement).not.toBe(popup.querySelector('textarea'));
    expect(mocked.setLevel).not.toHaveBeenCalled();
  });

  it('does nothing for a name or a grammar word, which have no status', () => {
    pressed.dataset.name = '';
    open();
    press({ key: '2', code: 'Digit2' });
    press({ key: '"', code: 'Digit2', shiftKey: true });
    delete pressed.dataset.name;
    pressed.dataset.grammar = '';
    press({ key: '3', code: 'Digit3' });
    expect(mocked.setLevel).not.toHaveBeenCalled();
    expect(defineWord).not.toHaveBeenCalled();
    expect(definition.value).not.toBeNull();
  });

  it('Shift with a digit marks the word, then opens the next, whatever the layout puts on the key', async () => {
    open();
    // A US keyboard sends "@" for Shift+2, a German one '"': the key's place decides.
    press({ key: '@', code: 'Digit2', shiftKey: true });
    expect(mocked.setLevel).toHaveBeenCalledWith(pressed, 1);
    // The step waits for the level to be stored.
    await vi.waitFor(() => expect(defineWord).toHaveBeenCalledWith(next, 'move-on'));
    expect(mocked.wordBeside).toHaveBeenCalledWith(pressed, 1, 'not-known');
    press({ key: '§', code: 'Digit3', shiftKey: true });
    expect(mocked.setLevel).toHaveBeenLastCalledWith(pressed, 2);
    await vi.waitFor(() => expect(defineWord).toHaveBeenCalledTimes(2));
  });

  it('a plain digit moves on too with the setting "move on after marking"', async () => {
    moveAfterMark.value = true;
    open();
    press({ key: '2', code: 'Digit2' });
    await vi.waitFor(() => expect(defineWord).toHaveBeenCalledWith(next, 'move-on'));
  });

  it('a mark shows no message, moving on or staying (Ane, 9 Dec: "please take them away")', async () => {
    moveAfterMark.value = true;
    open();
    press({ key: '2', code: 'Digit2' });
    await vi.waitFor(() => expect(defineWord).toHaveBeenCalledWith(next, 'move-on'));
    expect(headerNote.value).toBeNull();
    moveAfterMark.value = false;
    press({ key: '3', code: 'Digit3' });
    await vi.waitFor(() => expect(mocked.setLevel).toHaveBeenCalledTimes(2));
    expect(headerNote.value).toBeNull();
  });

  it('Unknown stays on the word with the setting, as a correction (owner, 2026-12-01)', async () => {
    await vocabulary.set('es', [{ word: 'casa', level: 1 }]);
    moveAfterMark.value = true;
    open();
    press({ key: '1', code: 'Digit1' });
    expect(mocked.setLevel).toHaveBeenLastCalledWith(pressed, 0);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(defineWord).not.toHaveBeenCalled();
  });

  it('Space gives the last level again and moves on', async () => {
    open();
    press({ key: '2', code: 'Digit2' });
    press({ key: ' ', code: 'Space' });
    expect(mocked.setLevel).toHaveBeenCalledTimes(2);
    expect(mocked.setLevel).toHaveBeenLastCalledWith(pressed, 1);
    await vi.waitFor(() => expect(defineWord).toHaveBeenCalledWith(next, 'move-on'));
    // Space on a button inside the popup presses the button instead.
    press({ key: ' ', code: 'Space' }, screen.getAllByRole('button')[0]!);
    expect(mocked.setLevel).toHaveBeenCalledTimes(2);
  });

  it('Escape ends the mode without marking; another key leaves it on', () => {
    open();
    press({ key: 'x', code: 'KeyX' });
    press({ key: 'Enter', code: 'Enter' });
    expect(definition.value).not.toBeNull();
    press({ key: 'Escape', code: 'Escape' });
    expect(definition.value).toBeNull();
    expect(mocked.setLevel).not.toHaveBeenCalled();
  });
});

describe('+ in the layouts of different countries (27 Dec)', () => {
  /** What the layout's key for `sign` does: opens Add to your lists, gives a level, or nothing. */
  function pressing(layout: string, sign: string): string {
    const found = Object.entries(LAYOUTS[layout].keys as Record<string, string[]>).find(([, typed]) => typed.includes(sign));
    if (!found) return 'no such key';
    const [code, typed] = found;
    const lists = screen.getByRole('button', { name: /^Add to your lists/ });
    const pressedLists = vi.fn();
    lists.addEventListener('click', pressedLists);
    press({ key: sign, code, shiftKey: typed.indexOf(sign) === 1 });
    lists.removeEventListener('click', pressedLists);
    const level = mocked.setLevel.mock.calls.at(-1)?.[1];
    return pressedLists.mock.calls.length > 0 ? 'lists' : level === undefined ? 'nothing' : `level ${level}`;
  }

  it.each(['no', 'de', 'fr', 'us', 'gb', 'es', 'ru', 'ch', 'tr', 'th'])('opens Add to your lists with + on the %s layout', (layout) => {
    open();
    expect(pressing(layout, '+')).toBe('lists');
    expect(mocked.setLevel).not.toHaveBeenCalled();
  });

  it('keeps the level where + is on its key, and takes = there', async () => {
    await vocabulary.set('es', [{ word: 'casa', level: 1 }]);
    open();
    expect(pressing('hu', '=')).toBe('lists');
    expect(pressing('cz', '=')).toBe('lists');
    expect(pressing('hu', '+')).toBe('level 2');
    expect(pressing('cz', '+')).toBe('level 0');
  });

  it('keeps every level key: with four levels, Shift+4 in Turkey gives the fourth', () => {
    levels.value = parseLevels([
      { id: 0, name: 'Unknown', color: 'violet', style: 'underline' },
      { id: 1, name: 'Learning', color: 'amber', style: 'highlight' },
      { id: 3, name: 'Nouns', color: 'teal', style: 'text' },
      { id: 2, name: 'Known', color: 'green', style: 'none' },
    ]);
    open();
    expect(pressing('tr', '+')).toBe('level 2');
  });

  it('opens Add to your lists with C as well, which every keyboard has', () => {
    for (const layout of Object.keys(LAYOUTS)) {
      const { keys } = LAYOUTS[layout] as { keys: Record<string, string[]> };
      const [code, typed] = Object.entries(keys).find(([, [alone]]) => alone === 'c') ?? ['KeyC', keys.KeyC!];
      open();
      const lists = screen.getByRole('button', { name: /^Add to your lists/ });
      const before = lists.getAttribute('aria-pressed');
      press({ key: typed[0]!, code });
      expect(`${layout} ${lists.getAttribute('aria-pressed')}`).not.toBe(`${layout} ${before}`);
    }
    expect(mocked.setLevel).not.toHaveBeenCalled();
  });

  it('leaves Ctrl and + to the browser, which enlarges the page', () => {
    open();
    const lists = screen.getByRole('button', { name: /^Add to your lists/ });
    const pressedLists = vi.fn();
    lists.addEventListener('click', pressedLists);
    press({ key: '+', code: 'Equal', shiftKey: true, ctrlKey: true });
    expect(pressedLists).not.toHaveBeenCalled();
  });
});

describe('moving in the word-by-word mode', () => {
  it('opens the next word with N or the forward arrow, and the previous with P or the back arrow; down and up change line', () => {
    open();
    press({ key: 'n', code: 'KeyN' });
    expect(mocked.wordBeside).toHaveBeenLastCalledWith(pressed, 1, 'not-known');
    expect(defineWord).toHaveBeenLastCalledWith(next, 'step');
    press({ key: 'ArrowRight', code: 'ArrowRight' });
    expect(mocked.wordBeside).toHaveBeenLastCalledWith(pressed, 1, 'not-known');
    press({ key: 'p', code: 'KeyP' });
    expect(mocked.wordBeside).toHaveBeenLastCalledWith(pressed, -1, 'not-known');
    press({ key: 'ArrowLeft', code: 'ArrowLeft' });
    expect(mocked.wordBeside).toHaveBeenLastCalledWith(pressed, -1, 'not-known');
    press({ key: 'ArrowDown', code: 'ArrowDown' });
    expect(mocked.wordOnLine).toHaveBeenLastCalledWith(pressed, 1, 'not-known', pressed);
    press({ key: 'ArrowUp', code: 'ArrowUp' });
    expect(mocked.wordOnLine).toHaveBeenLastCalledWith(pressed, -1, 'not-known', pressed);
    expect(defineWord).toHaveBeenCalledTimes(6);
    expect(definition.value).not.toBeNull();
  });

  it('goes back with Previous to the word just left, whatever its level, though Next passed over known words (E10)', () => {
    const casa = pressed;
    const after = wordSpan('tarde');
    open();
    // Next passes over a known word: the reader finds "tarde", beyond it.
    mocked.wordBeside.mockReturnValue(after);
    press({ key: 'n', code: 'KeyN' });
    expect(defineWord).toHaveBeenLastCalledWith(after, 'step');
    pressed = after;
    mocked.wordBeside.mockClear();
    press({ key: 'p', code: 'KeyP' });
    expect(defineWord).toHaveBeenLastCalledWith(casa, 'step');
    expect(mocked.wordBeside).not.toHaveBeenCalled();
  });

  it('walks back several steps, and steps back along the text once the trail runs out', () => {
    const casa = pressed;
    const third = wordSpan('tarde');
    open();
    press({ key: 'n', code: 'KeyN' });
    pressed = next;
    mocked.wordBeside.mockReturnValue(third);
    press({ key: 'n', code: 'KeyN' });
    pressed = third;
    press({ key: 'p', code: 'KeyP' });
    expect(defineWord).toHaveBeenLastCalledWith(next, 'step');
    pressed = next;
    press({ key: 'p', code: 'KeyP' });
    expect(defineWord).toHaveBeenLastCalledWith(casa, 'step');
    pressed = casa;
    mocked.wordBeside.mockClear();
    press({ key: 'p', code: 'KeyP' });
    expect(mocked.wordBeside).toHaveBeenLastCalledWith(casa, -1, 'not-known');
  });

  it.each(['ArrowDown', 'ArrowUp'])('goes to the word before the one reached with Previous after %s, not back to the line left (Ane, 25 Dec 2026)', (key) => {
    const below = wordSpan('tarde');
    open();
    // A step along the text first: its way back is forgotten too.
    press({ key: 'n', code: 'KeyN' });
    pressed = next;
    mocked.wordOnLine.mockReturnValue(below);
    press({ key, code: key });
    pressed = below;
    mocked.wordBeside.mockClear();
    press({ key: 'ArrowLeft', code: 'ArrowLeft' });
    expect(mocked.wordBeside).toHaveBeenLastCalledWith(below, -1, 'not-known');
  });

  it('aims at the word the steps from line to line began at, until a step along the text', () => {
    const casa = pressed;
    open();
    press({ key: 'ArrowDown', code: 'ArrowDown' });
    pressed = next;
    press({ key: 'ArrowDown', code: 'ArrowDown' });
    expect(mocked.wordOnLine).toHaveBeenLastCalledWith(next, 1, 'not-known', casa);
    press({ key: 'n', code: 'KeyN' });
    press({ key: 'ArrowUp', code: 'ArrowUp' });
    expect(mocked.wordOnLine).toHaveBeenLastCalledWith(next, -1, 'not-known', next);
  });

  it('stays on the word with the up arrow on the first line while words stand before it, and does not offer the chapter before', () => {
    open();
    mocked.wordOnLine.mockReturnValue(null);
    press({ key: 'ArrowUp', code: 'ArrowUp' });
    press({ key: 'ArrowUp', code: 'ArrowUp' });
    expect(mocked.crossFrom).not.toHaveBeenCalled();
    expect(defineWord).not.toHaveBeenCalled();
  });

  it('forgets the way back when a word is opened another way, as by a tap', () => {
    const elsewhere = wordSpan('luna');
    open();
    press({ key: 'n', code: 'KeyN' });
    pressed = elsewhere;
    mocked.wordBeside.mockClear();
    press({ key: 'p', code: 'KeyP' });
    expect(mocked.wordBeside).toHaveBeenLastCalledWith(elsewhere, -1, 'not-known');
  });

  it('goes the way of ← with A and of → with D, whichever way the text runs; with Shift they are not the arrows (Ane, 27 Dec)', () => {
    const goes = (key: string, dir: 1 | -1) => {
      press({ key, code: `Key${key.toUpperCase()}` });
      expect(mocked.wordBeside).toHaveBeenLastCalledWith(pressed, dir, 'not-known');
    };
    open();
    goes('d', 1);
    goes('a', -1);
    mocked.rtl.value = true;
    goes('a', 1);
    goes('d', -1);
    mocked.rtl.value = false;
    mocked.vertical.value = true;
    goes('a', 1);
    goes('d', -1);
    mocked.wordBeside.mockClear();
    press({ key: 'D', code: 'KeyD', shiftKey: true });
    expect(mocked.wordBeside).not.toHaveBeenCalled();
  });

  it('mirrors left and right in right-to-left text; in vertical text goes forward with left and down, back with right and up (V2)', () => {
    mocked.rtl.value = true;
    open();
    press({ key: 'ArrowLeft', code: 'ArrowLeft' });
    expect(mocked.wordBeside).toHaveBeenLastCalledWith(pressed, 1, 'not-known');
    press({ key: 'ArrowRight', code: 'ArrowRight' });
    expect(mocked.wordBeside).toHaveBeenLastCalledWith(pressed, -1, 'not-known');
    press({ key: 'ArrowDown', code: 'ArrowDown' });
    expect(mocked.wordOnLine).toHaveBeenLastCalledWith(pressed, 1, 'not-known', pressed);
    mocked.rtl.value = false;
    mocked.vertical.value = true;
    press({ key: 'ArrowDown', code: 'ArrowDown' });
    expect(mocked.wordBeside).toHaveBeenLastCalledWith(pressed, 1, 'not-known');
    press({ key: 'ArrowUp', code: 'ArrowUp' });
    expect(mocked.wordBeside).toHaveBeenLastCalledWith(pressed, -1, 'not-known');
    press({ key: 'ArrowLeft', code: 'ArrowLeft' });
    expect(mocked.wordBeside).toHaveBeenLastCalledWith(pressed, 1, 'not-known');
    press({ key: 'ArrowRight', code: 'ArrowRight' });
    expect(mocked.wordBeside).toHaveBeenLastCalledWith(pressed, -1, 'not-known');
    expect(definition.value).not.toBeNull();
  });

  it('goes into every word, known words too, with M (Ane, 18 Dec)', () => {
    open();
    press({ key: 'm', code: 'KeyM' });
    expect(stopAtKnown.value).toBe(true);
    press({ key: 'n', code: 'KeyN' });
    expect(mocked.wordBeside).toHaveBeenLastCalledWith(pressed, 1, 'every');
    press({ key: 'm', code: 'KeyM' });
    expect(stopAtKnown.value).toBe(false);
  });

  it('has ‹ and › in the panel for the previous and next word', () => {
    const popup = open();
    const button = (name: string) => within(popup).getByRole('button', { name });
    act(() => void fireEvent.click(button('Next word')));
    expect(mocked.wordBeside).toHaveBeenLastCalledWith(pressed, 1, 'not-known');
    act(() => void fireEvent.click(button('Previous word')));
    expect(mocked.wordBeside).toHaveBeenLastCalledWith(pressed, -1, 'not-known');
  });

  it('past the chapter\'s last word closes the panel and scrolls on to the chapter\'s end, without going into the next chapter', () => {
    mocked.wordBeside.mockReturnValue(null);
    open();
    press({ key: 'n', code: 'KeyN' });
    expect(definition.value).toBeNull();
    expect(mocked.scrollToEndAfter).toHaveBeenCalledWith(pressed);
    expect(mocked.crossFrom).not.toHaveBeenCalled();
  });

  it('says so at the start of the chapter, and Previous again goes back into the previous one', async () => {
    mocked.wordBeside.mockReturnValue(null);
    const popup = open();
    press({ key: 'p', code: 'KeyP' });
    expect(popup.querySelector('.word-panel-state')?.textContent).toBe('Start of this chapter');
    expect(mocked.crossFrom).not.toHaveBeenCalled();
    mocked.crossFrom.mockResolvedValueOnce({ span: next, label: 'Capítulo uno' });
    press({ key: 'ArrowLeft', code: 'ArrowLeft' });
    expect(mocked.crossFrom).toHaveBeenCalledWith(pressed, -1, 'not-known');
    await vi.waitFor(() => expect(defineWord).toHaveBeenCalledWith(next, 'step'));
  });

  it('a click forgets the waiting crossing', () => {
    mocked.wordBeside.mockReturnValue(null);
    const popup = open();
    press({ key: 'p', code: 'KeyP' });
    expect(popup.textContent).toContain('Start of this chapter');
    act(() => void fireEvent.click(popup));
    expect(popup.textContent).not.toContain('Start of this chapter');
    press({ key: 'p', code: 'KeyP' });
    expect(mocked.crossFrom).not.toHaveBeenCalled();
  });

  it('says when the book has no earlier word', async () => {
    mocked.wordBeside.mockReturnValue(null);
    const popup = open();
    press({ key: 'p', code: 'KeyP' });
    press({ key: 'p', code: 'KeyP' });
    await vi.waitFor(() => expect(popup.textContent).toContain('There are no more words to mark before this one in this book.'));
  });

  it('scrolls the line of a next word that is not on screen to the middle, and opens it at once without closing the definition (R9)', () => {
    mocked.wordBeside.mockReturnValue(next);
    next.scrollIntoView = vi.fn();
    open();
    const scroller = document.createElement('div');
    scroller.className = 'epub-scroller';
    next.replaceWith(scroller);
    scroller.append(next);
    next.getBoundingClientRect = () => new DOMRect(0, 900, 40, 20);
    press({ key: 'n', code: 'KeyN' });
    expect(next.scrollIntoView).toHaveBeenCalledWith({ block: 'center', inline: 'nearest', behavior: 'auto' });
    expect(defineWord).toHaveBeenCalledWith(next, 'step');
    expect(definition.value).not.toBeNull();
  });
});

describe('a name and a sentence in the word-by-word mode', () => {
  it('I ignores the word and moves on to the next word; the mode stays on', async () => {
    const { notForMe, setNotForMe } = await import('../src/vocab/not-for-me');
    const p = document.createElement('p');
    p.append(pressed, ' ', next);
    document.body.append(p);
    render(<DefinitionPopup />);
    rendered = true;
    act(() => {
      definition.value = { word: 'casa', anchor: new DOMRect(20, 100, 40, 20), result: { ok: true, entry }, context: { printed: 'casa', before: '', after: ' perro' } };
    });
    press({ key: 'i', code: 'KeyI' });
    expect([...notForMe('es')]).toEqual(['casa']);
    expect(mocked.wordBeside).toHaveBeenLastCalledWith(pressed, 1, 'not-known');
    expect(defineWord).toHaveBeenCalledWith(next, 'move-on');
    act(() => setNotForMe('es', ['casa'], false));
  });


  /** A paragraph of highlighted words; the pressed word is the one at `at`. */
  function paragraph(html: string, at: number): HTMLElement[] {
    const p = document.createElement('p');
    p.innerHTML = html;
    document.body.append(p);
    highlightWords(p, 'es', () => 0);
    const words = [...p.querySelectorAll<HTMLElement>('.hl-word')];
    pressed = words[at]!;
    return words;
  }

  it('S opens the whole sentence as a phrase, with its punctuation and opening quotes', () => {
    paragraph('Antes. «La casa roja, dijo.» Otra.', 2);
    open();
    press({ key: 's', code: 'KeyS' });
    expect(shownPhrase()?.text).toBe('«La casa roja, dijo.»');
    expect(shownPhrase()?.words.map((w) => w.textContent)).toEqual(['La', 'casa', 'roja', 'dijo']);
  });

  it('takes a sentence longer than 12 words whole, where a drag stops at 12', () => {
    const sentence = 'Uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince.';
    const words = paragraph(`${sentence} Otra.`, 0);
    open();
    press({ key: 's', code: 'KeyS' });
    expect(shownPhrase()?.words).toHaveLength(15);
    expect(shownPhrase()?.text).toBe(sentence);
    expect(shownPhrase()?.limit).toBeNull();
    // A selection made by extending is still cut at 12 words.
    act(() => void openPhrase(words[0]!, words[14]!));
    expect(shownPhrase()?.words).toHaveLength(12);
    expect(shownPhrase()?.limit).toBe('words');
  });

  it('takes a sentence of one word', () => {
    paragraph('Antes de todo. ¡Sí! Después.', 3);
    open();
    press({ key: 's', code: 'KeyS' });
    expect(shownPhrase()?.text).toBe('¡Sí!');
    expect(shownPhrase()?.words.map((w) => w.textContent)).toEqual(['Sí']);
  });

});

describe('the keys in help and in the popup', () => {
  it('say that a number alone moves on when "Go to the next word after marking" is on (promise E-034)', () => {
    const was = moveAfterMark.value;
    moveAfterMark.value = true;
    try {
      const rows = SHORTCUTS.filter((s) => s.section === 'In a definition').slice(0, 2).map((s) => s.help);
      expect(rows).toEqual(['Mark the word as unknown / learning / known, then go to the next word (unknown stays on it)', 'The same as the number alone']);
    } finally {
      moveAfterMark.value = was;
    }
  });

  it('are listed in the shortcut table under the mode, with digits for the configured levels', () => {
    const rows = SHORTCUTS.filter((s) => s.section === 'In a definition').map((s) => [s.label, s.help]);
    expect(rows).toEqual([
      ['1 / 2 / 3', 'Mark the word as unknown / learning / known'],
      ['Shift+1 / 2 / 3', 'Mark the word, then go to the next word'],
      ['Space', 'Mark with the same level as last time, then go to the next word'],
      // Next first, as the help says it: → in a left-to-right book (R23 youssef-7).
      ['→ ← / D A / N / P', 'Next or previous word'],
      ['↓ ↑', 'Word on the line below or above'],
      ['Shift+→ ←', 'Add the next or previous word, to make a phrase you can translate or save'],
      ['S', 'Select the whole sentence'],
      ['I', 'Ignore the word (for example a name), then go to the next word'],
      ['F', 'Fix the word: change where it starts and ends, or which word it is looked up as'],
      ['L', 'Listen to the word'],
      ['T', 'Translate the sentence'],
      ['W', 'Show the whole phrase, when the word is part of one'],
      ['+ / C', 'Add to your lists'],
      ['V', 'Open the word in Vocabulary'],
      ['Shift+letter', 'Use a letter from the General list while a word is open, for example Shift+T to open Contents'],
      ['M', 'Switch Next and Previous between every word and only Unknown and highlighted words'],
      ['Esc', 'Close the definition'],
    ]);
  });

  it('puts each level key on its button as a key chip, with no line of keys, and no levels to use for a name', () => {
    const popup = open();
    expect(popup.querySelector('.hl-popup-keys')).toBeNull();
    const chips = (root: Element) => [...root.querySelectorAll('kbd.key-chip')].map((k) => k.textContent);
    // Ignore beside the levels takes I (R18 Q7).
    expect(chips(popup.querySelector('.level-band')!)).toEqual(['1', '2', '3', 'I']);
    // ‹ and › name their keys in their tooltips, as the locked mockup draws them bare.
    expect(within(popup).getByRole('button', { name: 'Next word' }).getAttribute('aria-keyshortcuts')).toBe('N');
    cleanup();
    rendered = false;
    pressed.dataset.name = '';
    const name = open();
    // The level buttons are out of reach; the line in their place (and its Stop ignoring) is not.
    expect(name.querySelector('.word-panel-levels .level-band')?.closest('[inert]')).not.toBeNull();
  });
});

describe('a press that began before the popup', () => {
  it('does not work a control: lifting the finger of the long press that opened the popup over a level chooses nothing', async () => {
    const popup = open();
    const known = within(popup).getByRole('button', { name: /Known/ });
    // The release of a long press: a click inside the popup without a press there.
    act(() => void fireEvent.click(known, { detail: 1 }));
    await Promise.resolve();
    expect(mocked.setLevel).not.toHaveBeenCalled();
    // A tap that begins on the button works it.
    act(() => {
      fireEvent.pointerDown(known);
      fireEvent.click(known, { detail: 1 });
    });
    expect(mocked.setLevel).toHaveBeenCalledWith(pressed, 2);
  });
});
