import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reader } from '../src/app/actions';
import { DefinitionPopup } from '../src/app/components/DefinitionPopup';
import { handleKeydown } from '../src/app/shortcuts';
import { definition, language } from '../src/app/state';
import { vocabulary } from '../src/vocab/vocabulary';
import { unknownChoice } from '../src/app/unknown-choice';
import { moveAfterMark } from '../src/app/word-mode';

/** The span of the word whose popup is open, as the page has it. */
let pressed: HTMLElement | null = null;

vi.mock('../src/app/actions', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/app/actions')>();
  const { vocabulary: vocab } = await import('../src/vocab/vocabulary');
  const { language: lang } = await import('../src/app/state');
  return {
    ...actual,
    pressedWordSpan: () => pressed,
    pressedWordRect: () => null,
    pressedWordScroller: () => null,
    // The reader's own setLevel, which a tap uses, stores the level in the vocabulary.
    reader: { ...actual.reader, setLevel: vi.fn(async (span: HTMLElement, level: 0 | 1 | 2) => void (await vocab.set(lang.value, [{ word: span.dataset.word!, level }]))) },
  };
});

const entry = { word: 'casa', phonetic: '', definitions: [{ partOfSpeech: 'Noun', text: 'house' }] };

function open() {
  render(<DefinitionPopup />);
  act(() => {
    definition.value = { word: 'casa', anchor: new DOMRect(20, 100, 40, 20), result: { ok: true, entry } };
  });
  return screen.getByRole('dialog');
}

beforeEach(async () => {
  language.value = 'es';
  await vocabulary.load('es');
  await vocabulary.set('es', [{ word: 'casa', level: 0 }]);
  pressed = Object.assign(document.createElement('span'), { className: 'hl-word' });
  pressed.dataset.word = 'casa';
  document.body.append(pressed);
  document.addEventListener('keydown', handleKeydown);
});

afterEach(() => {
  document.removeEventListener('keydown', handleKeydown);
  cleanup();
  act(() => void (definition.value = null));
  pressed?.remove();
  vi.clearAllMocks();
});

describe("the popup's status control", () => {
  it("shows the word's status between the definition and Fix this word, and sets another without closing", async () => {
    const popup = open();
    const group = within(popup).getByRole('group', { name: 'Word status' });
    const text = popup.textContent ?? '';
    expect(text.indexOf('house')).toBeLessThan(text.indexOf('Unknown'));
    expect(within(group).getByRole('button', { name: 'Unknown' }).getAttribute('aria-current')).toBe('true');

    await act(async () => void fireEvent.click(within(group).getByRole('button', { name: 'Learning' })));
    expect(reader.setLevel).toHaveBeenCalledWith(pressed, 1);
    expect(vocabulary.level('es', 'casa')).toBe(1);
    expect(definition.value).not.toBeNull();
    // The control is drawn again once the vocabulary has stored the change and told its listeners.
    await vi.waitFor(() => expect(within(group).getByRole('button', { name: 'Learning' }).classList.contains('current')).toBe(true));
    expect(within(group).getByRole('button', { name: 'Unknown' }).hasAttribute('aria-current')).toBe(false);
  });

  it('works from the keyboard: Enter on a status sets it and the popup stays open', async () => {
    const popup = open();
    const known = within(popup).getByRole('button', { name: 'Known' });
    known.focus();
    fireEvent.keyDown(known, { key: 'Enter' });
    await act(async () => void fireEvent.click(known));
    expect(vocabulary.level('es', 'casa')).toBe(2);
    expect(definition.value).not.toBeNull();
  });

  it('is absent for a name and for a grammar word', () => {
    pressed!.dataset.name = '';
    const popup = open();
    expect(within(popup).queryByRole('group', { name: 'Word status' })).toBeNull();
    cleanup();
    delete pressed!.dataset.name;
    pressed!.dataset.grammar = '';
    expect(within(open()).queryByRole('group', { name: 'Word status' })).toBeNull();
  });
});

describe("the sheet's handle", () => {
  let width: number;
  beforeEach(() => {
    width = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 375 });
  });
  afterEach(() => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
  });

  it('is a button that switches between the two heights on a tap, and with the arrow keys', () => {
    const popup = open();
    const handle = within(popup).getByRole('button', { name: 'Expand definition' });
    expect(handle.getAttribute('aria-expanded')).toBe('false');
    // At the default height a word's sheet has a height of its own, not its content's (jsdom measures nothing: the body's room alone, 96 px).
    const rest = popup.style.height;
    expect(rest).toBe('96px');

    act(() => void fireEvent.click(handle));
    expect(handle.getAttribute('aria-expanded')).toBe('true');
    // jsdom's window is 768 px high: up to 90 % of it, 691 px, and 8 px less than the room, 760 px.
    expect(popup.style.height).toBe(`${0.9 * 768}px`);

    act(() => void fireEvent.click(handle));
    expect(handle.getAttribute('aria-expanded')).toBe('false');
    expect(popup.style.height).toBe(rest);

    act(() => void fireEvent.keyDown(handle, { key: 'ArrowUp' }));
    expect(handle.getAttribute('aria-expanded')).toBe('true');
    act(() => void fireEvent.keyDown(handle, { key: 'ArrowDown' }));
    expect(handle.getAttribute('aria-expanded')).toBe('false');
    // The arrow keys did not close the popup; Escape still does.
    expect(definition.value).not.toBeNull();
    act(() => void fireEvent.keyDown(handle, { key: 'Escape' }));
    expect(definition.value).toBeNull();
  });

  it('is not on the card of a wider screen', () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 });
    expect(within(open()).queryByRole('button', { name: 'Expand definition' })).toBeNull();
  });
});

describe('the status control without an Unknown button (launch plan B11, "Tap level again")', () => {
  beforeEach(() => void (unknownChoice.value = 'again'));
  afterEach(() => {
    unknownChoice.value = 'button';
    moveAfterMark.value = false;
  });

  it('presses nothing for an unknown word, and a tap on the pressed level makes it unknown again', async () => {
    const group = within(open()).getByRole('group', { name: 'Word status' });
    expect(within(group).queryByRole('button', { name: 'Unknown' })).toBeNull();
    expect(group.querySelector('[aria-current]')).toBeNull();
    await act(async () => void fireEvent.click(within(group).getByRole('button', { name: 'Learning' })));
    await vi.waitFor(() => expect(within(group).getByRole('button', { name: 'Learning' }).getAttribute('aria-current')).toBe('true'));
    await act(async () => void fireEvent.click(within(group).getByRole('button', { name: 'Learning' })));
    expect(reader.setLevel).toHaveBeenLastCalledWith(pressed, 0);
    await vi.waitFor(() => expect(group.querySelector('[aria-current]')).toBeNull());
  });

  it('stays on the word when a tap clears its level, even with "Go to the next word after marking"', async () => {
    moveAfterMark.value = true;
    await vocabulary.set('es', [{ word: 'casa', level: 1 }]);
    const group = within(open()).getByRole('group', { name: 'Word status' });
    await act(async () => void fireEvent.click(within(group).getByRole('button', { name: 'Learning' })));
    expect(vocabulary.level('es', 'casa')).toBe(0);
    expect(definition.value?.word).toBe('casa');
  });

  it('numbers the digit keys by the buttons shown: 1 is the first level after Unknown', async () => {
    open();
    await act(async () => void document.dispatchEvent(new KeyboardEvent('keydown', { key: '1', code: 'Digit1', bubbles: true })));
    expect(reader.setLevel).toHaveBeenLastCalledWith(pressed, 1);
  });
});
