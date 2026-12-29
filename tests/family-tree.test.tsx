import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FamilyTree } from '../src/app/components/vocab/FamilyTree';
import type { RootsData } from '../src/families/families';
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

const panel = () => document.querySelector('.vb-tpanel')!;

describe('a word\'s family tree', () => {
  it("shows a word saved as printed the family of the one dictionary word whose table of forms holds it", async () => {
    renderTree({ word: 'hicimos' });
    await waitFor(() => expect(circle('hacer')?.classList.contains('vb-node-centre')).toBe(true));
    expect([...document.querySelectorAll('.vb-tree-relatives .vb-node-word')].map((node) => node.textContent)).toContain('deshacer');
  });

  it('puts the word in the middle and its relatives around it, those met first, with the shared part in bold', () => {
    renderTree();
    const words = [...document.querySelectorAll('.vb-tree-relatives .vb-node-word')].map((node) => node.textContent);
    expect(words).toEqual(['rehacer', 'deshacer', 'quehacer']);
    expect(circle('rehacer').classList.contains('vb-node-unmet')).toBe(false);
    expect(circle('deshacer').classList.contains('vb-node-unmet')).toBe(true);
    expect(circle('deshacer').querySelector('b')?.textContent).toBe('hac');
    expect(circle('hacer').classList.contains('vb-node-centre')).toBe(true);
    expect(circle('rehacer').querySelector('.vb-node-gloss')?.textContent).toBe('to redo');
    // The definition is English inside a section in the book's language: the browser divides long words by its rules.
    expect(circle('rehacer').querySelector('.vb-node-gloss')?.getAttribute('lang')).toBe('en');
    // A relative not met and without a level wears no mark yet.
    expect(circle('deshacer').querySelector('.panel-word.vb-unmarked')).toBeTruthy();
  });

  it('says under it what the family shares, and shows a tapped relative there instead, until the middle word is tapped', () => {
    const { onOpenEntry } = renderTree();
    expect(panel().textContent).toContain('What the family shares');
    expect(panel().querySelector('.vb-tp-shared')?.textContent).toBe('hac');
    // Where the word came from is drawn in the page's top bar now (WH3), so the family panel does not say it again.
    expect(panel().textContent).not.toContain('From Old Spanish fazer.');
    fireEvent.click(circle('deshacer'));
    expect(circle('deshacer').getAttribute('aria-pressed')).toBe('true');
    expect(panel().querySelector('.vb-tp-gloss')?.textContent).toBe('to undo');
    // Its parts as the low word panel shows them, one split and one look everywhere (walkthrough, root cause 5).
    expect(panel().querySelector('.vb-tp-parts')?.textContent?.replace(/\s+/g, ' ').trim()).toBe('des-reverse+hacerto do');
    fireEvent.click(screen.getByRole('button', { name: 'Open entry' }));
    // Its page opens on the definition the family file gives it.
    expect(onOpenEntry).toHaveBeenCalledWith('deshacer', 'to undo');
    fireEvent.click(circle('hacer'));
    expect(panel().textContent).toContain('What the family shares');
  });

  it('gives the last circle of a big family to "N more", which lists the rest in the panel', () => {
    const big: RootsData = { ...SPANISH, families: { hacer: ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7'] } };
    renderTree({ data: big, placesOf: () => () => undefined });
    expect(document.querySelectorAll('.vb-tree-relatives .vb-node')).toHaveLength(6);
    fireEvent.click(screen.getByRole('button', { name: /^2 more/ }));
    const chips = [...panel().querySelectorAll('.vb-chip')].map((chip) => chip.textContent);
    expect(chips).toEqual(['a6', 'a7']);
    fireEvent.click(panel().querySelector('.vb-chip')!);
    expect(screen.getByRole('button', { name: 'Back to the other 2 words' })).toBeTruthy();
  });

  it('says so for a word without a family', () => {
    renderTree({ word: 'perro' });
    expect(document.querySelector('.vb-family')?.textContent).toBe('No family is known for this word.');
  });
});

describe('a Korean family tree', () => {
  it('shows each word\'s Hanja to a reader who reads them, and leads through a relative\'s other syllable to that family, with a trail back', () => {
    showsHanja.value = true;
    renderTree({ data: KOREAN, word: '학교', language: 'ko', placesOf: () => () => READ });
    expect(panel().querySelector('.vb-tp-shared')?.textContent).toBe('학 學');
    expect(circle('학생').querySelector('.vb-node-hanja')?.textContent).toBe('學生');
    expect(circle('학생').querySelector('.vb-node-hanja b')?.textContent).toBe('學');
    fireEvent.click(circle('학생'));
    fireEvent.click(screen.getByRole('button', { name: 'All 생 words' }));
    expect(circle('학생').classList.contains('vb-node-centre')).toBe(true);
    expect([...document.querySelectorAll('.vb-tree-relatives .vb-node-word')].map((node) => node.textContent)).toEqual(['생일']);
    const trail = screen.getByRole('navigation', { name: 'Families you looked at' });
    expect(trail.textContent).toBe('학교학생 (생)');
    fireEvent.click(screen.getByRole('button', { name: '학교' }));
    expect(circle('학교').classList.contains('vb-node-centre')).toBe(true);
    expect(screen.queryByRole('navigation', { name: 'Families you looked at' })).toBeNull();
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
    expect(panel().textContent).toContain('The dark letters in each word are the root ك ت ب.');
  });

  it("shows a tapped relative with its vowels, and no 'built from' line", () => {
    renderTree({ data: ARABIC, word: 'كتاب', language: 'ar', placesOf: () => () => READ });
    fireEvent.click(circle('كَاتِب'));
    expect(panel().querySelector('.vb-tp-word')?.textContent).toBe('كَاتِب');
    expect(panel().querySelector('.vb-tp-gloss')?.textContent).toBe('writer');
    expect(panel().textContent).not.toContain('Built from');
  });
});

describe('a Chinese or Japanese family tree (WF6)', () => {
  const parts = () => [...document.querySelectorAll<HTMLButtonElement>('.vb-parts > button')];
  const relatives = () => [...document.querySelectorAll('.vb-tree-relatives .vb-node-word')].map((node) => node.textContent);

  it("offers the word's characters, each with its reading in the word and a meaning only where one fits", () => {
    renderTree({ data: JAPANESE, word: '学校', language: 'ja', placesOf: () => () => READ });
    expect(parts().map((part) => part.textContent)).toEqual(['学がっ · learning', '校こう']);
    expect(parts()[0]!.getAttribute('aria-pressed')).toBe('true');
    expect(relatives()).toEqual(['大学', '学ぶ']);
    fireEvent.click(parts()[1]!);
    expect(relatives()).toEqual(['高校']);
  });

  it('writes each word\'s reading in its circle, and says what the family shares', () => {
    renderTree({ data: JAPANESE, word: '学校', language: 'ja', placesOf: () => () => READ });
    expect(circle('大学').querySelector('.vb-node-reading')?.textContent).toBe('だいがく');
    expect(circle('大学').querySelector('.vb-node-word b')?.textContent).toBe('学');
    expect(panel().querySelector('.vb-tp-shared')?.textContent).toBe('学 がっ');
    expect(panel().querySelector('.vb-tp-note')?.textContent).toBe('Every word here is written with 学, a character that means "learning".');
  });

  it("leads through a relative's other character to that family", () => {
    renderTree({ data: JAPANESE, word: '大学', language: 'ja', placesOf: () => () => READ });
    fireEvent.click(circle('学校'));
    expect(panel().querySelector('.vb-tp-how')?.textContent).toContain('学 がっ "learning" + 校 こう');
    fireEvent.click(screen.getByRole('button', { name: 'All 校 words' }));
    expect(circle('学校').classList.contains('vb-node-centre')).toBe(true);
    expect(relatives()).toEqual(['高校']);
  });

  it("adds the book's own words with the character, but not the word whose page it is", () => {
    const bookWords = new Map(['大学', '学校', '校庭'].map((word) => [word, 1]));
    renderTree({ data: JAPANESE, word: '大学', language: 'ja', bookWords, placesOf: () => () => READ });
    expect(relatives()).toEqual(['学校', '学ぶ']);
    fireEvent.click(circle('学校'));
    fireEvent.click(screen.getByRole('button', { name: 'All 校 words' }));
    expect(relatives()).toEqual(['高校', '校庭']);
  });

  it('gives a single character the family of the words written with it, and no parts row', () => {
    renderTree({ data: JAPANESE, word: '食', language: 'ja', placesOf: () => () => READ });
    expect(parts()).toEqual([]);
    expect(relatives()).toEqual(['食べる', '食事']);
    expect(panel().querySelector('.vb-tp-note')?.textContent).toBe('Every word here is written with 食.');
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
