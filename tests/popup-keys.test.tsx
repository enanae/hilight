import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineWord, reader } from '../src/app/actions';
import { DefinitionPopup } from '../src/app/components/DefinitionPopup';
import { handleKeydown, SHORTCUTS } from '../src/app/shortcuts';
import { definition, language, levels } from '../src/app/state';
import { DEFAULT_LEVELS, parseLevels } from '../src/levels/config';
import { vocabulary } from '../src/vocab/vocabulary';
import { moveAfterMark, stopAtKnown } from '../src/app/word-mode';
import { openPhrase, shownPhrase } from '../src/phrases/selection';
import { highlightWords } from '../src/reader/highlighter';

/** The span of the word whose popup is open, and the word after it in the book. */
let pressed: HTMLElement;
let next: HTMLElement;

vi.mock('../src/app/actions', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/app/actions')>();
  const { signal } = await import('@preact/signals');
  const { vocabulary: vocab } = await import('../src/vocab/vocabulary');
  const { language: lang } = await import('../src/app/state');
  return {
    ...actual,
    pressedWordSpan: () => pressed,
    pressedWordRect: () => null,
    pressedWordScroller: () => null,
    scrollerOf: () => null,
    wordPieces: (span: HTMLElement) => [span],
    defineWord: vi.fn(),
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
      firstStop: vi.fn(),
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
  mocked.wordBeside.mockReturnValue({ span: next, onScreen: true });
  mocked.wordOnLine.mockReturnValue({ span: next, onScreen: true });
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

  it('works with focus inside the popup too, and leaves Num Lock off and Ctrl or Cmd alone', () => {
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
    await vi.waitFor(() => expect(defineWord).toHaveBeenCalledWith(next));
    expect(mocked.wordBeside).toHaveBeenCalledWith(pressed, 1, false);
    press({ key: '§', code: 'Digit3', shiftKey: true });
    expect(mocked.setLevel).toHaveBeenLastCalledWith(pressed, 2);
    await vi.waitFor(() => expect(defineWord).toHaveBeenCalledTimes(2));
  });

  it('a plain digit moves on too with the setting "move on after marking"', async () => {
    moveAfterMark.value = true;
    open();
    press({ key: '2', code: 'Digit2' });
    await vi.waitFor(() => expect(defineWord).toHaveBeenCalledWith(next));
  });

  it('Unknown stays on the word with the setting, as a correction (owner, 2026-12-01)', async () => {
    moveAfterMark.value = true;
    open();
    press({ key: '1', code: 'Digit1' });
    expect(mocked.setLevel).toHaveBeenLastCalledWith(pressed, 0);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(defineWord).not.toHaveBeenCalledWith(next);
  });

  it('Space gives the last level again and moves on', async () => {
    open();
    press({ key: '2', code: 'Digit2' });
    press({ key: ' ', code: 'Space' });
    expect(mocked.setLevel).toHaveBeenCalledTimes(2);
    expect(mocked.setLevel).toHaveBeenLastCalledWith(pressed, 1);
    await vi.waitFor(() => expect(defineWord).toHaveBeenCalledWith(next));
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

describe('moving in the word-by-word mode', () => {
  it('opens the next word with N or the forward arrow, and the previous with P or the back arrow; down and up change line', () => {
    open();
    press({ key: 'n', code: 'KeyN' });
    expect(mocked.wordBeside).toHaveBeenLastCalledWith(pressed, 1, false);
    expect(defineWord).toHaveBeenLastCalledWith(next);
    press({ key: 'ArrowRight', code: 'ArrowRight' });
    expect(mocked.wordBeside).toHaveBeenLastCalledWith(pressed, 1, false);
    press({ key: 'p', code: 'KeyP' });
    expect(mocked.wordBeside).toHaveBeenLastCalledWith(pressed, -1, false);
    press({ key: 'ArrowLeft', code: 'ArrowLeft' });
    expect(mocked.wordBeside).toHaveBeenLastCalledWith(pressed, -1, false);
    press({ key: 'ArrowDown', code: 'ArrowDown' });
    expect(mocked.wordOnLine).toHaveBeenLastCalledWith(pressed, 1, false);
    press({ key: 'ArrowUp', code: 'ArrowUp' });
    expect(mocked.wordOnLine).toHaveBeenLastCalledWith(pressed, -1, false);
    expect(defineWord).toHaveBeenCalledTimes(6);
    expect(definition.value).not.toBeNull();
  });

  it('goes back with Previous to the word just left, whatever its level, though Next passed over known words (E10)', () => {
    const casa = pressed;
    const after = wordSpan('tarde');
    open();
    // Next passes over a known word: the reader finds "tarde", beyond it.
    mocked.wordBeside.mockReturnValue({ span: after, onScreen: true });
    press({ key: 'n', code: 'KeyN' });
    expect(defineWord).toHaveBeenLastCalledWith(after);
    pressed = after;
    mocked.wordBeside.mockClear();
    press({ key: 'p', code: 'KeyP' });
    expect(defineWord).toHaveBeenLastCalledWith(casa);
    expect(mocked.wordBeside).not.toHaveBeenCalled();
  });

  it('walks back several steps, and steps back along the text once the trail runs out', () => {
    const casa = pressed;
    const third = wordSpan('tarde');
    open();
    press({ key: 'n', code: 'KeyN' });
    pressed = next;
    mocked.wordBeside.mockReturnValue({ span: third, onScreen: true });
    press({ key: 'n', code: 'KeyN' });
    pressed = third;
    press({ key: 'p', code: 'KeyP' });
    expect(defineWord).toHaveBeenLastCalledWith(next);
    pressed = next;
    press({ key: 'p', code: 'KeyP' });
    expect(defineWord).toHaveBeenLastCalledWith(casa);
    pressed = casa;
    mocked.wordBeside.mockClear();
    press({ key: 'p', code: 'KeyP' });
    expect(mocked.wordBeside).toHaveBeenLastCalledWith(casa, -1, false);
  });

  it('forgets the way back when a word is opened another way, as by a tap', () => {
    const elsewhere = wordSpan('luna');
    open();
    press({ key: 'n', code: 'KeyN' });
    pressed = elsewhere;
    mocked.wordBeside.mockClear();
    press({ key: 'p', code: 'KeyP' });
    expect(mocked.wordBeside).toHaveBeenLastCalledWith(elsewhere, -1, false);
  });

  it('mirrors left and right in right-to-left text; in vertical text goes along the column with down and up, and between columns with left and right', () => {
    mocked.rtl.value = true;
    open();
    press({ key: 'ArrowLeft', code: 'ArrowLeft' });
    expect(mocked.wordBeside).toHaveBeenLastCalledWith(pressed, 1, false);
    press({ key: 'ArrowRight', code: 'ArrowRight' });
    expect(mocked.wordBeside).toHaveBeenLastCalledWith(pressed, -1, false);
    press({ key: 'ArrowDown', code: 'ArrowDown' });
    expect(mocked.wordOnLine).toHaveBeenLastCalledWith(pressed, 1, false);
    mocked.rtl.value = false;
    mocked.vertical.value = true;
    press({ key: 'ArrowDown', code: 'ArrowDown' });
    expect(mocked.wordBeside).toHaveBeenLastCalledWith(pressed, 1, false);
    press({ key: 'ArrowUp', code: 'ArrowUp' });
    expect(mocked.wordBeside).toHaveBeenLastCalledWith(pressed, -1, false);
    press({ key: 'ArrowLeft', code: 'ArrowLeft' });
    expect(mocked.wordOnLine).toHaveBeenLastCalledWith(pressed, 1, false);
    press({ key: 'ArrowRight', code: 'ArrowRight' });
    expect(mocked.wordOnLine).toHaveBeenLastCalledWith(pressed, -1, false);
    expect(definition.value).not.toBeNull();
  });

  it('stops on known words too with A, or the "Stop at known words too" row of the menu, which says whether it is on', () => {
    const popup = open();
    press({ key: 'a', code: 'KeyA' });
    expect(stopAtKnown.value).toBe(true);
    press({ key: 'n', code: 'KeyN' });
    expect(mocked.wordBeside).toHaveBeenLastCalledWith(pressed, 1, true);
    act(() => void fireEvent.click(within(popup).getByRole('button', { name: 'More' })));
    const all = within(popup).getByRole('menuitemcheckbox', { name: /Stop at known words too/ });
    expect(all.getAttribute('aria-checked')).toBe('true');
    expect(all.textContent).toBe('Stop at known words tooOnA');
    act(() => void fireEvent.click(all));
    expect(stopAtKnown.value).toBe(false);
  });

  it('has Previous and Next buttons in the popup', () => {
    const popup = open();
    const button = (text: string) => [...popup.querySelectorAll('button')].find((b) => b.textContent?.includes(text))!;
    act(() => void fireEvent.click(button('Next')));
    expect(mocked.wordBeside).toHaveBeenLastCalledWith(pressed, 1, false);
    act(() => void fireEvent.click(button('Previous')));
    expect(mocked.wordBeside).toHaveBeenLastCalledWith(pressed, -1, false);
  });

  it('says so at the end of the chapter, and the same direction again goes on into the next one', async () => {
    mocked.wordBeside.mockReturnValue(null);
    const popup = open();
    press({ key: 'n', code: 'KeyN' });
    expect(popup.textContent).toContain('End of this chapter. Press Next again to go to the next chapter.');
    expect(mocked.crossFrom).not.toHaveBeenCalled();
    expect(definition.value?.word).toBe('casa');
    mocked.crossFrom.mockResolvedValueOnce({ span: next, label: 'Capítulo dos' });
    // Another key that goes forward is the same direction.
    press({ key: 'ArrowRight', code: 'ArrowRight' });
    expect(mocked.crossFrom).toHaveBeenCalledWith(pressed, 1, false);
    await vi.waitFor(() => expect(defineWord).toHaveBeenCalledWith(next));
  });

  it('a press the other way, or a click, forgets the waiting crossing', () => {
    mocked.wordBeside.mockReturnValue(null);
    const popup = open();
    press({ key: 'n', code: 'KeyN' });
    press({ key: 'p', code: 'KeyP' });
    expect(popup.textContent).toContain('Start of this chapter.');
    act(() => void fireEvent.click(popup));
    expect(popup.textContent).not.toContain('Press again');
    press({ key: 'n', code: 'KeyN' });
    expect(mocked.crossFrom).not.toHaveBeenCalled();
  });

  it('says when the book has no next word', async () => {
    mocked.wordBeside.mockReturnValue(null);
    const popup = open();
    press({ key: 'n', code: 'KeyN' });
    press({ key: 'n', code: 'KeyN' });
    await vi.waitFor(() => expect(popup.textContent).toContain('This is the last word in this book.'));
  });

  it('scrolls a next word that is not on screen into view by the least amount, and opens it at once without closing the definition (R9)', () => {
    mocked.wordBeside.mockReturnValue({ span: next, onScreen: false });
    next.scrollIntoView = vi.fn();
    open();
    press({ key: 'n', code: 'KeyN' });
    expect(next.scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest', behavior: 'auto' });
    expect(defineWord).toHaveBeenCalledWith(next);
    expect(definition.value).not.toBeNull();
  });
});

describe('a name and a sentence in the word-by-word mode', () => {
  it('I sets the word aside as a name and moves on to the next word; the mode stays on', async () => {
    const { corrections } = await import('../src/app/corrections');
    const p = document.createElement('p');
    p.append(pressed, ' ', next);
    document.body.append(p);
    render(<DefinitionPopup />);
    rendered = true;
    act(() => {
      definition.value = { word: 'casa', anchor: new DOMRect(20, 100, 40, 20), result: { ok: true, entry }, context: { printed: 'casa', before: '', after: ' perro' } };
    });
    press({ key: 'i', code: 'KeyI' });
    expect(corrections.value.es?.names).toEqual(['casa']);
    expect(mocked.wordBeside).toHaveBeenLastCalledWith(pressed, 1, false);
    expect(defineWord).toHaveBeenCalledWith(next);
    act(() => void (corrections.value = {}));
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

  it('offers the whole sentence as the menu row "Whole sentence", for touch', () => {
    paragraph('La casa roja. Otra.', 1);
    const popup = open();
    act(() => void fireEvent.click(within(popup).getByRole('button', { name: 'More' })));
    const row = within(popup).getByRole('menuitem', { name: 'Translate sentence' });
    expect(row.getAttribute('aria-keyshortcuts')).toBe('S');
    act(() => void fireEvent.click(row));
    expect(shownPhrase()?.text).toBe('La casa roja.');
    expect(definition.value).toBeNull();
  });
});

describe('the keys in help and in the popup', () => {
  it('are listed in the shortcut table under the mode, with digits for the configured levels', () => {
    const rows = SHORTCUTS.filter((s) => s.section === 'In a definition').map((s) => [s.label, s.help]);
    expect(rows).toEqual([
      ['1 / 2 / 3', 'Mark word as unknown / learning / known'],
      ['Shift+1 / 2 / 3', 'Mark word, then go to the next word'],
      ['Space', 'Mark with the same level as last time, then go to the next word'],
      ['← → / N / P', 'Next / previous word'],
      ['↑ ↓', 'Word on the line below / above'],
      ['Shift+← →', 'Add the next / previous word, to translate a phrase'],
      ['S', 'Select the whole sentence'],
      ['I', 'This is a name (then the next word)'],
      ['A', 'Include or skip known words'],
      ['Esc', 'Close the definition'],
    ]);
  });

  it('puts each key on its control as a key chip, with no line of keys, and no digits for a name', () => {
    const popup = open();
    expect(popup.querySelector('.hl-popup-keys')).toBeNull();
    const chips = (root: Element) => [...root.querySelectorAll('kbd.key-chip')].map((k) => k.textContent);
    expect(chips(popup.querySelector('.hl-popup-status')!)).toEqual(['1', '2', '3']);
    expect(chips(popup.querySelector('.hl-popup-moves')!)).toEqual(['P', 'N']);
    act(() => void fireEvent.click(within(popup).getByRole('button', { name: 'More' })));
    expect(chips(within(popup).getByRole('menu'))).toEqual(['S', 'A']);
    cleanup();
    rendered = false;
    pressed.dataset.name = '';
    const name = open();
    expect(name.querySelector('.hl-popup-status')).toBeNull();
    expect(chips(name.querySelector('.hl-popup-moves')!)).toEqual(['P', 'N']);
  });
});

/** The rows of the popup's open menu, plain and setting rows alike. */
const menuRows = (popup: HTMLElement) => [...popup.querySelectorAll<HTMLElement>('[role^="menuitem"]')];

describe("the popup's menu", () => {
  it('opens from the keyboard on its first row, moves with the arrows without stepping to another word, and Escape closes it before the popup', () => {
    const popup = open();
    const button = within(popup).getByRole('button', { name: 'More' });
    expect(button.getAttribute('aria-haspopup')).toBe('menu');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    button.focus();
    // Enter on a button is a click without a pointer (detail 0).
    act(() => void fireEvent.click(button, { detail: 0 }));
    expect(button.getAttribute('aria-expanded')).toBe('true');
    const rows = menuRows(popup);
    expect(rows.map((r) => r.textContent)).toEqual(['Translate sentenceS', 'Stop at known words tooOffA']);
    expect(document.activeElement).toBe(rows[0]);
    press({ key: 'ArrowDown', code: 'ArrowDown' }, rows[0]);
    expect(document.activeElement).toBe(rows[1]);
    press({ key: 'ArrowDown', code: 'ArrowDown' }, rows[1]);
    expect(document.activeElement).toBe(rows[0]);
    press({ key: 'ArrowUp', code: 'ArrowUp' }, rows[0]);
    expect(document.activeElement).toBe(rows[1]);
    expect(mocked.wordBeside).not.toHaveBeenCalled();
    expect(mocked.wordOnLine).not.toHaveBeenCalled();
    press({ key: 'Escape', code: 'Escape' }, rows[1]);
    expect(within(popup).queryByRole('menu')).toBeNull();
    expect(definition.value).not.toBeNull();
    expect(document.activeElement).toBe(button);
    press({ key: 'Escape', code: 'Escape' }, button);
    expect(definition.value).toBeNull();
  });

  it('opens with the down arrow on its button, and closes on Tab back to the button', () => {
    const popup = open();
    const button = within(popup).getByRole('button', { name: 'More' });
    press({ key: 'ArrowDown', code: 'ArrowDown' }, button);
    const rows = menuRows(popup);
    expect(document.activeElement).toBe(rows[0]);
    expect(mocked.wordOnLine).not.toHaveBeenCalled();
    press({ key: 'Tab', code: 'Tab' }, rows[0]);
    expect(within(popup).queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it('opened by a pointer, closes on Escape from the page or a press outside it, and the popup stays', () => {
    const popup = open();
    const button = within(popup).getByRole('button', { name: 'More' });
    const tap = () =>
      act(() => {
        fireEvent.pointerDown(button);
        fireEvent.click(button, { detail: 1 });
      });
    tap();
    expect(within(popup).getByRole('menu')).toBeTruthy();
    expect(document.activeElement).not.toBe(menuRows(popup)[0]);
    press({ key: 'Escape', code: 'Escape' });
    expect(within(popup).queryByRole('menu')).toBeNull();
    expect(definition.value).not.toBeNull();
    tap();
    act(() => void fireEvent.pointerDown(popup.querySelector('.hl-popup-body')!));
    expect(within(popup).queryByRole('menu')).toBeNull();
    expect(definition.value).not.toBeNull();
  });

  it('keeps the letter keys working while it is open: S takes the sentence', () => {
    const p = document.createElement('p');
    p.innerHTML = 'La casa roja.';
    document.body.append(p);
    highlightWords(p, 'es', () => 0);
    pressed = p.querySelectorAll<HTMLElement>('.hl-word')[1]!;
    const popup = open();
    act(() => void fireEvent.click(within(popup).getByRole('button', { name: 'More' }), { detail: 0 }));
    press({ key: 's', code: 'KeyS' }, menuRows(popup)[0]!);
    expect(shownPhrase()?.text).toBe('La casa roja.');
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
