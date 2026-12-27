import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reader } from '../src/app/book-reader';
import { DefinitionPopup } from '../src/app/components/DefinitionPopup';
import { handleKeydown } from '../src/app/shortcuts';
import { definition, language } from '../src/app/state';
import { vocabulary } from '../src/vocab/vocabulary';
import { moveAfterMark } from '../src/app/word-mode';

/** The span of the word whose popup is open, as the page has it. */
let pressed: HTMLElement | null = null;

vi.mock('../src/app/pressed-word', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/app/pressed-word')>();
  return {
    ...actual,
    pressedWordSpan: () => pressed,
    pressedWordRect: () => null,
    sentenceRect: () => null,
    pressedWordScroller: () => null,
  };
});
vi.mock('../src/app/book-reader', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/app/book-reader')>();
  const { vocabulary: vocab } = await import('../src/vocab/vocabulary');
  const { language: lang } = await import('../src/app/state');
  return {
    ...actual,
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
  // A lone word is a chapter's last: moving on after a mark would close the panel (Ane, 10 Dec).
  beforeEach(() => void (moveAfterMark.value = false));
  afterEach(() => void (moveAfterMark.value = true));
  it("shows the word's status between the definition and Fix this word, and sets another without closing", async () => {
    const popup = open();
    const group = within(popup).getByRole('group', { name: 'Word level' });
    const text = popup.textContent ?? '';
    expect(text.indexOf('house')).toBeLessThan(text.indexOf('Unknown'));
    expect(within(group).getByRole('button', { name: 'Unknown' }).getAttribute('aria-pressed')).toBe('true');

    await act(async () => void fireEvent.click(within(group).getByRole('button', { name: 'Learning' })));
    expect(reader.setLevel).toHaveBeenCalledWith(pressed, 1);
    expect(vocabulary.level('es', 'casa')).toBe(1);
    expect(definition.value).not.toBeNull();
    // The control is drawn again once the vocabulary has stored the change and told its listeners.
    await vi.waitFor(() => expect(within(group).getByRole('button', { name: 'Learning' }).getAttribute('aria-pressed')).toBe('true'));
    expect(within(group).getByRole('button', { name: 'Unknown' }).getAttribute('aria-pressed')).toBe('false');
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

  it('keeps its room but cannot be used for a name and for a grammar word', () => {
    const unusable = (popup: HTMLElement) => popup.querySelector('.word-panel-levels .level-band')?.closest('[inert]') != null;
    expect(unusable(open())).toBe(false);
    cleanup();
    pressed!.dataset.name = '';
    expect(unusable(open())).toBe(true);
    cleanup();
    delete pressed!.dataset.name;
    pressed!.dataset.grammar = '';
    expect(unusable(open())).toBe(true);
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

  it("is not there: a word's sheet stays low, a tap on its line keeps it low, and the definitions are a step of their own (Ane, 10 Dec)", () => {
    const popup = open();
    // A word's sheet on a phone opens low, as tall as its line and its band (story LP1), with no handle.
    expect(popup.querySelector('.word-panel-low')).not.toBeNull();
    expect(popup.querySelector('.hl-popup-handle')).toBeNull();
    expect(popup.style.height).toBe('');
    // The tall panel with tabs is gone: a tap on the line opens nothing.
    act(() => void fireEvent.click(popup.querySelector('.word-panel-low-word')!));
    expect(popup.querySelector('.word-panel-low')).not.toBeNull();
    expect(within(popup).queryByRole('tab')).toBeNull();
    // The definition pressed opens its own step, with Back to the word and no levels.
    act(() => void fireEvent.click(popup.querySelector('.word-panel-low-definitions')!));
    expect(popup.querySelector('.word-panel-low')).toBeNull();
    expect(popup.classList.contains('word-panel-fix-step')).toBe(true);
    expect(popup.querySelector('.word-panel-levels')).toBeNull();
    act(() => void fireEvent.click(within(popup).getByRole('button', { name: 'Back to the word' })));
    expect(popup.querySelector('.word-panel-low')).not.toBeNull();
    // Escape still closes it.
    expect(definition.value).not.toBeNull();
    act(() => void fireEvent.keyDown(popup, { key: 'Escape' }));
    expect(definition.value).toBeNull();
  });

  it('is not on the card of a wider screen', () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 });
    expect(within(open()).queryByRole('button', { name: 'Expand definition' })).toBeNull();
  });
});

describe('Unknown puts a word back where it is (owner, 2026-12-01)', () => {
  beforeEach(async () => {
    moveAfterMark.value = true;
    await vocabulary.set('es', [{ word: 'casa', level: 1 }]);
  });
  afterEach(() => void (moveAfterMark.value = false));

  it('stays on the word with "Go to the next word after marking", from the button', async () => {
    const group = within(open()).getByRole('group', { name: 'Word level' });
    await act(async () => void fireEvent.click(within(group).getByRole('button', { name: 'Unknown' })));
    expect(vocabulary.level('es', 'casa')).toBe(0);
    expect(definition.value?.word).toBe('casa');
  });
});
