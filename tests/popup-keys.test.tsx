import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineWord, reader } from '../src/app/actions';
import { DefinitionPopup } from '../src/app/components/DefinitionPopup';
import { handleKeydown, SHORTCUTS } from '../src/app/shortcuts';
import { definition, language, levels } from '../src/app/state';
import { DEFAULT_LEVELS, parseLevels } from '../src/levels/config';
import { vocabulary } from '../src/vocab/vocabulary';
import { moveAfterMark, stopAtKnown } from '../src/app/word-mode';
import { shownPhrase } from '../src/phrases/selection';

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
    press({ key: '1', code: 'Digit1' });
    await vi.waitFor(() => expect(defineWord).toHaveBeenCalledWith(next));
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

  it('stops on known words too with A, or the "All words" button', () => {
    const popup = open();
    press({ key: 'a', code: 'KeyA' });
    expect(stopAtKnown.value).toBe(true);
    press({ key: 'n', code: 'KeyN' });
    expect(mocked.wordBeside).toHaveBeenLastCalledWith(pressed, 1, true);
    const all = [...popup.querySelectorAll('button')].find((b) => b.textContent === 'All words')!;
    expect(all.getAttribute('aria-pressed')).toBe('true');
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
    expect(popup.textContent).toContain('End of this chapter. Press again to go on to the next chapter.');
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
    await vi.waitFor(() => expect(popup.textContent).toContain('No next word in this book.'));
  });

  it('scrolls a next word that is not on screen into view at once, then opens it', async () => {
    mocked.wordBeside.mockReturnValue({ span: next, onScreen: false });
    next.scrollIntoView = vi.fn();
    open();
    press({ key: 'n', code: 'KeyN' });
    expect(next.scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({ block: 'center' }));
    await vi.waitFor(() => expect(defineWord).toHaveBeenCalledWith(next));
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


  it('S opens the sentence as a phrase', () => {
    const p = document.createElement('p');
    p.innerHTML = '<span class="hl-word" data-word="la">La</span> <span class="hl-word" data-word="casa">casa</span> <span class="hl-word" data-word="roja">roja</span>. <span class="hl-word" data-word="otra">Otra</span>.';
    document.body.append(p);
    pressed = p.querySelectorAll<HTMLElement>('.hl-word')[1]!;
    open();
    press({ key: 's', code: 'KeyS' });
    expect(shownPhrase()?.text).toBe('La casa roja');
  });
});

describe('the keys in help and in the popup', () => {
  it('are listed in the shortcut table under the mode, with digits for the configured levels', () => {
    const rows = SHORTCUTS.filter((s) => s.section === 'Word by word').map((s) => [s.label, s.help]);
    expect(rows).toEqual([
      ['1 / 2 / 3', 'Mark word as unknown / learning / known'],
      ['Shift+1 / 2 / 3', 'Mark word, then go to the next word'],
      ['Space', 'Mark with the same level as last time, then go to the next word'],
      ['← → / N / P', 'Next / previous word'],
      ['↑ ↓', 'Word on the line below / above'],
      ['Shift+← →', 'Add the next / previous word, to translate a phrase'],
      ['S', 'Select the whole sentence'],
      ['I', 'This is a name (then the next word)'],
      ['A', 'Stop on every word, or skip known words'],
      ['Esc', 'Stop going word by word'],
    ]);
  });

  it('shows a line of key chips, without the digits for a name', () => {
    const popup = open();
    expect(popup.querySelector('.hl-popup-keys')?.textContent).toBe('1–3 mark (with Shift: and next) · Space same again · N next · P previous · I name · S sentence');
    cleanup();
    rendered = false;
    pressed.dataset.name = '';
    expect(open().querySelector('.hl-popup-keys')?.textContent).toBe('N next · P previous · I name · S sentence');
  });
});
