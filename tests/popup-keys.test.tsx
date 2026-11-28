import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineWord, reader } from '../src/app/actions';
import { DefinitionPopup } from '../src/app/components/DefinitionPopup';
import { handleKeydown, SHORTCUTS } from '../src/app/shortcuts';
import { definition, language, levels } from '../src/app/state';
import { DEFAULT_LEVELS, parseLevels } from '../src/levels/config';
import { vocabulary } from '../src/vocab/vocabulary';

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
      setLevel: vi.fn(async (span: HTMLElement, level: number) => void (await vocab.set(lang.value, [{ word: span.dataset.word!, level: level as 0 }]))),
      wordBeside: vi.fn(),
    },
  };
});

const mocked = reader as unknown as {
  rtl: { value: boolean };
  vertical: { value: boolean };
  setLevel: ReturnType<typeof vi.fn>;
  wordBeside: ReturnType<typeof vi.fn>;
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
  await vocabulary.load('es');
  await vocabulary.set('es', [{ word: 'casa', level: 0 }]);
  pressed = wordSpan('casa');
  next = wordSpan('perro');
  mocked.wordBeside.mockReturnValue({ span: next, onScreen: true });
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

describe('a level digit in the definition popup', () => {
  it("sets the word's level as the status buttons do and closes the popup, with three levels", async () => {
    open();
    press({ key: '2', code: 'Digit2' });
    expect(mocked.setLevel).toHaveBeenCalledWith(pressed, 1);
    expect(definition.value).toBeNull();
    await vi.waitFor(() => expect(vocabulary.level('es', 'casa')).toBe(1));

    open();
    press({ key: '3', code: 'Digit3' });
    expect(mocked.setLevel).toHaveBeenLastCalledWith(pressed, 2);
    // No fourth level: the key does nothing, and the popup stays.
    open();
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
    open();
    press({ key: '5', code: 'Digit5' });
    expect(mocked.setLevel).toHaveBeenLastCalledWith(pressed, 2);
    open();
    press({ key: '3', code: 'Numpad3' });
    expect(mocked.setLevel).toHaveBeenLastCalledWith(pressed, 3);
  });

  it('works with focus inside the popup too, and leaves Num Lock off and Ctrl or Cmd alone', () => {
    const popup = open();
    press({ key: 'End', code: 'Numpad1' }, popup);
    press({ key: '1', code: 'Digit1', metaKey: true }, popup);
    expect(mocked.setLevel).not.toHaveBeenCalled();
    open();
    press({ key: '1', code: 'Digit1' }, screen.getByRole('dialog'));
    expect(mocked.setLevel).toHaveBeenCalledWith(pressed, 0);
    expect(definition.value).toBeNull();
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

  it('Escape closes the popup without marking', () => {
    open();
    press({ key: 'Escape', code: 'Escape' });
    expect(definition.value).toBeNull();
    expect(mocked.setLevel).not.toHaveBeenCalled();
  });
});

describe('the next and previous word from the definition popup', () => {
  it('opens the next word with N or the forward arrow, and the previous with P or the back arrow, starting from the popup word', () => {
    open();
    press({ key: 'n', code: 'KeyN' });
    expect(mocked.wordBeside).toHaveBeenLastCalledWith(pressed, 1);
    expect(defineWord).toHaveBeenLastCalledWith(next);
    press({ key: 'ArrowRight', code: 'ArrowRight' });
    expect(mocked.wordBeside).toHaveBeenLastCalledWith(pressed, 1);
    press({ key: 'p', code: 'KeyP' });
    expect(mocked.wordBeside).toHaveBeenLastCalledWith(pressed, -1);
    press({ key: 'ArrowLeft', code: 'ArrowLeft' });
    expect(mocked.wordBeside).toHaveBeenLastCalledWith(pressed, -1);
    expect(defineWord).toHaveBeenCalledTimes(4);
    // Up and down are not the popup's in horizontal text: they close it, as before.
    press({ key: 'ArrowDown', code: 'ArrowDown' });
    expect(mocked.wordBeside).toHaveBeenCalledTimes(4);
    expect(definition.value).toBeNull();
  });

  it('mirrors the arrows in right-to-left text, and goes along the column with up and down in vertical text', () => {
    mocked.rtl.value = true;
    open();
    press({ key: 'ArrowLeft', code: 'ArrowLeft' });
    expect(mocked.wordBeside).toHaveBeenLastCalledWith(pressed, 1);
    press({ key: 'ArrowRight', code: 'ArrowRight' });
    expect(mocked.wordBeside).toHaveBeenLastCalledWith(pressed, -1);
    mocked.rtl.value = false;
    mocked.vertical.value = true;
    press({ key: 'ArrowLeft', code: 'ArrowLeft' });
    expect(mocked.wordBeside).toHaveBeenLastCalledWith(pressed, 1);
    press({ key: 'ArrowDown', code: 'ArrowDown' });
    expect(mocked.wordBeside).toHaveBeenLastCalledWith(pressed, 1);
    press({ key: 'ArrowUp', code: 'ArrowUp' });
    expect(mocked.wordBeside).toHaveBeenLastCalledWith(pressed, -1);
    press({ key: 'ArrowRight', code: 'ArrowRight' });
    expect(mocked.wordBeside).toHaveBeenLastCalledWith(pressed, -1);
    expect(definition.value).not.toBeNull();
  });

  it('says so at the end of the chapter and stays on the word', () => {
    mocked.wordBeside.mockReturnValue(null);
    const popup = open();
    press({ key: 'n', code: 'KeyN' });
    expect(popup.textContent).toContain('No next word in this chapter.');
    press({ key: 'p', code: 'KeyP' });
    expect(popup.textContent).toContain('No previous word in this chapter.');
    expect(defineWord).not.toHaveBeenCalled();
    expect(definition.value?.word).toBe('casa');
  });

  it('Shift with a digit marks the word, then opens the next, whatever the layout puts on the key', async () => {
    open();
    // A US keyboard sends "@" for Shift+2, a German one '"': the key's place decides.
    press({ key: '@', code: 'Digit2', shiftKey: true });
    expect(mocked.setLevel).toHaveBeenCalledWith(pressed, 1);
    // The step waits for the level to be stored.
    await vi.waitFor(() => expect(defineWord).toHaveBeenCalledWith(next));
    expect(mocked.wordBeside).toHaveBeenCalledWith(pressed, 1);
    press({ key: '§', code: 'Digit3', shiftKey: true });
    expect(mocked.setLevel).toHaveBeenLastCalledWith(pressed, 2);
    await vi.waitFor(() => expect(defineWord).toHaveBeenCalledTimes(2));
  });
});

describe('a next word that is not on screen', () => {
  beforeEach(() => {
    mocked.wordBeside.mockReturnValue({ span: next, onScreen: false });
    next.scrollIntoView = vi.fn();
  });

  it('is not scrolled to on the first press: the popup says where it is, and the same key again goes there', async () => {
    const popup = open();
    press({ key: 'n', code: 'KeyN' });
    expect(next.scrollIntoView).not.toHaveBeenCalled();
    expect(defineWord).not.toHaveBeenCalled();
    expect(popup.textContent).toContain('The next word is further down. Press again to go there.');
    press({ key: 'n', code: 'KeyN' });
    expect(next.scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({ block: 'center' }));
    // The old popup closes while the page moves; the next word's opens once it has stopped.
    expect(definition.value).toBeNull();
    await vi.waitFor(() => expect(defineWord).toHaveBeenCalledWith(next));
  });

  it('says further up for the previous word, and further left in vertical text', () => {
    const popup = open();
    press({ key: 'p', code: 'KeyP' });
    expect(popup.textContent).toContain('The previous word is further up. Press again to go there.');
    mocked.vertical.value = true;
    press({ key: 'n', code: 'KeyN' });
    expect(popup.textContent).toContain('The next word is further left. Press again to go there.');
  });

  it('forgets the waiting step on any other key or a click', () => {
    const popup = open();
    press({ key: 'n', code: 'KeyN' });
    // Another key that also goes forward is a first press of its own.
    press({ key: 'ArrowRight', code: 'ArrowRight' });
    press({ key: 'n', code: 'KeyN' });
    expect(next.scrollIntoView).not.toHaveBeenCalled();
    act(() => void fireEvent.click(popup));
    expect(popup.textContent).not.toContain('Press again');
    press({ key: 'n', code: 'KeyN' });
    expect(next.scrollIntoView).not.toHaveBeenCalled();
    expect(popup.textContent).toContain('Press again');
  });

  it('Shift with a digit marks at once and goes on the second press without marking again', () => {
    open();
    press({ key: '!', code: 'Digit1', shiftKey: true });
    return vi.waitFor(() => expect(screen.getByRole('dialog').textContent).toContain('Press again')).then(() => {
      press({ key: '!', code: 'Digit1', shiftKey: true });
      expect(mocked.setLevel).toHaveBeenCalledTimes(1);
      expect(next.scrollIntoView).toHaveBeenCalled();
    });
  });
});

describe('the popup keys in help and in the popup', () => {
  it('are listed in the shortcut table under Definition, with digits for the configured levels', () => {
    const rows = SHORTCUTS.filter((s) => s.section === 'Definition').map((s) => [s.label, s.help]);
    expect(rows).toEqual([
      ['1 / 2 / 3', 'Mark word as unknown / learning / known and close'],
      ['← → / N / P', 'Definition of the next / previous word'],
      ['Shift+1 / 2 / 3', 'Mark word, then the next word'],
      ['Shift+← →', 'Add the next / previous word, to translate a phrase'],
      ['Esc', 'Close the definition'],
    ]);
  });

  it('shows a line of key chips, without the digits for a name', () => {
    const popup = open();
    expect(popup.querySelector('.hl-popup-keys')?.textContent).toBe('1–3 mark · N next · P previous');
    cleanup();
    rendered = false;
    pressed.dataset.name = '';
    expect(open().querySelector('.hl-popup-keys')?.textContent).toBe('N next · P previous');
  });
});
