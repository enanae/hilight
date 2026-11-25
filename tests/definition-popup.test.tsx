import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DefinitionPopup, placePopup } from '../src/app/components/DefinitionPopup';
import { handleKeydown } from '../src/app/shortcuts';
import { definition } from '../src/app/state';
import { entryFrom, sectionsFor } from '../src/dictionary/wiktionary';
import type { DictionaryEntry } from '../src/types';

const { readFileSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');

const anchor = (top: number, left = 20) => ({ left, top, bottom: top + 20 });
const PHONE = { width: 375, height: 667 };
const TABLET = { width: 400, height: 800 };

beforeEach(() => {
  definition.value = null;
});

afterEach(cleanup);

describe('placePopup', () => {
  it('keeps the top edge under the word while the content grows, and scrolls what does not fit', () => {
    const word = anchor(100);
    expect(placePopup(word, { width: 300, height: 40 }, TABLET)).toEqual({ left: 20, top: 124, maxHeight: 666 });
    expect(placePopup(word, { width: 300, height: 600 }, TABLET)).toEqual({ left: 20, top: 124, maxHeight: 666 });
    expect(placePopup(word, { width: 300, height: 2000 }, TABLET)).toEqual({ left: 20, top: 124, maxHeight: 666 });
  });

  it('goes above a word low on the screen from the start, keeping its bottom edge over the word', () => {
    const word = anchor(600);
    const short = placePopup(word, { width: 300, height: 50 }, TABLET);
    const tall = placePopup(word, { width: 300, height: 300 }, TABLET);
    expect(short.top + 50).toBe(596);
    expect(tall.top + 300).toBe(596);
    // Taller than the room above: from the top margin down, scrolling.
    expect(placePopup(word, { width: 300, height: 2000 }, TABLET)).toEqual({ left: 20, top: 10, maxHeight: 780 });
  });

  it('takes 60 % of a phone screen when neither side has that much room, and never goes above the top edge', () => {
    const word = anchor(300);
    // Room below is 333 px and above 286 px: the popup stays below while it fits.
    expect(placePopup(word, { width: 300, height: 200 }, PHONE).top).toBe(324);
    const tall = placePopup(word, { width: 300, height: 2000 }, PHONE);
    expect(tall.maxHeight).toBeCloseTo(0.6 * PHONE.height);
    expect(tall.top + tall.maxHeight).toBeCloseTo(PHONE.height - 10);
    expect(placePopup(anchor(-50), { width: 300, height: 2000 }, PHONE).top).toBeGreaterThanOrEqual(10);
  });

  it('stays inside the viewport at the right edge', () => {
    expect(placePopup(anchor(100, 350), { width: 300, height: 40 }, TABLET).left).toBe(90);
  });
});

describe('DefinitionPopup', () => {
  function show(entry: DictionaryEntry, word = entry.word) {
    render(<DefinitionPopup />);
    act(() => {
      definition.value = { word, anchor: new DOMRect(20, 100, 40, 20), result: { ok: true, entry } };
    });
    return screen.getByRole('dialog');
  }

  it("shows an Arabic verb form's dictionary meaning first, then one line for each verb it belongs to", () => {
    const sections = sectionsFor(JSON.parse(readFileSync('tests/fixtures/wiktionary-ar-yafkhar.json', 'utf8')), 'ar');
    const entry = entryFrom(sections, 'يفخر');
    if (!entry) throw new Error('no entry');
    entry.lemmaDefinitions = [{ partOfSpeech: 'Verb', text: 'to boast, to brag' }];
    const popup = show(entry);

    const text = popup.textContent ?? '';
    expect(text.indexOf('to boast')).toBeGreaterThan(-1);
    expect(text.indexOf('to boast')).toBeLessThan(text.indexOf('inflection of'));
    expect([...popup.querySelectorAll('.hl-popup-forms li')].map((li) => li.textContent)).toEqual([
      'Verb inflection of فَخَرَ (faḵara)',
      'Verb inflection of فَخِرَ (faḵira)',
    ]);
    expect(text).not.toContain('third-person');
    expect(within(popup).queryByRole('button', { name: /more form/ })).toBeNull();
  });

  it('shows two form lines and the rest on request', () => {
    const form = (lemma: string) => ({ partOfSpeech: 'Verb', text: `inflection of ${lemma}`, formOf: true as const });
    const popup = show({ word: 'يعمل', phonetic: '', definitions: [form('عَمِلَ'), form('عَمَّلَ'), form('أَعْمَلَ')], lemma: 'عمل' });
    expect(popup.querySelectorAll('.hl-popup-forms li')).toHaveLength(2);
    fireEvent.click(within(popup).getByRole('button', { name: '1 more form' }));
    expect(popup.querySelectorAll('.hl-popup-forms li')).toHaveLength(3);
    expect(within(popup).queryByRole('button', { name: /more form/ })).toBeNull();
  });

  it('does not show "Definitions" as a part of speech, also in an entry cached with it', () => {
    const popup = show({ word: '学', phonetic: '', definitions: [{ partOfSpeech: 'Definitions', text: 'to learn' }] });
    expect(popup.querySelector('em')).toBeNull();
    expect(popup.textContent).toContain('to learn');
  });

  it('stays open while its body scrolls, and closes on a scroll outside it', () => {
    const popup = show({ word: 'casa', phonetic: '', definitions: [{ partOfSpeech: 'Noun', text: 'house' }] });
    const body = popup.querySelector('.hl-popup-body');
    if (!body) throw new Error('no body');
    fireEvent.scroll(body);
    fireEvent.wheel(body);
    fireEvent.pointerDown(body);
    expect(definition.value).not.toBeNull();
    fireEvent.scroll(document);
    expect(definition.value).toBeNull();
  });
});

describe('DefinitionPopup focus and placement', () => {
  const form = (lemma: string) => ({ partOfSpeech: 'Verb', text: `inflection of ${lemma}`, formOf: true as const });
  const entry: DictionaryEntry = { word: 'يعمل', phonetic: '', definitions: [form('عَمِلَ'), form('عَمَّلَ'), form('أَعْمَلَ')] };
  let opener: HTMLButtonElement;

  function open(top = 100) {
    act(() => {
      definition.value = { word: entry.word, anchor: new DOMRect(20, top, 40, 20), result: { ok: true, entry } };
    });
    return screen.getByRole('dialog');
  }

  beforeEach(() => {
    opener = document.createElement('button');
    document.body.append(opener);
    opener.focus();
    document.addEventListener('keydown', handleKeydown);
  });

  afterEach(() => {
    document.removeEventListener('keydown', handleKeydown);
    opener.remove();
  });

  it('takes focus when opened from the keyboard, as a non-modal dialog, and gives it back on Escape', () => {
    render(<DefinitionPopup />);
    fireEvent.keyDown(opener, { key: 'd' });
    const popup = open();
    expect(document.activeElement).toBe(popup);
    expect(popup.hasAttribute('aria-modal')).toBe(false);
    act(() => void fireEvent.keyDown(popup, { key: 'Escape' }));
    expect(definition.value).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it('leaves focus where it is when opened by a pointer; Tab moves it in, the close button gives it back', () => {
    render(<DefinitionPopup />);
    fireEvent.pointerDown(document.body);
    const popup = open();
    expect(document.activeElement).toBe(opener);
    act(() => void fireEvent.keyDown(opener, { key: 'Tab' }));
    expect(definition.value).not.toBeNull();
    expect(document.activeElement).toBe(popup);
    const close = within(popup).getByRole('button', { name: 'Close definition' });
    close.focus();
    act(() => void fireEvent.click(close));
    expect(document.activeElement).toBe(opener);
  });

  it('keeps focus in the popup when the focused control is replaced', () => {
    render(<DefinitionPopup />);
    fireEvent.keyDown(opener, { key: 'd' });
    const popup = open();
    const more = within(popup).getByRole('button', { name: '1 more form' });
    more.focus();
    act(() => void fireEvent.click(more));
    expect(document.activeElement).toBe(popup);
  });

  it('is placed again inside the visible area when it changes (a phone keyboard opening)', () => {
    const view = Object.assign(new EventTarget(), { offsetLeft: 0, offsetTop: 0, width: 400, height: 800 });
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: view });
    try {
      render(<DefinitionPopup />);
      const popup = open(600);
      // Low on the screen: above the word.
      expect(popup.style.top).toBe('596px');
      // The keyboard takes the lower part, and the page is scrolled so that the word is near the top of what is left.
      act(() => {
        Object.assign(view, { offsetTop: 550, height: 300 });
        view.dispatchEvent(new Event('resize'));
      });
      expect(popup.style.top).toBe('624px');
      expect(popup.style.maxHeight).toBe('216px');
    } finally {
      Reflect.deleteProperty(window, 'visualViewport');
    }
  });
});
