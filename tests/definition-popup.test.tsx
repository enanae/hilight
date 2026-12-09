import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { tabKeyTarget } from '../src/app/components/PlaceTabs';
import { DefinitionPopup } from '../src/app/components/DefinitionPopup';
import { largeSheetHeight, placeCard, placeSheet, revealScroll, sheetRelease, handleTap, heightBeside, fullPageHeight, GAP } from '../src/app/components/popup-place';
import { glossSet as glossSenses, repeatsGloss } from '../src/app/components/word-panel/senses';
import { clearHeaderNote, showHeaderNote } from '../src/app/panel-state';
import { handleKeydown } from '../src/app/shortcuts';
import { definition } from '../src/app/state';
import { entryFrom, sectionsFor } from '../src/dictionary/wiktionary';
import type { DictionaryEntry } from '../src/types';

const { readFileSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');

const box = (left: number, top: number, right: number, bottom: number) => ({ left, top, right, bottom });
const word = (top: number, left = 20) => box(left, top, left + 40, top + 20);
const PHONE = box(0, 0, 375, 812);
/** The phone's visible area less a 52 px toolbar and a 56 px bottom bar. */
const PHONE_ROOM = box(0, 52, 375, 756);
const DESKTOP = box(0, 0, 1280, 800);
const DESKTOP_ROOM = box(0, 52, 1280, 765);

beforeEach(() => {
  definition.value = null;
});

afterEach(cleanup);

describe('tabKeyTarget (story CS22)', () => {
  it('moves along the row of tabs and wraps round', () => {
    expect(tabKeyTarget('ArrowRight', 3, 4)).toBe(0);
    expect(tabKeyTarget('ArrowLeft', 0, 4)).toBe(3);
    expect(tabKeyTarget('End', 1, 4)).toBe(3);
    expect(tabKeyTarget('Enter', 1, 4)).toBeNull();
  });
});

describe('revealScroll', () => {
  const room = { left: 0, right: 375, top: 32, bottom: 714 };
  const word = (top: number) => ({ left: 100, right: 160, top, bottom: top + 28 });

  it('scrolls a word the sheet covers up to just above it, and leaves a clear one', () => {
    expect(revealScroll(word(416), room, 357)).toBe(416 + 28 + 8 - 357);
    expect(revealScroll(word(200), room, 357)).toBe(0);
  });

  it('scrolls a word under the book name down below it', () => {
    expect(revealScroll(word(10), room, 357)).toBe(10 - 32 - 8);
  });

  it('never scrolls a word up behind the book name, whatever the sheet (bug check, 4 Dec)', () => {
    // A leftover sheet top from a taller panel: just above it would put the word at 24, under the name.
    expect(revealScroll(word(322), room, 60)).toBe(322 - 32 - 8);
    expect(revealScroll(word(36), room, 60)).toBe(0);
  });
});

describe('placeSheet', () => {
  it('sits on the bottom bar, full width, at most half the visible height', () => {
    expect(placeSheet(PHONE_ROOM, PHONE)).toEqual({ left: 0, width: 375, bottom: 756, maxHeight: 406 });
  });

  it('sits above a phone keyboard, inside the visible area', () => {
    // The keyboard takes the lower part; the page is scrolled 300 px.
    const area = box(0, 300, 375, 640);
    expect(placeSheet(area, area)).toMatchObject({ bottom: 640, maxHeight: 170 });
  });

  it('is lowered to stay below a word that could not be scrolled clear of it, down to 30 % of the visible height', () => {
    expect(placeSheet(PHONE_ROOM, PHONE, word(400)).maxHeight).toBe(756 - 420 - 8);
    expect(placeSheet(PHONE_ROOM, PHONE, word(600)).maxHeight).toBeCloseTo(0.3 * 812);
    // A word clear of it already changes nothing.
    expect(placeSheet(PHONE_ROOM, PHONE, word(100)).maxHeight).toBe(406);
  });

  it('stops just below a word low in a column of vertical text, however short that leaves it (VR2)', () => {
    // The column cannot be scrolled up: the sheet never covers the word, and never goes to the top.
    expect(placeSheet(PHONE_ROOM, PHONE, word(600), true)).toEqual({ left: 0, width: 375, bottom: 756, maxHeight: 756 - 620 - 8 });
    expect(placeSheet(PHONE_ROOM, PHONE, word(400), true)).toMatchObject({ bottom: 756, maxHeight: 756 - 420 - 8 });
    // Horizontal text keeps 30 % of the visible height: its words are scrolled clear instead.
    expect(placeSheet(PHONE_ROOM, PHONE, word(600), false).maxHeight).toBeCloseTo(0.3 * 812);
  });
});

describe('the sheet at its two heights', () => {
  it('is up to 90 % of the visible height when large, below the top bar, and never lower than its default height', () => {
    // 90 % of 812 is 731; the room between the bars, less 8 px, is 696.
    expect(largeSheetHeight(PHONE_ROOM, PHONE, 406)).toBe(696);
    expect(largeSheetHeight(box(0, 0, 375, 400), box(0, 0, 375, 400), 200)).toBe(360);
    expect(largeSheetHeight(PHONE_ROOM, PHONE, 700)).toBe(700);
  });

  const release = (from: 'default' | 'large', shown: number, velocity = 0) => sheetRelease({ from, shown, velocity, rest: 300, large: 700 });

  it('goes to the nearer height when released slowly, the middle between them as the border', () => {
    expect(release('default', 480)).toBe('default');
    expect(release('default', 520)).toBe('large');
    expect(release('large', 520)).toBe('large');
    expect(release('large', 480)).toBe('default');
  });

  it('closes when less than two thirds of its default height is left, from either height', () => {
    expect(release('default', 210)).toBe('default');
    expect(release('default', 190)).toBe('closed');
    expect(release('large', 190)).toBe('closed');
  });

  it('follows a flick: up to the large height, down one height', () => {
    expect(release('default', 310, -0.8)).toBe('large');
    expect(release('default', 290, 0.8)).toBe('closed');
    expect(release('large', 650, 0.8)).toBe('default');
    // Slower than a flick: the position decides.
    expect(release('large', 650, 0.3)).toBe('large');
  });
});

describe("a word's sheet on a phone, low or the page it grows into (stories LP3, WP7)", () => {
  const release = (from: 'low' | 'default' | 'large', shown: number, velocity = 0) => sheetRelease({ from, shown, velocity, low: 200, rest: 430, large: 700, page: true });

  it('goes to the nearer of its two heights when released slowly', () => {
    expect(release('low', 300)).toBe('low');
    expect(release('low', 460)).toBe('large');
    expect(release('large', 430)).toBe('low');
    expect(release('large', 580)).toBe('large');
  });

  it('closes only when less than two thirds of the low height is left', () => {
    expect(release('large', 140)).toBe('low');
    expect(release('low', 130)).toBe('closed');
  });

  it('goes one height on a flick: down from the page to low, and from low it closes', () => {
    expect(release('low', 210, -0.8)).toBe('large');
    expect(release('large', 650, 0.8)).toBe('low');
    expect(release('low', 190, 0.8)).toBe('closed');
  });

  it('has a handle that switches between low and the page, and arrow keys that step between them', () => {
    expect(handleTap('low', true, true)).toBe('large');
    expect(handleTap('large', true, true)).toBe('low');
    expect(handleTap('default', true, true)).toBe('low');
    expect(handleTap('default', false)).toBe('large');
    expect(heightBeside('low', 1, true, true)).toBe('large');
    expect(heightBeside('low', -1, true, true)).toBe('low');
    // A phrase's low sheet keeps its three heights.
    expect(handleTap('low', true)).toBe('default');
    expect(heightBeside('low', 1, true)).toBe('default');
    expect(heightBeside('default', -1, false)).toBe('default');
    expect(heightBeside('default', 1, false)).toBe('large');
  });

  it('goes on up to the whole page when pulled past the stop under the word, and comes back one stop at a time', () => {
    const pull = (from: 'low' | 'large' | 'full', shown: number, velocity = 0) => sheetRelease({ from, shown, velocity, low: 200, rest: 430, large: 520, full: 760, page: true });
    expect(pull('large', 700)).toBe('full');
    expect(pull('large', 600)).toBe('large');
    expect(pull('large', 560, -0.8)).toBe('full');
    expect(pull('full', 700, 0.8)).toBe('large');
    expect(pull('low', 210, -0.8)).toBe('large');
    expect(handleTap('full', true, true)).toBe('large');
    expect(heightBeside('large', 1, true, true, true)).toBe('full');
    expect(heightBeside('large', 1, true, true)).toBe('large');
    expect(fullPageHeight({ left: 0, right: 390, top: 60, bottom: 800 }, 520)).toBe(800 - 60 - GAP);
    // A word near the top already gives a page as tall as the room: no second stop.
    expect(fullPageHeight({ left: 0, right: 390, top: 60, bottom: 800 }, 720)).toBeUndefined();
  });
});

describe('a pull and a flick, firm and one stop at a time (motion round 2, 3B)', () => {
  const pull = (from: 'low' | 'large' | 'full', shown: number, velocity: number, began: number) => sheetRelease({ from, shown, velocity, began, low: 200, rest: 430, large: 520, full: 760, page: true });

  it('goes back where it began after a pull shorter than 40 px, even a flick', () => {
    expect(pull('low', 230, -0.8, 200)).toBe('low');
    expect(pull('low', 170, 0.8, 200)).toBe('low');
    expect(pull('large', 490, 0.8, 520)).toBe('large');
    expect(pull('low', 245, -0.8, 200)).toBe('large');
  });

  it('never throws the low panel to the whole screen with one flick', () => {
    expect(pull('low', 600, -0.8, 200)).toBe('large');
    // Carried by the finger most of the way there, it ends there.
    expect(pull('low', 700, -0.8, 200)).toBe('full');
    expect(pull('large', 560, -0.8, 520)).toBe('full');
  });

  it('comes down one stop on a flick, and closes only from the lowest', () => {
    expect(pull('full', 700, 0.8, 760)).toBe('large');
    expect(pull('large', 450, 0.8, 520)).toBe('low');
    expect(pull('low', 150, 0.8, 200)).toBe('closed');
  });
});

describe('placeCard', () => {
  it("lines up with the word's start: its left edge in left-to-right text, its right edge in right-to-left text (R23 youssef-2)", () => {
    const pressed = word(100, 600);
    expect(placeCard(pressed, DESKTOP_ROOM, DESKTOP, 50).left).toBe(600);
    expect(placeCard(pressed, DESKTOP_ROOM, DESKTOP, 50, false, 0, null, undefined, true).left).toBe(640 - 360);
    // Kept clear of the sentence too.
    const sentence = box(400, 100, 700, 120);
    expect(placeCard(pressed, DESKTOP_ROOM, DESKTOP, 50, false, 0, sentence, undefined, true)).toMatchObject({ left: 280, top: 132 });
    // Near the screen's edge it stays on screen.
    expect(placeCard(word(100, 100), DESKTOP_ROOM, DESKTOP, 50, false, 0, null, undefined, true).left).toBe(GAP);
  });

  it("goes 8 px below the word's outline (4 px round the word), 360 px wide, and grows downwards within 60 % of the height", () => {
    expect(placeCard(word(100), DESKTOP_ROOM, DESKTOP, 50)).toEqual({ left: 20, width: 360, top: 132, maxHeight: 480 });
  });

  it('goes above a word low on the screen, its bottom edge 8 px over the outline, and never reaches a bar', () => {
    const placed = placeCard(word(600), DESKTOP_ROOM, DESKTOP, 900);
    // Content taller than 60 % of the screen may take up to 75 %, here all the room above the word.
    expect(placed).toEqual({ left: 20, width: 360, bottom: 588, maxHeight: 528 });
    // Content that fits in 60 % keeps that cap.
    expect(placeCard(word(600), DESKTOP_ROOM, DESKTOP, 400).maxHeight).toBe(480);
    // Below, it stops 8 px over the bottom bar.
    expect(placeCard(word(380), DESKTOP_ROOM, DESKTOP, 900)).toMatchObject({ top: 412, maxHeight: 765 - 8 - 412 });
  });

  it('decides its side from the room around the word, not its content, so that content arriving does not move it', () => {
    expect('top' in placeCard(word(380), DESKTOP_ROOM, DESKTOP, 40)).toBe(true);
    expect('top' in placeCard(word(380), DESKTOP_ROOM, DESKTOP, 2000)).toBe(true);
    // Less room below than the card's largest height and than above: above, whatever its content.
    expect('bottom' in placeCard(word(400), DESKTOP_ROOM, DESKTOP, 40)).toBe(true);
    expect('bottom' in placeCard(word(400), DESKTOP_ROOM, DESKTOP, 2000)).toBe(true);
    // Room below for the card at its largest: below, even with more room above.
    expect('top' in placeCard(word(100), box(0, 52, 1280, 1400), box(0, 0, 1280, 800), 40)).toBe(true);
  });

  it('is narrower on a narrow window and stays inside it', () => {
    const area = box(0, 0, 320, 600);
    expect(placeCard(word(100, 250), area, area, 40)).toMatchObject({ left: 8, width: 304 });
    expect(placeCard(word(100, 1000), DESKTOP_ROOM, DESKTOP, 40).left).toBe(1280 - 8 - 360);
  });

  it("keeps clear of the word's sentence: below its last line, else above its first, else above the word", () => {
    // The word on the first of three lines (100 to 180).
    const sentence = box(20, 100, 700, 180);
    expect(placeCard(word(100), DESKTOP_ROOM, DESKTOP, 300, false, 100, sentence)).toMatchObject({ top: 180 + 4 + 8 });
    // Low on the screen: above the sentence's first line.
    const low = box(20, 560, 700, 640);
    expect(placeCard(word(600), DESKTOP_ROOM, DESKTOP, 300, false, 100, low)).toMatchObject({ bottom: 560 - 4 - 8 });
    // A long sentence with room for neither: above the word, over what was read, not the words after it.
    const long = box(20, 120, 700, 700);
    expect(placeCard(word(400), DESKTOP_ROOM, DESKTOP, 300, false, 100, long)).toMatchObject({ bottom: 400 - 4 - 8 });
  });

  it('goes beside a column of vertical text, right of it where there is room, never over it', () => {
    const column = box(600, 200, 630, 240);
    expect(placeCard(column, DESKTOP_ROOM, DESKTOP, 100, true)).toEqual({ left: 642, width: 360, top: 200, maxHeight: 480 });
    const nearRight = box(1100, 200, 1130, 240);
    expect(placeCard(nearRight, DESKTOP_ROOM, DESKTOP, 100, true)).toMatchObject({ left: 1096 - 8 - 360, width: 360 });
    // Tall content near the bottom: moved up, still beside the column.
    const low = placeCard(box(600, 700, 630, 740), DESKTOP_ROOM, DESKTOP, 400, true);
    expect(low.left).toBe(642);
    expect('top' in low && low.top + 400).toBe(765 - 8);
  });
});

describe('the gloss', () => {
  it('splits into senses, without readings, case or punctuation at the ends', () => {
    expect([...glossSenses('le\t(completed action marker)\nliǎo\tto finish; to understand.')]).toEqual([
      'completed action marker',
      'to finish',
      'to understand',
    ]);
  });

  it('is repeated by a definition all of whose senses it has', () => {
    const gloss = glossSenses('this city; our city');
    expect(repeatsGloss('This city; our city.', gloss)).toBe(true);
    expect(repeatsGloss('our city', gloss)).toBe(true);
    expect(repeatsGloss('this city; the municipality', gloss)).toBe(false);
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

  it("shows an Arabic verb form's dictionary meaning on Here, and on Forms one line for each verb it belongs to", () => {
    const sections = sectionsFor(JSON.parse(readFileSync('tests/fixtures/wiktionary-ar-yafkhar.json', 'utf8')), 'ar');
    const entry = entryFrom(sections, 'يفخر');
    if (!entry) throw new Error('no entry');
    entry.lemmaDefinitions = [{ partOfSpeech: 'Verb', text: 'to boast, to brag' }];
    const popup = show(entry);

    expect(popup.querySelector('.here-meaning')?.textContent).toBe('to boast, to brag');
    fireEvent.click(within(popup).getByRole('tab', { name: 'Forms' }));
    const what = popup.querySelector('.forms-what')?.textContent ?? '';
    expect(what).toContain('inflection of فَخَرَ (faḵara)');
    expect(what).toContain('inflection of فَخِرَ (faḵira)');
    expect(what).not.toContain('third-person');
  });

  it('has real tabs: one Tab stop, and the arrow keys move between them (story CS22)', () => {
    const popup = show({ word: 'casa', phonetic: '', definitions: [{ partOfSpeech: 'Noun', text: 'house' }] });
    const tabs = within(popup).getAllByRole('tab');
    expect(tabs.map((t) => t.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false', 'false', 'false']);
    expect(tabs.map((t) => t.tabIndex)).toEqual([0, -1, -1, -1, -1]);
    fireEvent.keyDown(tabs[0]!, { key: 'ArrowLeft' });
    expect(within(popup).getByRole('tab', { selected: true }).textContent).toBe('Fix');
    expect(document.activeElement?.textContent).toBe('Fix');
    fireEvent.keyDown(document.activeElement!, { key: 'Home' });
    expect(within(popup).getByRole('tab', { selected: true }).textContent).toBe('Context');
  });

  it('shows every form line on Forms', () => {
    const form = (lemma: string) => ({ partOfSpeech: 'Verb', text: `inflection of ${lemma}`, formOf: true as const });
    const popup = show({ word: 'يعمل', phonetic: '', definitions: [form('عَمِلَ'), form('عَمَّلَ'), form('أَعْمَلَ')], lemma: 'عمل' });
    fireEvent.click(within(popup).getByRole('tab', { name: 'Forms' }));
    expect(popup.querySelector('.forms-what')?.textContent).toBe('يعمل: inflection of عَمِلَ; inflection of عَمَّلَ; inflection of أَعْمَلَ');
  });

  it('does not show "Definitions" as a part of speech, also in an entry cached with it', () => {
    const popup = show({ word: '学', phonetic: '', definitions: [{ partOfSpeech: 'Definitions', text: 'to learn' }] });
    expect(popup.querySelector('em')).toBeNull();
    expect(popup.textContent).toContain('to learn');
  });

  it('does not repeat a definition the gloss already gives', () => {
    render(<DefinitionPopup />);
    act(() => {
      definition.value = {
        word: '本市',
        gloss: 'this city; our city',
        glossSource: 'CC-CEDICT',
        anchor: new DOMRect(20, 100, 40, 20),
        result: { ok: true, entry: { word: '本市', phonetic: '', definitions: [{ partOfSpeech: 'Noun', text: 'This city; our city.' }] } },
      };
    });
    const popup = screen.getByRole('dialog');
    fireEvent.click(within(popup).getByRole('tab', { name: 'Define' }));
    expect([...popup.querySelectorAll('.meanings-list > .meanings-pick')].map((li) => li.textContent)).toEqual(['this city; our city (on this page)']);
    expect(popup.querySelector('.meanings-view .panel-small-line')?.textContent).toBe('CC-CEDICT');
  });

  it('names the word as the book prints it when nothing is found', () => {
    render(<DefinitionPopup />);
    act(() => {
      definition.value = {
        word: 'dursley',
        anchor: new DOMRect(20, 100, 40, 20),
        context: { printed: 'Dursley', before: 'la señora ', after: ', cuando' },
        result: { ok: false, reason: 'not-found' },
      };
    });
    expect(screen.getByRole('dialog').textContent).toContain('No definition found for “Dursley”');
  });

  it('says what to do before "Split" can be pressed', () => {
    render(<DefinitionPopup />);
    act(() => {
      definition.value = {
        word: 'dursley',
        anchor: new DOMRect(20, 100, 40, 20),
        context: { printed: 'Dursley', before: '', after: '' },
        result: { ok: false, reason: 'not-found' },
      };
    });
    const popup = screen.getByRole('dialog');
    fireEvent.click(within(popup).getByRole('tab', { name: 'Fix' }));
    fireEvent.click(within(popup).getByRole('button', { name: /^The word is split in the wrong place/ }));
    const split = within(popup).getByRole('button', { name: 'Split' });
    expect(split).toHaveProperty('disabled', true);
    expect(split.getAttribute('aria-describedby') && document.getElementById(split.getAttribute('aria-describedby')!)?.textContent).toBe('Tap a gap first');
    fireEvent.click(within(popup).getByRole('button', { name: 'Split between D and u' }));
    expect(split).toHaveProperty('disabled', false);
    expect(popup.textContent).not.toContain('Tap a gap first');
  });

  it('stays open while its body or the page scrolls (the word-by-word mode ends only when the reader ends it), and closes on a press outside it', () => {
    const popup = show({ word: 'casa', phonetic: '', definitions: [{ partOfSpeech: 'Noun', text: 'house' }] });
    const body = popup.querySelector('.hl-popup-body');
    if (!body) throw new Error('no body');
    fireEvent.scroll(body);
    fireEvent.wheel(body);
    fireEvent.pointerDown(body);
    expect(definition.value).not.toBeNull();
    fireEvent.scroll(document);
    expect(definition.value).not.toBeNull();
    // A press on a word leaves it to the reader's tap (it moves the mode there); a press elsewhere closes.
    const word = Object.assign(document.createElement('span'), { className: 'hl-word' });
    document.body.append(word);
    fireEvent.pointerDown(word);
    expect(definition.value).not.toBeNull();
    fireEvent.pointerDown(document.body);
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

  it('leaves focus where it is when opened by a pointer; Tab moves it in, Close gives it back', () => {
    render(<DefinitionPopup />);
    fireEvent.pointerDown(document.body);
    const popup = open();
    expect(document.activeElement).toBe(opener);
    act(() => void fireEvent.keyDown(opener, { key: 'Tab' }));
    expect(definition.value).not.toBeNull();
    expect(document.activeElement).toBe(popup);
    const close = within(popup).getByRole('button', { name: 'Close' });
    close.focus();
    act(() => void fireEvent.click(close));
    expect(document.activeElement).toBe(opener);
  });

  it('keeps focus in the popup when the focused control is replaced', () => {
    render(<DefinitionPopup />);
    fireEvent.keyDown(opener, { key: 'd' });
    const popup = open();
    act(() => showHeaderNote({ text: 'Learning', undo: clearHeaderNote }));
    const undo = within(popup).getByRole('button', { name: 'Undo' });
    undo.focus();
    act(() => void fireEvent.click(undo));
    expect(within(popup).queryByRole('button', { name: 'Undo' })).toBeNull();
    expect(document.activeElement).toBe(popup);
  });

  it('is placed again inside the visible area when it changes (a phone keyboard opening)', () => {
    const view = Object.assign(new EventTarget(), { offsetLeft: 0, offsetTop: 0, width: 400, height: 800 });
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: view });
    try {
      render(<DefinitionPopup />);
      const popup = open(600);
      // Low on the screen: above the word, its bottom edge 8 px over its outline (measured from the bottom of the 768 px window).
      expect(popup.style.bottom).toBe(`${768 - 588}px`);
      // The keyboard takes the lower part, and the page is scrolled so that the word is near the top of what is left.
      act(() => {
        Object.assign(view, { offsetTop: 550, height: 300 });
        view.dispatchEvent(new Event('resize'));
      });
      expect(popup.style.top).toBe('632px');
      expect(popup.style.maxHeight).toBe('180px');
    } finally {
      Reflect.deleteProperty(window, 'visualViewport');
    }
  });

  it('is a sheet at the foot of the screen on a phone, over the footline', () => {
    const width = window.innerWidth;
    const foot = Object.assign(document.createElement('div'), { id: 'footline' });
    foot.innerHTML = '<button class="footline-row"></button>';
    (foot.firstElementChild as HTMLElement).getBoundingClientRect = () => new DOMRect(0, 716, 375, 52);
    document.body.append(foot);
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 375 });
    try {
      render(<DefinitionPopup />);
      const popup = open(100);
      expect(popup.classList.contains('hl-popup-sheet')).toBe(true);
      const { left, width, bottom } = popup.style;
      expect({ left, width, bottom }).toEqual({ left: '0px', width: '375px', bottom: '0px' });
    } finally {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
      foot.remove();
    }
  });
});
