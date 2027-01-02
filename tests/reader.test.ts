import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createReader, type Reader } from '../src/reader/reader';
import { answerShownAs } from '../src/reader/joined-words';
import { wordSpans } from '../src/reader/highlighter';
import type { Book, BookLocation, Level, Section, TocItem, VocabChange, WordLevel } from '../src/types';
import type { Vocabulary } from '../src/vocab/vocabulary';

beforeAll(() => {
  // jsdom has no CSS.escape.
  globalThis.CSS ??= { escape: (value: string) => value } as typeof CSS;
});

const SECTIONS: Array<{ html: string; blocks: string[] }> = [
  { html: '<p>Hello world today</p><p><a href="ch3.xhtml">Onward</a> <a href="https://example.org">site</a></p>', blocks: ['Hello world today', 'Onward site'] },
  { html: '<div class="blank"></div>', blocks: [] },
  { html: '<p id="last">Hello again</p>', blocks: ['Hello again'] },
];

function fakeBook(sections = SECTIONS) {
  const held = new Map<number, Promise<void>>();
  const book = {
    title: 'T',
    author: 'A',
    language: 'en',
    toc: [],
    sectionCount: sections.length,
    section: vi.fn(async (index: number): Promise<Section> => {
      await held.get(index);
      return { index, html: sections[index]!.html, css: 'p { color: red }' };
    }),
    textBlocks: vi.fn(async (index: number) => sections[index]!.blocks),
    resolve: vi.fn((href: string): BookLocation | null => (href === 'ch3.xhtml' ? { sectionIndex: 2, fragment: 'last' } : null)),
    close: vi.fn(),
  } satisfies Book;
  /** Make section(index) wait until the returned function is called. */
  const hold = (index: number) => {
    let release!: () => void;
    held.set(index, new Promise<void>((resolve) => (release = resolve)));
    return release;
  };
  return { book, hold };
}

function fakeVocabulary(initial: Record<string, Level> = {}) {
  // Levels are kept for English only.
  const levels = new Map(Object.entries(initial));
  const listeners = new Set<(change: VocabChange) => void>();
  const vocabulary = {
    load: async () => {},
    level: (language: string, word: string) => (language === 'en' ? (levels.get(word) ?? 0) : 0),
    levelWord: (_language: string, word: string) => word,
    saved: () => [],
    eachSaved: () => [],
    changedAt: () => undefined,
    set: vi.fn(async (language: string, entries: WordLevel[]) => {
      const previous = entries.map(({ word }) => ({ word, level: levels.get(word) ?? 0 }) as WordLevel);
      if (language === 'en') for (const { word, level } of entries) levels.set(word, level);
      for (const listener of listeners) listener({ language, entries });
      return previous;
    }),
    importRows: async () => 0,
    exportRows: () => [],
    couldNotRead: () => false,
    inMemory: () => false,
    apart: () => [],
    matchForms: async () => {},
    subscribe: (listener: (change: VocabChange) => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  } satisfies Vocabulary;
  return vocabulary;
}

let vocabulary: ReturnType<typeof fakeVocabulary>;
let onDefine: ReturnType<typeof vi.fn<(span: HTMLElement) => void>>;
let reader: Reader;
let host: HTMLElement;
let scroller: HTMLElement;
let detach: () => void;

const content = () => host.shadowRoot!.querySelector<HTMLElement>('.book-content')!;
const words = () => wordSpans(content()).map((s) => s.textContent);
const span = (text: string) => wordSpans(content()).find((s) => s.textContent === text)!;
const fire = (target: Element, type: string, init: MouseEventInit = {}) =>
  target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, ...init }));

beforeEach(() => {
  vocabulary = fakeVocabulary({ hello: 2 });
  onDefine = vi.fn();
  reader = createReader({ vocabulary, onDefine });
  scroller = document.createElement('div');
  host = document.createElement('div');
  scroller.append(host);
  document.body.append(scroller);
  detach = reader.mount({ scroller, host });
});

afterEach(() => {
  detach();
  scroller.remove();
  vi.useRealTimers();
});

describe('opening and showing sections', () => {
  it('shows the first section with its words highlighted and counted', async () => {
    const { book } = fakeBook();
    await reader.open(book, 'en');
    expect(reader.book.value).toBe(book);
    expect(reader.sectionIndex.value).toBe(0);
    expect(words()).toEqual(['Hello', 'world', 'today', 'Onward', 'site']);
    expect(reader.counts.value).toEqual({ 0: 4, 1: 0, 2: 1 });
    expect(host.shadowRoot!.querySelector('style')!.textContent).toBe('p { color: red }');
    expect(reader.busy.value).toBe(false);
  });

  it('starts at the first section with words', async () => {
    const { book } = fakeBook([SECTIONS[1]!, SECTIONS[0]!]);
    await reader.open(book, 'en');
    expect(reader.sectionIndex.value).toBe(1);
  });

  it('opens at a saved position', async () => {
    const { book } = fakeBook();
    await reader.open(book, 'en', { sectionIndex: 2, scrollFraction: 0.5 });
    // A page with no height (here, no layout) is at its end: the place is the end, not a word on screen.
    expect(reader.position()).toEqual({ sectionIndex: 2, scrollFraction: 0 });
    expect(words()).toEqual(['Hello', 'again']);
  });

  it('renders a book opened before mount once mounted, and again after a remount', async () => {
    detach();
    const { book } = fakeBook();
    await reader.open(book, 'en');
    expect(reader.sectionIndex.value).toBe(0);
    detach = reader.mount({ scroller, host });
    expect(words()).toHaveLength(5);
    detach();
    detach = reader.mount({ scroller, host });
    expect(words()).toHaveLength(5);
    expect(reader.counts.value[2]).toBe(1);
  });

  it('shows the chapter buttons only where a section with words lies', async () => {
    const { book } = fakeBook();
    await reader.open(book, 'en');
    const start = host.shadowRoot!.querySelector<HTMLElement>('.hl-start-banner')!;
    const end = host.shadowRoot!.querySelector<HTMLElement>('.hl-end-banner')!;
    // Out of the Tab order, so that Shift+Tab from the text does not jump to the chapter's end.
    expect([start.tabIndex, end.tabIndex]).toEqual([-1, -1]);
    await vi.waitFor(() => expect(end.hidden).toBe(false));
    expect(start.hidden).toBe(true);
    // The fake book has no table of contents, so its sections are not called chapters.
    expect(end.textContent).toBe('Go on to the next section');
    end.click();
    await vi.waitFor(() => expect(reader.sectionIndex.value).toBe(2));
    await vi.waitFor(() => expect(start.hidden).toBe(false));
    expect(end.hidden).toBe(true);
  });

  it('close closes the book and empties the view', async () => {
    const { book } = fakeBook();
    await reader.open(book, 'en');
    reader.close();
    expect(book.close).toHaveBeenCalled();
    expect(reader.book.value).toBeNull();
    expect(content().childNodes).toHaveLength(0);
    expect(reader.counts.value).toEqual({ 0: 0, 1: 0, 2: 0 });
  });

  it('setLanguage re-highlights the shown section', async () => {
    const { book } = fakeBook();
    await reader.open(book, 'en');
    reader.setLanguage('de');
    expect(words()).toHaveLength(5);
    expect(reader.counts.value).toEqual({ 0: 5, 1: 0, 2: 0 });
  });

  it('gives the book content the reading language as its lang, and changes it with the language', async () => {
    const { book } = fakeBook();
    await reader.open(book, 'en');
    expect(content().lang).toBe('en');
    reader.setLanguage('de');
    expect(content().lang).toBe('de');
    await reader.goTo({ sectionIndex: 2, fragment: null });
    expect(content().lang).toBe('de');
  });
});

describe('navigation', () => {
  it('pageForward at the end of a section skips the wordless section', async () => {
    const { book } = fakeBook();
    await reader.open(book, 'en');
    await reader.pageForward();
    expect(reader.sectionIndex.value).toBe(2);
    await reader.pageForward();
    expect(reader.sectionIndex.value).toBe(2);
    await reader.pageBack();
    expect(reader.sectionIndex.value).toBe(0);
  });

  it('goTo shows exactly the section asked for, wordless or not', async () => {
    const { book } = fakeBook();
    await reader.open(book, 'en');
    await reader.goTo({ sectionIndex: 1, fragment: null });
    expect(reader.sectionIndex.value).toBe(1);
    expect(content().querySelector('.blank')).not.toBeNull();
  });

  it('stops at a section that holds only a picture', async () => {
    const { book } = fakeBook([SECTIONS[0]!, { html: '<img src="photo.png">', blocks: [] }, SECTIONS[2]!]);
    await reader.open(book, 'en');
    await reader.pageForward();
    expect(reader.sectionIndex.value).toBe(1);
    await reader.pageForward();
    expect(reader.sectionIndex.value).toBe(2);
  });

  it('drops a section that finishes loading after a newer navigation', async () => {
    const { book, hold } = fakeBook();
    await reader.open(book, 'en');
    const release = hold(2);
    const stale = reader.goTo({ sectionIndex: 2, fragment: null });
    expect(reader.busy.value).toBe(true);
    await reader.goTo({ sectionIndex: 1, fragment: null });
    release();
    await stale;
    expect(reader.sectionIndex.value).toBe(1);
    expect(words()).toEqual([]);
    expect(reader.busy.value).toBe(false);
  });

  it('tells the place chosen while its section loads, and none once it is shown', async () => {
    const { book, hold } = fakeBook();
    await reader.open(book, 'en');
    expect(reader.headedFor()).toBeNull();
    const release = hold(2);
    const loading = reader.goTo({ sectionIndex: 2, fragment: 'last' });
    expect(reader.headedFor()).toEqual({ sectionIndex: 2, scrollFraction: 0, fragment: 'last' });
    release();
    await loading;
    expect(reader.headedFor()).toBeNull();
    const releaseFirst = hold(0);
    const back = reader.returnTo({ sectionIndex: 0, scrollFraction: 0.5 });
    expect(reader.headedFor()).toMatchObject({ sectionIndex: 0, scrollFraction: 0.5 });
    releaseFirst();
    await back;
  });

  it('a link inside the book goes where it resolves; a web link opens a window', async () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    const { book } = fakeBook();
    await reader.open(book, 'en');
    fire(content().querySelector('a[href^="https"]')!, 'click');
    expect(open).toHaveBeenCalledWith('https://example.org', '_blank', 'noopener');
    fire(span('Onward'), 'click');
    expect(book.resolve).toHaveBeenCalledWith('ch3.xhtml', 0);
    await vi.waitFor(() => expect(reader.sectionIndex.value).toBe(2));
    expect(vocabulary.set).not.toHaveBeenCalled();
    open.mockRestore();
  });
});

// The sections hold 28, 0 and 11 characters of text (see text-lengths.test.ts for more).
describe('progress', () => {
  it('follows the section index and the scroll position, counting text', async () => {
    const { book } = fakeBook();
    await reader.open(book, 'en');
    await vi.waitFor(() => expect(reader.progress.value).toBe(0));
    await reader.pageForward();
    expect(reader.progress.value).toBeCloseTo(28 / 39);

    Object.defineProperty(scroller, 'scrollHeight', { configurable: true, value: 1100 });
    Object.defineProperty(scroller, 'clientHeight', { configurable: true, value: 100 });
    scroller.scrollTop = 500;
    scroller.dispatchEvent(new Event('scroll'));
    await vi.waitFor(() => expect(reader.progress.value).toBeCloseTo((28 + 5.5) / 39));
  });

  it('starts at a saved position, and is unknown after close', async () => {
    const { book } = fakeBook();
    await reader.open(book, 'en', { sectionIndex: 2, scrollFraction: 0 });
    await vi.waitFor(() => expect(reader.progress.value).toBeCloseTo(28 / 39));
    reader.close();
    expect(reader.progress.value).toBeNull();
  });
});

describe('right-to-left sections', () => {
  const RTL = [
    // With a Latin word: a block of Arabic letters only is in another language than this English book's, and has no
    // words to open on (foreign-blocks.ts).
    { html: '<div dir="rtl"><p>كلمة أخرى word</p></div>', blocks: ['كلمة أخرى word'] },
    { html: '<p>Hello</p>', blocks: ['Hello'] },
  ];

  beforeEach(() => {
    // jsdom does not compute direction from the dir attribute.
    vi.spyOn(window, 'getComputedStyle').mockImplementation(
      (el) => ({ direction: el.getAttribute('dir') === 'rtl' ? 'rtl' : 'ltr' }) as CSSStyleDeclaration,
    );
  });
  afterEach(() => vi.restoreAllMocks());

  it('rtl is true for a section whose content starts with a right-to-left element', async () => {
    const { book } = fakeBook(RTL);
    await reader.open(book, 'en');
    expect(reader.rtl.value).toBe(true);
    await reader.goTo({ sectionIndex: 1, fragment: null });
    expect(reader.rtl.value).toBe(false);
  });

  it('points the chapter buttons the way a right-to-left reader goes', async () => {
    const { book } = fakeBook(RTL);
    await reader.open(book, 'en');
    const start = host.shadowRoot!.querySelector<HTMLElement>('.hl-start-banner')!;
    const next = host.shadowRoot!.querySelector<HTMLElement>('.hl-start-next')!;
    const said = (button: HTMLElement) => [button.textContent, button.dataset.arrow];
    expect(said(start)).toEqual(['Previous section', 'right']);
    expect(said(next)).toEqual(['Next section', 'left']);
    await reader.goTo({ sectionIndex: 1, fragment: null });
    expect(said(start)).toEqual(['Previous section', 'left']);
    expect(said(next)).toEqual(['Next section', 'right']);
  });

  it('mirrors the edge taps', async () => {
    const { book } = fakeBook(RTL);
    await reader.open(book, 'en');
    vi.spyOn(content(), 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 100, 100));
    const forward = vi.spyOn(reader, 'pageForward').mockResolvedValue();
    const back = vi.spyOn(reader, 'pageBack').mockResolvedValue();
    const block = content().firstElementChild!;
    fire(block, 'click', { clientX: 5 });
    expect(forward).toHaveBeenCalledOnce();
    fire(block, 'click', { clientX: 95 });
    expect(back).toHaveBeenCalledOnce();

    await reader.goTo({ sectionIndex: 1, fragment: null });
    fire(content().firstElementChild!, 'click', { clientX: 95 });
    expect(forward).toHaveBeenCalledTimes(2);
  });
});

describe('a right-to-left language with no direction in the book', () => {
  const NO_DIR = [
    { html: '<p>كان الولد يجلس في الحديقة</p>', blocks: ['كان الولد يجلس في الحديقة'] },
    { html: '<div dir="ltr"><p>Hello</p></div>', blocks: ['Hello'] },
  ];

  beforeEach(() => {
    // jsdom does not compute direction: the nearest dir attribute, as the browser inherits it.
    vi.spyOn(window, 'getComputedStyle').mockImplementation(
      (el) => ({ direction: el.closest('[dir]')?.getAttribute('dir') === 'rtl' ? 'rtl' : 'ltr' }) as CSSStyleDeclaration,
    );
  });
  afterEach(() => vi.restoreAllMocks());

  it('runs an Arabic book right to left, and a section that says left to right as it says', async () => {
    const { book } = fakeBook(NO_DIR);
    await reader.open(book, 'ar');
    expect(content().dir).toBe('rtl');
    expect(reader.rtl.value).toBe(true);
    await reader.goTo({ sectionIndex: 1, fragment: null });
    expect(reader.rtl.value).toBe(false);
  });

  it('leaves the direction to the book in a left-to-right language, also after the language changes', async () => {
    const { book } = fakeBook(NO_DIR);
    await reader.open(book, 'ar');
    reader.setLanguage('en');
    expect(content().hasAttribute('dir')).toBe(false);
    expect(reader.rtl.value).toBe(false);
  });
});

describe('words and levels', () => {
  it('a level given to a word repaints and recounts', async () => {
    const { book } = fakeBook();
    await reader.open(book, 'en');
    await reader.setLevel(span('world'), reader.levelAfter(span('world')));
    expect(span('world').dataset.level).toBe('1');
    expect(vocabulary.set).toHaveBeenCalledWith('en', [{ word: 'world', level: 1 }]);
    expect(reader.counts.value).toEqual({ 0: 3, 1: 1, 2: 1 });
  });

  it('ignores vocabulary changes in another language', async () => {
    const { book } = fakeBook();
    await reader.open(book, 'en');
    await vocabulary.set('fr', [{ word: 'world', level: 2 }]);
    expect(span('world').dataset.level).toBe('0');
  });

  it('a long press defines the word and swallows the click and context menu that follow', async () => {
    const { book } = fakeBook();
    await reader.open(book, 'en');
    vi.useFakeTimers();
    const word = span('world');
    fire(word, 'pointerdown');
    vi.advanceTimersByTime(500);
    fire(word, 'contextmenu');
    fire(word, 'pointerup');
    fire(word, 'click');
    expect(onDefine).toHaveBeenCalledTimes(1);
    expect(onDefine).toHaveBeenCalledWith(word);
    expect(vocabulary.set).not.toHaveBeenCalled();
  });

  it('a press on a word shown as part of another is a press on that one', async () => {
    const { book } = fakeBook();
    await reader.open(book, 'en');
    answerShownAs((pressed) => (pressed === span('world') ? span('Hello') : pressed));
    vi.useFakeTimers();
    fire(span('world'), 'pointerdown');
    vi.advanceTimersByTime(500);
    fire(span('world'), 'pointerup');
    answerShownAs((pressed) => pressed);
    expect(onDefine).toHaveBeenCalledWith(span('Hello'));
  });

  it('moving during a press cancels the long press; a right-click defines', async () => {
    const { book } = fakeBook();
    await reader.open(book, 'en');
    vi.useFakeTimers();
    const word = span('world');
    fire(word, 'pointerdown', { clientX: 0, clientY: 0 });
    fire(word, 'pointermove', { clientX: 20, clientY: 0 });
    vi.advanceTimersByTime(600);
    expect(onDefine).not.toHaveBeenCalled();
    const menu = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    word.dispatchEvent(menu);
    expect(menu.defaultPrevented).toBe(true);
    expect(onDefine).toHaveBeenCalledTimes(1);
  });

  it('markSectionKnown sets the unknown words to known and returns their previous levels', async () => {
    const { book } = fakeBook();
    await reader.open(book, 'en');
    const { previous, kept } = await reader.markSectionKnown();
    expect(previous).toEqual([
      { word: 'world', level: 0 },
      { word: 'today', level: 0 },
      { word: 'onward', level: 0 },
      { word: 'site', level: 0 },
    ]);
    expect(kept).toBe(0);
    expect(reader.counts.value).toEqual({ 0: 0, 1: 0, 2: 5 });
  });

  it('Mark the rest leaves out words that look like names and word pieces glued to a picture letter (R20 L12)', async () => {
    detach();
    reader = createReader({ vocabulary, onDefine, ordinaryWord: (_language, printed) => !['Luis', 'Buby', 'I'].includes(printed) });
    detach = reader.mount({ scroller, host });
    const { book } = fakeBook([
      {
        html: '<p><img src="e.png" alt="E">ntre amigos, Luis vio a Buby I. Then they spoke. Then luck came.</p>',
        blocks: ['Entre amigos, Luis vio a Buby I. Then they spoke. Then luck came.'],
      },
    ]);
    await reader.open(book, 'en');
    const counted = await reader.countSectionUnknown();
    const { previous } = await reader.markSectionKnown();
    const marked = previous.map((p) => p.word);
    expect(marked).not.toContain('ntre');
    expect(marked).not.toContain('luis');
    expect(marked).not.toContain('buby');
    expect(marked).not.toContain('i');
    // An ordinary word printed with a capital only at a sentence's start is still a word.
    expect(marked).toContain('then');
    expect(marked).toContain('amigos');
    expect(counted).toBe(marked.length);
  });

  it('counts the words still unknown from the saved words once they are read, not from the page as first painted (R20 L6)', async () => {
    let loaded!: () => void;
    const late = fakeVocabulary();
    const levels = new Map<string, Level>();
    const reading = new Promise<void>((resolve) => (loaded = resolve));
    const slow = { ...late, load: () => reading, level: (_language: string, word: string) => levels.get(word) ?? 0 };
    detach();
    reader = createReader({ vocabulary: slow, onDefine });
    detach = reader.mount({ scroller, host });
    const { book } = fakeBook();
    await reader.open(book, 'en');
    const count = reader.countSectionUnknown();
    // The saved words arrive after the page was painted with every word unknown.
    for (const word of ['hello', 'world', 'today']) levels.set(word, 2);
    loaded();
    expect(await count).toBe(2);
  });

  it('markSectionKnown leaves learning words alone and counts them', async () => {
    const { book } = fakeBook();
    await reader.open(book, 'en');
    await reader.setLevel(span('today'), 1);
    await reader.setLevel(span('site'), 1);
    const { previous, kept } = await reader.markSectionKnown();
    expect(previous.map((p) => p.word)).toEqual(['world', 'onward']);
    expect(previous.every((p) => p.level === 0)).toBe(true);
    expect(kept).toBe(2);
    expect(span('today').dataset.level).toBe('1');
    expect(span('world').dataset.level).toBe('2');
    // Undo restores exactly what changed.
    await vocabulary.set('en', previous);
    expect(span('world').dataset.level).toBe('0');
    expect(span('today').dataset.level).toBe('1');
  });

  it('leaves names out of the counts and Mark known, keeps their level, and does not cycle them on a tap', async () => {
    const { setCorrections } = await import('../src/text/corrections');
    setCorrections('en', { joins: [], splits: [], forms: [], names: ['world', 'hello'] });
    try {
      const { book } = fakeBook();
      await reader.open(book, 'en');
      expect(span('world').dataset.name).toBe('');
      // hello (known) and world are names: today, onward and site are left.
      expect(reader.counts.value).toEqual({ 0: 3, 1: 0, 2: 0 });
      fire(span('world'), 'click');
      expect(vocabulary.set).not.toHaveBeenCalled();
      const { previous } = await reader.markSectionKnown();
      expect(previous.map((p) => p.word)).toEqual(['today', 'onward', 'site']);
      expect(span('world').dataset.level).toBe('0');
      expect(span('Hello').dataset.level).toBe('2');
      expect(reader.counts.value).toEqual({ 0: 0, 1: 0, 2: 3 });
      expect(reader.firstStop()).toBeNull();
    } finally {
      setCorrections('en', null);
    }
  });

  it('leaves grammar words out of the counts and Mark known, and does not cycle them on a tap', async () => {
    const { setAnalyser } = await import('../src/text/tokenizer');
    // hello and world are grammar words; the rest splits at what is not a letter.
    setAnalyser('en', {
      tokenize: (text) =>
        Array.from(text.matchAll(/\p{L}+|\P{L}+/gu), ([part]) =>
          !/\p{L}/u.test(part) ? { text: part, isWord: false } : { text: part, isWord: true, ...(/^(hello|world)$/i.test(part) && { isGrammar: true as const }) },
        ),
    });
    try {
      const { book } = fakeBook();
      await reader.open(book, 'en');
      expect(span('world').dataset.grammar).toBe('');
      expect(reader.counts.value).toEqual({ 0: 3, 1: 0, 2: 0 });
      fire(span('world'), 'click');
      expect(vocabulary.set).not.toHaveBeenCalled();
      const { previous } = await reader.markSectionKnown();
      expect(previous.map((p) => p.word)).toEqual(['today', 'onward', 'site']);
      expect(span('world').dataset.level).toBe('0');
      expect(reader.firstStop()).toBeNull();
    } finally {
      setAnalyser('en', null);
    }
  });

  it('a click on a word is told to the app, and changes no level by itself', async () => {
    const onTapWord = vi.fn();
    const other = createReader({ vocabulary, onDefine, onTapWord });
    const otherScroller = document.createElement('div');
    const otherHost = document.createElement('div');
    otherScroller.append(otherHost);
    document.body.append(otherScroller);
    const stop = other.mount({ scroller: otherScroller, host: otherHost });
    try {
      await other.open(fakeBook().book, 'en');
      const today = wordSpans(otherHost.shadowRoot!.querySelector<HTMLElement>('.book-content')!).find((s) => s.textContent === 'today')!;
      fire(today, 'click');
      expect(onTapWord).toHaveBeenCalledWith(today, false);
      expect(vocabulary.set).not.toHaveBeenCalled();
    } finally {
      stop();
      otherScroller.remove();
    }
  });
});

describe('a section that holds two chapters', () => {
  const CHAPTERS = [
    { html: '<h1>One</h1><p>alpha beta</p><h1 id="c2">Two</h1><p>gamma delta</p>', blocks: ['One', 'alpha beta', 'Two', 'gamma delta'] },
    { html: '<p>Three omega</p>', blocks: ['Three omega'] },
  ];
  const TOC: TocItem[] = [
    { label: 'Chapter 1', location: { sectionIndex: 0, fragment: null }, children: [] },
    { label: 'Chapter 2', location: { sectionIndex: 0, fragment: 'c2' }, children: [] },
    { label: 'Chapter 3', location: { sectionIndex: 1, fragment: null }, children: [] },
  ];
  const open = () => reader.open({ ...fakeBook(CHAPTERS).book, toc: TOC }, 'en');

  /** Lay the words out so that `text` is the first word on screen, and scroll. */
  function screenFrom(text: string) {
    vi.spyOn(scroller, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 100, 100));
    const spans = wordSpans(content());
    const first = spans.findIndex((s) => s.textContent === text);
    spans.forEach((s, i) => vi.spyOn(s, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, i < first ? -50 : 20, 30, 10)));
    scroller.dispatchEvent(new Event('scroll'));
  }

  it('names and counts the chapter on screen, following the scroll', async () => {
    await open();
    expect(reader.partLabel.value).toBe('Chapter 1');
    // "One alpha beta": "one" is unknown here.
    expect(reader.counts.value).toEqual({ 0: 3, 1: 0, 2: 0 });
    screenFrom('Two');
    await vi.waitFor(() => expect(reader.partLabel.value).toBe('Chapter 2'));
    expect(reader.counts.value).toEqual({ 0: 3, 1: 0, 2: 0 });
    await reader.setLevel(span('gamma'), 1);
    expect(reader.counts.value).toEqual({ 0: 2, 1: 1, 2: 0 });
    await reader.nextSection();
    expect(reader.partLabel.value).toBe('Chapter 3');
  });

  it('marks only the chapter on screen as known', async () => {
    await open();
    screenFrom('Two');
    const { previous } = await reader.markSectionKnown();
    expect(previous.map((p) => p.word)).toEqual(['two', 'gamma', 'delta']);
    expect(span('alpha').dataset.level).toBe('0');
    expect(reader.counts.value).toEqual({ 0: 0, 1: 0, 2: 3 });
  });

  it('crosses from the end of a chapter into the next one in the same section, then into the next section, and back', async () => {
    await open();
    screenFrom('beta');
    expect(reader.firstStop()?.span).toBe(span('beta'));
    expect(reader.wordBeside(span('beta'), 1)).toBeNull();
    expect(await reader.crossFrom(span('beta'), 1)).toEqual({ span: span('Two'), label: 'Chapter 2' });
    expect(await reader.crossFrom(span('Two'), -1)).toEqual({ span: span('beta'), label: 'Chapter 1' });
    const next = await reader.crossFrom(span('delta'), 1);
    expect(reader.sectionIndex.value).toBe(1);
    expect(next).toEqual({ span: span('Three'), label: 'Chapter 3' });
    const back = await reader.crossFrom(span('Three'), -1);
    expect(reader.sectionIndex.value).toBe(0);
    expect(back?.span).toBe(span('delta'));
  });

  it('keeps the last chapter when no word is on screen below it (a picture at the end), so Mark known marks that one', async () => {
    await open();
    screenFrom('gamma');
    await vi.waitFor(() => expect(reader.partLabel.value).toBe('Chapter 2'));
    // Every word above the screen.
    for (const s of wordSpans(content())) vi.spyOn(s, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, -50, 30, 10));
    scroller.dispatchEvent(new Event('scroll'));
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(reader.partLabel.value).toBe('Chapter 2');
    const { previous } = await reader.markSectionKnown();
    expect(previous.map((p) => p.word)).toEqual(['two', 'gamma', 'delta']);
  });

  it('finds the word beside a word as the word-by-word mode would, within its chapter, and says whether it is on screen', async () => {
    await open();
    await vocabulary.set('en', [{ word: 'beta', level: 2 }]);
    screenFrom('alpha');
    // "gamma" and the words after it lie below the screen.
    for (const s of wordSpans(content()).slice(4)) vi.spyOn(s, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 300, 30, 10));
    // The known "beta" is passed over; "Two" begins Chapter 2, so Chapter 1 ends after "beta".
    expect(reader.wordBeside(span('alpha'), 1)).toBeNull();
    // "One" is above the screen.
    expect(reader.wordBeside(span('alpha'), -1)).toBe(span('One'));
    expect(reader.wordBeside(span('One'), 1)).toBe(span('alpha'));
    expect(reader.wordBeside(span('Two'), 1)).toBe(span('gamma'));
    expect(reader.wordBeside(span('Two'), -1)).toBeNull();
    // With known words included, as "Stop at known words too" switches.
    expect(reader.wordBeside(span('alpha'), 1, 'every')).toBe(span('beta'));
    // A span that is not a word of the shown section.
    expect(reader.wordBeside(document.createElement('span'), 1)).toBeNull();
  });

  it('skips a chapter with no word to stop at', async () => {
    await open();
    await vocabulary.set('en', ['two', 'gamma', 'delta'].map((word) => ({ word, level: 2 as const })));
    const next = await reader.crossFrom(span('beta'), 1);
    expect(reader.sectionIndex.value).toBe(1);
    expect(next?.span.textContent).toBe('Three');
  });

  it('finds the word on the next or previous line, nearest along the line, within the chapter', async () => {
    await open();
    vi.spyOn(scroller, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 400));
    // One: line 0. alpha beta: line 1. Two: line 2. gamma delta: line 3.
    const place: Record<string, [number, number]> = { One: [0, 0], alpha: [0, 20], beta: [100, 20], Two: [0, 40], gamma: [0, 60], delta: [100, 60] };
    for (const s of wordSpans(content())) vi.spyOn(s, 'getBoundingClientRect').mockReturnValue(new DOMRect(place[s.textContent!]![0], place[s.textContent!]![1], 30, 10));
    expect(reader.wordOnLine(span('One'), 1)).toBe(span('alpha'));
    expect(reader.wordOnLine(span('beta'), -1)).toBe(span('One'));
    // Chapter 1 ends after beta.
    expect(reader.wordOnLine(span('beta'), 1)).toBeNull();
    expect(reader.wordOnLine(span('Two'), 1)).toBe(span('gamma'));
    // Nearest to the word the steps began at, when it is given.
    expect(reader.wordOnLine(span('Two'), 1, 'not-known', span('beta'))).toBe(span('delta'));
  });

  it('takes a word broken over two lines as on the line where it begins, and passes over words that are not shown', async () => {
    await open();
    vi.spyOn(scroller, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 400));
    const boxes: Record<string, DOMRect[]> = {
      Two: [new DOMRect(0, 40, 30, 10)],
      gamma: [new DOMRect(300, 40, 30, 10), new DOMRect(0, 60, 30, 10)],
      delta: [new DOMRect(40, 60, 30, 10)],
    };
    for (const s of wordSpans(content())) vi.spyOn(s, 'getClientRects').mockReturnValue((boxes[s.textContent!] ?? []) as unknown as DOMRectList);
    expect(reader.wordOnLine(span('Two'), 1)).toBe(span('delta'));
    boxes.gamma = [];
    vi.spyOn(span('gamma'), 'getClientRects').mockReturnValue([] as unknown as DOMRectList);
    expect(reader.wordOnLine(span('Two'), 1)).toBe(span('delta'));
  });

  it('starts at the word the panel was closed on while it is on screen, or at the next one to stop at', async () => {
    await open();
    screenFrom('One');
    reader.stepsStartAt(span('beta'));
    expect(reader.firstStop()?.span).toBe(span('beta'));
    await vocabulary.set('en', [{ word: 'beta', level: 2 }]);
    expect(reader.firstStop()?.span).toBe(span('Two'));
  });
});

describe('crossing into a section with no word to stop at', () => {
  const PICTURE = { html: '<p><img src="x.png" alt=""></p>', blocks: [] };
  const sections = [
    { html: '<p>alpha beta</p>', blocks: ['alpha beta'] },
    PICTURE,
    { html: '<p>hello hello</p>', blocks: ['hello hello'] },
    { html: '<p>gamma delta</p>', blocks: ['gamma delta'] },
  ];

  it('goes on past a picture and a section of known words, in both directions, without showing them', async () => {
    const { book } = fakeBook(sections);
    await reader.open(book, 'en');
    const next = await reader.crossFrom(span('beta'), 1);
    expect(reader.sectionIndex.value).toBe(3);
    expect(next?.span.textContent).toBe('gamma');
    const back = await reader.crossFrom(span('gamma'), -1);
    expect(reader.sectionIndex.value).toBe(0);
    expect(back?.span.textContent).toBe('beta');
  });

  it('stops at known words when they are included', async () => {
    const { book } = fakeBook(sections);
    await reader.open(book, 'en');
    const next = await reader.crossFrom(span('beta'), 1, 'every');
    expect(reader.sectionIndex.value).toBe(2);
    expect(next?.span.textContent).toBe('hello');
  });

  it('stays on the last word at the end of the book, and on the first at its start', async () => {
    const { book } = fakeBook([sections[0]!, PICTURE, sections[2]!]);
    await reader.open(book, 'en');
    const word = span('beta');
    expect(await reader.crossFrom(word, 1)).toBeNull();
    expect(reader.sectionIndex.value).toBe(0);
    expect(span('beta')).toBe(word);
    expect(await reader.crossFrom(word, -1)).toBeNull();
    expect(reader.sectionIndex.value).toBe(0);
  });
});

describe('where the word-by-word mode starts, and crossing sections', () => {
  it('starts at the word last clicked', async () => {
    const { book } = fakeBook();
    await reader.open(book, 'en');
    reader.stepsStartAt(span('today'));
    expect(reader.firstStop()?.span.textContent).toBe('today');
  });

  it('starts at the first word on screen when a later word sits higher (columns, floats)', async () => {
    const { book } = fakeBook([{ html: '<p>aa bb cc dd</p>', blocks: ['aa bb cc dd'] }]);
    await reader.open(book, 'en');
    vi.spyOn(scroller, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 100, 100));
    // aa is above the screen, bb in a second column below it, cc and dd on screen.
    const tops: Record<string, number> = { aa: -50, bb: 300, cc: 20, dd: 40 };
    for (const s of wordSpans(content())) vi.spyOn(s, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, tops[s.textContent!], 30, 10));
    expect(reader.firstStop()?.span.textContent).toBe('cc');
  });

  it('continues into the next section with words, and back into the previous one', async () => {
    const { book } = fakeBook();
    await reader.open(book, 'en');
    expect(reader.firstStop()?.span.textContent).toBe('world');
    expect(reader.wordBeside(span('site'), 1)).toBeNull();
    const next = await reader.crossFrom(span('site'), 1);
    expect(reader.sectionIndex.value).toBe(2);
    expect(next?.span.textContent).toBe('again');
    const back = await reader.crossFrom(next!.span, -1);
    expect(reader.sectionIndex.value).toBe(0);
    expect(back?.span.textContent).toBe('site');
  });
});


describe('The end of a chapter', () => {
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
  let shown: (number | null)[];
  let row: HTMLElement;

  beforeEach(() => {
    detach();
    shown = [];
    reader = createReader({
      vocabulary,
      onDefine,
      chapterEnd: (doc) => {
        row = doc.createElement('div');
        row.className = 'chapter-end';
        return { row, show: (index) => shown.push(index) };
      },
    });
    detach = reader.mount({ scroller, host });
  });

  it('sits after the text and before "Go on to …", and is told the section shown', async () => {
    const { book } = fakeBook();
    await reader.open(book, 'en');
    await settle();
    expect(row.previousElementSibling).toBe(content());
    expect(row.nextElementSibling!.classList.contains('hl-banner-row-end')).toBe(true);
    expect(shown.at(-1)).toBe(0);
    // "Go on to …" is the only button below the text.
    expect([...row.nextElementSibling!.querySelectorAll('button')].map((b) => b.className)).toEqual(['hl-app-text hl-banner hl-end-banner']);
  });

  it('takes the bottom row away at the end of the book', async () => {
    const { book } = fakeBook();
    await reader.open(book, 'en');
    await reader.goTo({ sectionIndex: 2, fragment: null });
    const endRow = row.nextElementSibling as HTMLElement;
    await vi.waitFor(() => expect(endRow.hidden).toBe(true));
  });

  it('counts only words still at unknown, and marks them', async () => {
    const { book } = fakeBook();
    await reader.open(book, 'en');
    await reader.setLevel(span('world'), 1);
    expect(await reader.countSectionUnknown(true)).toBe(3);
    await reader.markSectionKnown(true);
    expect(await reader.countSectionUnknown(true)).toBe(0);
    expect(span('world').dataset.level).toBe('1');
  });
});
