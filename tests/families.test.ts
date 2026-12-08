import { describe, expect, it, vi } from 'vitest';
import { FAMILY_LANGUAGES, familyOf, forgetFamilies, lettersFamily, loadFamilies, splitShared, syllableFacts, syllablesOf } from '../src/families/families';
import { arrange, branch, centrePlace, circleGloss, howBuilt, ringPlaces, TREE_PLACES } from '../src/families/tree';
import { ARABIC, KOREAN, SPANISH } from './family-fixtures';

describe('a word\'s family, built from a root', () => {
  it('is the root and the words built from it, around the word', () => {
    const family = familyOf(SPANISH, 'deshacer')!;
    expect(family.key).toBe('hacer');
    expect(family.centre).toEqual({ word: 'deshacer', g: 'to undo', p: ['des-', 'hacer'] });
    expect(family.relatives.map((r) => r.word)).toEqual(['hacer', 'rehacer', 'quehacer']);
    expect(family.shared).toBe('hac');
    expect(family.about).toEqual({ root: 'hacer', etymology: 'From Old Spanish fazer' });
    expect(familyOf(SPANISH, 'hacer')!.relatives.map((r) => r.word)).toEqual(['deshacer', 'rehacer', 'quehacer']);
  });

  it('is none for a word the file says nothing about', () => {
    expect(familyOf(SPANISH, 'perro')).toBeNull();
  });
});

describe('a German word\'s family, written with a capital in the file', () => {
  const GERMAN = {
    format: 1 as const,
    kind: 'roots' as const,
    words: { Haus: { g: 'house' }, Rathaus: { g: 'town hall' }, haushalten: { g: 'to keep house' } },
    families: { Haus: ['Rathaus', 'haushalten'] },
    roots: { Rathaus: 'Haus', haushalten: 'Haus' },
    stems: {},
    affixes: {},
  };

  it('is found from the word as the app keeps it, in lower case', () => {
    expect(familyOf(GERMAN, 'haus')?.relatives.map((r) => r.word)).toEqual(['Rathaus', 'haushalten']);
    expect(familyOf(GERMAN, 'rathaus')?.key).toBe('Haus');
    // A word that is lower case in the file is found as it is.
    expect(familyOf(GERMAN, 'haushalten')?.key).toBe('Haus');
  });
});

describe('a Korean word\'s family, sharing a syllable', () => {
  it('is the words with its first syllable that has a family, or the one asked for', () => {
    expect(syllablesOf(KOREAN, '학생')).toEqual(['학學', '생生']);
    const first = familyOf(KOREAN, '학생')!;
    expect(first.key).toBe('학學');
    expect(first.relatives.map((r) => r.word)).toEqual(['학교', '대학']);
    expect(first.shared).toBe('학');
    expect(first.about).toEqual({ hanja: '學', meaning: 'to learn' });
    expect(familyOf(KOREAN, '학생', '생生')!.relatives.map((r) => r.word)).toEqual(['생일']);
  });

  it('finds the family of the noun a 하다 verb is built on', () => {
    expect(syllablesOf(KOREAN, '학생하다')).toEqual(['학學', '생生']);
    expect(familyOf(KOREAN, '학생하다')!.relatives.map((r) => r.word)).toEqual(['학교', '학생', '대학']);
    expect(syllablesOf(KOREAN, '하다')).toEqual([]);
  });

  it('gives a native word, which has no Hanja, the words built from it, and a word built from it that family', () => {
    const data = {
      ...KOREAN,
      words: { ...KOREAN.words, 구름: { g: 'cloud' }, 먹구름: { g: 'dark clouds' }, 비구름: { g: 'rain cloud' } },
      native: { families: { 구름: ['먹구름', '비구름'] }, roots: { 먹구름: '구름', 비구름: '구름' } },
    };
    const own = familyOf(data, '구름')!;
    expect(own.kind).toBe('roots');
    expect(own.relatives.map((r) => r.word)).toEqual(['먹구름', '비구름']);
    expect(own.shared).toBe('구름');
    expect(own.about).toEqual({ root: '구름' });
    expect(familyOf(data, '먹구름')!.relatives.map((r) => r.word)).toEqual(['구름', '비구름']);
    // A Sino-Korean word keeps its syllable family.
    expect(familyOf(data, '학생')!.key).toBe('학學');
  });

  it('reads a syllable key', () => {
    expect(syllableFacts(KOREAN, '학學')).toEqual({ sound: '학', hanja: '學', meaning: 'to learn' });
  });
});

describe('the shared part of a word', () => {
  it('is cut out to be set in bold, where the word has it', () => {
    expect(splitShared('deshacer', 'hac')).toEqual(['des', 'hac', 'er']);
    expect(splitShared('satisfacer', 'hac')).toBeNull();
    expect(splitShared('hacer', null)).toBeNull();
  });
});

describe('the family files', () => {
  it('exist for every language said to have one', async () => {
    const { existsSync } = await vi.importActual<{ existsSync(path: string): boolean }>('node:fs');
    const missing = FAMILY_LANGUAGES.filter((language) => !existsSync(`public/families/${language}.json.gz`));
    expect(missing).toEqual([]);
  });

  it('are fetched once per language, and a language without one has none', async () => {
    forgetFamilies();
    // Sent as plain JSON, as a server that compresses it itself does (the browser unpacks it).
    const fetchFile = vi.fn(async (_url: string) => new Response(JSON.stringify(SPANISH)));
    const [first, second] = await Promise.all([loadFamilies('es-ES', fetchFile), loadFamilies('es', fetchFile)]);
    expect(first).toEqual(SPANISH);
    expect(second).toBe(first);
    expect(fetchFile).toHaveBeenCalledTimes(1);
    expect(fetchFile.mock.calls[0]![0]).toMatch(/families\/es\.json\.gz$/);
    expect(await loadFamilies('ja', fetchFile)).toBeNull();
  });

  it('are fetched again after a failure', async () => {
    forgetFamilies();
    const fetchFile = vi.fn(async () => new Response('', { status: 404 }));
    expect(await loadFamilies('ko', fetchFile)).toBeNull();
    expect(await loadFamilies('ko', fetchFile)).toBeNull();
    expect(fetchFile).toHaveBeenCalledTimes(2);
  });
});

describe('the tree\'s layout', () => {
  it('puts the relatives met first, and gives the last place to "N more" when the family is bigger than the tree', () => {
    const relatives = 'abcdefgh'.split('').map((word) => ({ word }));
    const { circles, rest } = arrange(relatives, (word) => word === 'g');
    expect(circles.map((r) => r.word)).toEqual(['g', 'a', 'b', 'c', 'd']);
    expect(rest.map((r) => r.word)).toEqual(['e', 'f', 'h']);
    expect(circles.length + 1).toBe(TREE_PLACES);
    expect(arrange(relatives.slice(0, 6), () => false).rest).toEqual([]);
  });

  it('places the circles around the middle, the first at the top, and draws each branch between the circles\' edges', () => {
    const [top, right] = ringPlaces(4);
    const middle = centrePlace();
    expect(top!.x).toBeCloseTo(middle.x);
    expect(top!.y).toBeLessThan(middle.y);
    expect(right!.x).toBeGreaterThan(middle.x);
    const line = branch(top!);
    expect(line.from.y).toBeLessThan(middle.y);
    expect(line.to.y).toBeGreaterThan(top!.y);
  });

  it('writes a short meaning in a circle', () => {
    expect(circleGloss('to do, perform')).toBe('to do');
    expect(circleGloss('a tooth (of a person)')).toBe('a tooth');
    expect(circleGloss(undefined)).toBe('');
  });

  it('says how a word is built: its parts with the affixes\' meanings, or each Korean syllable with its Hanja', () => {
    expect(howBuilt(SPANISH, 'deshacer')).toEqual([{ part: 'des-', meaning: 'undoing' }, { part: 'hacer', meaning: undefined }]);
    expect(howBuilt(SPANISH, 'quehacer')).toEqual([]);
    expect(howBuilt(KOREAN, '대학')).toEqual([
      { part: '대', hanja: '大', meaning: 'big' },
      { part: '학', hanja: '學', meaning: 'to learn' },
    ]);
  });
});

describe("an Arabic word's family, the words of its root (WF4)", () => {
  it('is the root and its words, each with its vowels, around the word', () => {
    expect(FAMILY_LANGUAGES).toContain('ar');
    const family = familyOf(ARABIC, 'كتاب')!;
    expect(family.kind).toBe('letters');
    expect(family.key).toBe('ك ت ب');
    expect(family.shared).toBe('ك ت ب');
    expect(family.centre).toEqual({ word: 'كتاب', g: 'book', v: 'كِتَاب' });
    expect(family.relatives.map((r) => r.v)).toEqual(['كَتَبَ', 'كَاتِب', 'مَكْتَبَة']);
    expect(family.about).toEqual({ root: 'كتب' });
  });

  it('finds a form with something written onto it by its other forms, keeping its own spelling in the middle', () => {
    const family = lettersFamily(ARABIC, 'الكتاب', null, ['كتاب'])!;
    expect(family.centre).toEqual({ word: 'الكتاب', g: 'book' });
    expect(family.relatives.map((r) => r.word)).toEqual(['كتب', 'كاتب', 'مكتبة']);
  });

  it("takes the root the word's own page names, as the low word panel shows it, over the file's", () => {
    expect(lettersFamily(ARABIC, 'كتاب', 'ق و ل')!.key).toBe('ق و ل');
    // A root the file has no family for is passed over.
    expect(lettersFamily(ARABIC, 'كتاب', 'س ل م')!.key).toBe('ك ت ب');
  });

  it('is none for a word without a root', () => {
    expect(familyOf(ARABIC, 'في')).toBeNull();
  });
});
