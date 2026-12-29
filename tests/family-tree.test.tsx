import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FamilyTree } from '../src/app/components/vocab/FamilyTree';
import type { RootsData } from '../src/families/families';
import type { Book } from '../src/types';
import { ARABIC, JAPANESE, KOREAN, SPANISH } from './family-fixtures';
import { showsHanja } from '../src/app/state';
import { pickSense } from '../src/app/sense-picks';
import { likelyChoice, wordChoices } from '../src/families/word-choice';

// The table of forms: "hicimos" is a form of hacer only (story CH8 data, here a stand-in).
vi.mock('../src/forms/paradigms', async (actual) => ({
  ...(await actual<typeof import('../src/forms/paradigms')>()),
  loadParadigms: vi.fn(async () => ({ of: () => [], lemmasOf: (form: string) => ({ hicimos: ['hacer'], kon: ['ko'] })[form] ?? [] })),
}));
vi.mock('../src/dictionary/lookup', () => ({ lookupWord: vi.fn(async () => ({ ok: false, reason: 'not-found' })), fetchLemmas: vi.fn(async () => new Map()) }));

afterEach(() => {
  cleanup();
  showsHanja.value = null;
});

/** A place on a page already read. */
const READ = { section: 0, share: 0, isRead: true };

function renderTree(props: Partial<Parameters<typeof FamilyTree>[0]> = {}) {
  const onOpenEntry = vi.fn();
  render(
    <FamilyTree
      data={SPANISH}
      word="hacer"
      language="es"
      book={null}
      splitting={0}
      position={null}
      bookWords={null}
      isRead={null}
      chapterOf={null}
      placesOf={() => (word) => (word === 'rehacer' ? READ : undefined)}
      groupOf={(word) => ({ key: word, words: [{ word, level: 0 }] })}
      onOpenEntry={onOpenEntry}
      {...props}
    />,
  );
  return { onOpenEntry };
}

/** The circle of a word of the tree. */
function circle(word: string): HTMLElement {
  return [...document.querySelectorAll<HTMLElement>('.vb-node')].find((node) => node.querySelector('.vb-node-word')?.textContent === word)!;
}

const card = () => document.querySelector('.vb-family-card');
const top = () => document.querySelector('.vb-family-top')!;
const relatives = () => [...document.querySelectorAll('.vb-tree-relatives .vb-node-word')].map((node) => node.textContent);
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
/** A book with nothing in it but its table of contents: enough for what is said of the book. */
const BOOK = { title: 'b', author: '', language: 'es', sections: [], toc: [] } as unknown as Book;

describe('a word\'s family tree', () => {
  it("shows a word saved as printed the family of the one dictionary word whose table of forms holds it", async () => {
    renderTree({ word: 'hicimos' });
    await waitFor(() => expect(circle('hacer')?.classList.contains('vb-node-centre')).toBe(true));
    press('Other words');
    expect(relatives()).toContain('deshacer');
  });

  it('puts the word in the middle and the words read around it, with the shared part in bold', () => {
    renderTree();
    expect(relatives()).toEqual(['rehacer']);
    expect(circle('rehacer').querySelector('b')?.textContent).toBe('hac');
    expect(circle('hacer').classList.contains('vb-node-centre')).toBe(true);
    expect(circle('rehacer').querySelector('.vb-node-gloss')?.textContent).toBe('redo');
    // The definition is English inside a section in the book's language: the browser divides long words by its rules.
    expect(circle('rehacer').querySelector('.vb-node-gloss')?.getAttribute('lang')).toBe('en');
    expect(top().textContent).toBe('Words built from hacer.');
  });

  it('has a button for each group of words, and starts on the first with any', () => {
    renderTree({ book: BOOK, bookWords: new Map() });
    const buttons = () => [...screen.getByRole('group', { name: 'Which words' }).querySelectorAll('button')];
    expect(buttons().map((button) => button.textContent)).toEqual(['You have read', 'Later in this book', 'Not in this book']);
    expect(buttons().map((button) => button.disabled)).toEqual([false, true, false]);
    press('Not in this book');
    expect(relatives()).toEqual(['deshacer', 'quehacer']);
    cleanup();
    renderTree({ book: BOOK, bookWords: new Map(), placesOf: () => () => undefined });
    expect(buttons().map((button) => button.getAttribute('aria-pressed'))).toEqual(['false', 'false', 'true']);
    cleanup();
    // With no book open, no word can be missing from it.
    renderTree();
    expect(buttons().at(-1)!.textContent).toBe('Other words');
  });

  it('shows a pressed word on a card, until its circle, the cross, Escape or an empty place is pressed', () => {
    const { onOpenEntry } = renderTree({ book: BOOK, bookWords: new Map() });
    press('Not in this book');
    fireEvent.click(circle('deshacer'));
    expect(circle('deshacer').getAttribute('aria-pressed')).toBe('true');
    expect(card()!.textContent).toContain('to undo');
    expect(card()!.querySelector('.vb-family-card-where')?.textContent?.replace(/\s+/g, ' ')).toBe('des- reverseThis word is not in this book.');
    // Its page opens on the definition the family file gives it.
    press('Open page');
    expect(onOpenEntry).toHaveBeenCalledWith('deshacer', 'to undo');
    for (const close of [() => fireEvent.click(circle('deshacer')), () => press('Close'), () => fireEvent.keyDown(window, { key: 'Escape' }), () => fireEvent.click(document.querySelector('.vb-tree')!)]) {
      expect(card()).not.toBeNull();
      close();
      expect(card()).toBeNull();
      fireEvent.click(circle('deshacer'));
    }
    press('You have read');
    expect(card()).toBeNull();
  });

  it('says nothing of the words until the book has been read through', () => {
    renderTree({ book: BOOK });
    expect(document.querySelector('.vb-family')?.textContent).toBe('Finding the words in this book…');
  });

  it('says that a word comes later in the book, without its sentence', () => {
    renderTree({ book: BOOK, bookWords: new Map(), placesOf: () => (word) => (word === 'rehacer' ? { section: 5, share: 0, isRead: false } : undefined) });
    expect(relatives()).toEqual(['rehacer']);
    fireEvent.click(circle('rehacer'));
    expect(card()!.textContent).toContain('This word is in a part of the book you have not read yet.');
    expect(card()!.querySelector('.vb-family-card-sentence')).toBeNull();
  });

  it('gives the last circle of a big family to "N more", which shows the next words in the circles', () => {
    const big: RootsData = { ...SPANISH, families: { hacer: ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7'] } };
    renderTree({ data: big, placesOf: () => () => undefined });
    expect(relatives()).toEqual(['a1', 'a2', 'a3', 'a4', 'a5', '2 more']);
    press('2 more');
    expect(relatives()).toEqual(['a6', 'a7', 'Back']);
    press('Back');
    expect(relatives()).toHaveLength(6);
  });

  it('says so for a word without a family', () => {
    renderTree({ word: 'perro' });
    expect(document.querySelector('.vb-family')?.textContent).toBe('No family is known for this word.');
  });
});

describe('a Korean family tree', () => {
  it('shows each word\'s Hanja to a reader who reads them, and the other syllable of a pressed word', () => {
    showsHanja.value = true;
    renderTree({ data: KOREAN, word: '학교', language: 'ko', placesOf: () => () => READ });
    expect(circle('학생').querySelector('.vb-node-hanja')?.textContent).toBe('學生');
    expect(circle('학생').querySelector('.vb-node-hanja b')?.textContent).toBe('學');
    fireEvent.click(circle('학생'));
    expect(card()!.querySelector('.vb-family-card-where')?.textContent).toBe('생 生');
  });
});

describe("a Korean tree for a reader who doesn't read hanja", () => {
  it('shows no hanja in the circles', () => {
    renderTree({ data: KOREAN, word: '학교', language: 'ko', placesOf: () => () => READ });
    expect(circle('학생').querySelector('.vb-node-hanja')).toBeNull();
  });
});

describe('the parts above the tree (WP3)', () => {
  const parts = () => [...document.querySelectorAll<HTMLButtonElement>('.vb-parts > button')];

  it("shows a split word's parts, its own family's part chosen, and a part no other word shares greyed out", () => {
    renderTree({ word: 'deshacer' });
    expect(parts().map((part) => part.textContent)).toEqual(['des-reverse', 'hacerto do']);
    expect(parts().map((part) => part.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
    expect(parts()[0]!.disabled).toBe(true);
    expect(circle('deshacer').classList.contains('vb-node-centre')).toBe(true);
  });

  it('grows the family from a chosen Korean syllable, and leaves the word itself out', () => {
    renderTree({ data: KOREAN, word: '학생', language: 'ko', placesOf: () => () => READ });
    // No hanja for a reader who has not said they read them, and no example while the reader has none.
    expect(parts().map((part) => part.textContent)).toEqual(['학', '생']);
    expect(parts()[0]!.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(parts()[1]!);
    expect(parts()[1]!.getAttribute('aria-pressed')).toBe('true');
    expect([...document.querySelectorAll('.vb-tree-relatives .vb-node-word')].map((node) => node.textContent)).toEqual(['생일']);
  });

  it('shows no parts for a word that is not split', () => {
    renderTree();
    expect(parts()).toEqual([]);
  });
});

describe('an Arabic family tree (WF5)', () => {
  it('sets the root over the tree, not as a row to pick from, and draws its letters dark inside each word with its vowels', () => {
    renderTree({ data: ARABIC, word: 'كتاب', language: 'ar', placesOf: () => () => READ });
    expect(document.querySelector('.vb-parts')).toBeNull();
    expect(document.querySelector('.vb-root-letters')?.textContent).toBe('ك ت ب');
    expect(document.querySelector('.vb-root-as')?.textContent).toBe('Root, as in كَتَبَ to write');
    const library = circle('مَكْتَبَة');
    expect([...library.querySelectorAll('.vb-node-word b')].map((b) => b.textContent)).toEqual(['كْ', 'تَ', 'بَ']);
    expect([...library.querySelectorAll('.vb-node-word .vb-rest')].map((rest) => rest.textContent)).toEqual(['مَ', 'ة']);
    expect(circle('كِتَاب').classList.contains('vb-node-centre')).toBe(true);
  });

  it("shows a tapped relative with its vowels, and no other parts", () => {
    renderTree({ data: ARABIC, word: 'كتاب', language: 'ar', placesOf: () => () => READ });
    fireEvent.click(circle('كَاتِب'));
    expect(card()!.querySelector('.vb-family-card-word')?.textContent).toBe('كَاتِبwriter');
    expect(card()!.querySelector('.vb-family-card-where')?.textContent).toBe('');
  });
});

describe('a Chinese or Japanese family tree (WF6)', () => {
  const parts = () => [...document.querySelectorAll<HTMLButtonElement>('.vb-parts > button')];

  it("offers the word's characters, each with its reading in the word and a meaning only where one fits", () => {
    renderTree({ data: JAPANESE, word: '学校', language: 'ja', placesOf: () => () => READ });
    expect(parts().map((part) => part.textContent)).toEqual(['学がっ · learning', '校こう']);
    expect(parts()[0]!.getAttribute('aria-pressed')).toBe('true');
    expect(relatives()).toEqual(['大学', '学ぶ']);
    fireEvent.click(parts()[1]!);
    expect(relatives()).toEqual(['高校']);
  });

  it('writes each word\'s reading in its circle', () => {
    renderTree({ data: JAPANESE, word: '学校', language: 'ja', placesOf: () => () => READ });
    expect(circle('大学').querySelector('.vb-node-reading')?.textContent).toBe('だいがく');
    expect(circle('大学').querySelector('.vb-node-word b')?.textContent).toBe('学');
  });

  it("shows a pressed word's other character", () => {
    renderTree({ data: JAPANESE, word: '大学', language: 'ja', placesOf: () => () => READ });
    fireEvent.click(circle('学校'));
    expect(card()!.querySelector('.vb-family-card-where')?.textContent?.replace(/\s+/g, ' ').trim()).toBe('校 こう');
  });

  it("adds the book's own words with the character, but not the word whose page it is", () => {
    const bookWords = new Map(['大学', '学校', '校庭'].map((word) => [word, 1]));
    renderTree({ data: JAPANESE, word: '学校', language: 'ja', bookWords, placesOf: () => () => READ });
    fireEvent.click(parts()[1]!);
    expect(relatives()).toEqual(['高校', '校庭']);
  });

  it('gives a single character the family of the words written with it, and no parts row', () => {
    renderTree({ data: JAPANESE, word: '食', language: 'ja', placesOf: () => () => READ });
    expect(parts()).toEqual([]);
    expect(relatives()).toEqual(['食べる', '食事']);
    expect(top().textContent).toBe('Words written with 食.');
  });
});

/** Swedish "kon" is a word of its own (a cone) and a form of "ko" (a cow): two families. */
const SWEDISH: RootsData = {
  format: 1,
  kind: 'roots',
  words: {
    kon: { g: 'cone' },
    konisk: { g: 'conical' },
    ko: { g: 'cow' },
    kalv: { g: 'calf' },
    komjölk: { g: "cow's milk" },
  },
  families: { kon: ['konisk'], ko: ['komjölk'] },
  roots: { konisk: 'kon', komjölk: 'ko' },
  stems: {},
  affixes: {},
};

describe('a printed word that is two dictionary words', () => {
  it('offers both as a pick-one row, starting on the word itself, and grows the chosen one\'s family', async () => {
    renderTree({ data: SWEDISH, word: 'kon', language: 'sv' });
    const row = await screen.findByRole('group', { name: 'Which word this is' });
    expect([...row.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['koncone', 'kocow']);
    expect(circle('kon').classList.contains('vb-node-centre')).toBe(true);
    fireEvent.click(row.querySelectorAll('button')[1]!);
    expect(circle('ko').classList.contains('vb-node-centre')).toBe(true);
    expect(circle('komjölk')).toBeTruthy();
    expect(row.querySelectorAll('button')[1]!.getAttribute('aria-pressed')).toBe('true');
  });

  it('starts on the word the reader\'s picked meaning names', async () => {
    pickSense('sv', 'kon', 'definite singular of ko');
    renderTree({ data: SWEDISH, word: 'kon', language: 'sv' });
    await screen.findByRole('group', { name: 'Which word this is' });
    expect(circle('ko').classList.contains('vb-node-centre')).toBe(true);
  });

  it('reads the likely word off the sentence\'s translation, else keeps the word itself', () => {
    const choices = wordChoices(SWEDISH, 'kon', ['ko']);
    expect(likelyChoice(choices, null, { whole: 'The cow ate grass.', own: ['cow'], to: 'en' })).toBe(1);
    expect(likelyChoice(choices, null, { whole: 'A cone of ice cream.', own: ['cone'], to: 'en' })).toBe(0);
    expect(likelyChoice(choices, null, null)).toBe(0);
    expect(likelyChoice(choices, 'cow', null)).toBe(1);
  });

  it('offers nothing when the forms are of one family', () => {
    expect(wordChoices(SWEDISH, 'konisk', ['kon'])).toHaveLength(1);
    expect(wordChoices(SPANISH, 'hicimos', ['hacer'])).toHaveLength(1);
  });
});
