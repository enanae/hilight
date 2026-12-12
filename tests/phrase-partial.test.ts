/**
 * A saved expression met again in another shape (docs/phrase-selection-plan.md,
 * V.1 to V.4): partial matches, variants, "Different phrase", words set aside.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { chunkBlock, chunkPatterns, findMarks, unwrapChunks, type ChunkPatterns } from '../src/phrases/chunks';
import { asideAfter, cleanAside, expressionOf } from '../src/phrases/aside';
import { commonWords, grammarWords } from '../src/phrases/grammar-words';
import { loadGrammarLists } from '../src/text/grammar-lists';
import { cleanPhrase, type SavedPhrase } from '../src/phrases/store';
import { variantOf, withDeclined, withVariant, withoutVariant } from '../src/phrases/variants';
import { highlightWords } from '../src/reader/highlighter';

beforeAll(() => {
  globalThis.CSS ??= { escape: (value: string) => value } as typeof CSS;
});

function row(words: string[], extra: Partial<SavedPhrase> = {}, saved = '2026-11-30T10:00:00Z'): SavedPhrase {
  return { language: 'es', id: words.join(' '), text: words.join(' '), words, translation: null, sentence: null, book: null, level: 1, saved, ...extra };
}

/** Dictionary forms as the Spanish table gives them: a verb with an attached pronoun is its verb. */
const LEMMAS: Record<string, string> = { darse: 'dar', dio: 'dar', dieron: 'dar', daba: 'dar', tiene: 'tener', echó: 'echar', echar: 'echar', echarse: 'echar' };
const lemma = (word: string) => LEMMAS[word] ?? word;
const keys = (text: string) => text.split(' ');
const patternsOf = (rows: SavedPhrase[]) => chunkPatterns(rows, lemma, 'es')!;

/** The partial matches as [first, last, key], and the chunks as [first, last]. */
function marks(text: string, patterns: ChunkPatterns) {
  const { chunks, partials } = findMarks(keys(text), patterns);
  return { chunks: chunks.map((c) => [c.start, c.end]), partials: partials.map((p) => [p.start, p.end, p.key]) };
}

const SAVED = row(['sin', 'darse', 'cuenta']);

describe('grammar words', () => {
  it('Spanish has a list; words of one letter count too', () => {
    const grammar = grammarWords('es');
    expect(['se', 'la', 'sin', 'no', 'de', 'y', 'ha'].every((w) => grammar(w))).toBe(true);
    expect(['dio', 'cuenta', 'darse', 'casa', 'va'].some((w) => grammar(w))).toBe(false);
  });

  it('a language without a list takes words of one or two letters; Chinese, Japanese and Korean only their counted list', async () => {
    expect(grammarWords('fi')('on')).toBe(true);
    expect(grammarWords('fi')('talo')).toBe(false);
    await Promise.all(['zh', 'ja', 'ko'].map((language) => loadGrammarLists(language)));
    expect(grammarWords('ja')('は')).toBe(true);
    expect(grammarWords('ja')('猫')).toBe(false);
    expect(grammarWords('zh')('的')).toBe(true);
    expect(grammarWords('zh')('這')).toBe(true);
    expect(grammarWords('zh')('人')).toBe(false);
    // An affix the splitter keeps inside its word (家 in 科学家) is not a grammar word met alone ("home").
    expect(grammarWords('zh')('家')).toBe(false);
    expect(grammarWords('ko')('그리고')).toBe(true);
    // A noun with a joining ending is its noun's class, not a conjunction.
    expect(grammarWords('ko')('한국과')).toBe(false);
  });

  it('the commonest words include the grammar words', () => {
    const common = commonWords('es');
    expect(common('tener')).toBe(true);
    expect(common('la')).toBe(true);
    expect(common('cuenta')).toBe(false);
  });
});

describe('partial matches (V.1)', () => {
  it('the owner’s case: "dio cuenta" is found from "sin darse cuenta"', () => {
    expect(marks('no se dio cuenta de nada', patternsOf([SAVED]))).toEqual({ chunks: [], partials: [[2, 3, 'dar cuenta']] });
  });

  it('needs every content word of a phrase of up to three, and all but one of a longer one: two words of a long phrase are another phrase', () => {
    const long = row(['de', 'barbas', 'largas', 'blancas']);
    expect(marks('las barbas largas del rey', patternsOf([long])).partials).toEqual([]);
    expect(marks('las barbas largas y blancas', patternsOf([long])).partials).toEqual([[1, 4, 'barbas largas blancas']]);
    const four = row(['echó', 'mucho', 'agua', 'fría']);
    expect(marks('echó mucho agua', patternsOf([four])).partials).toEqual([[0, 2, 'echar mucho agua']]);
    expect(marks('echó mucho', patternsOf([four])).partials).toEqual([]);
  });

  it('"la cuenta" alone is not: one content word', () => {
    expect(marks('pidió la cuenta', patternsOf([SAVED])).partials).toEqual([]);
  });

  it('keeps the saved order', () => {
    expect(marks('la cuenta que dio', patternsOf([SAVED])).partials).toEqual([]);
  });

  it('allows grammar words between, up to three, and no other word', () => {
    expect(marks('dio a la cuenta', patternsOf([SAVED])).partials).toEqual([[0, 3, 'dar cuenta']]);
    expect(marks('dio a la de el cuenta', patternsOf([SAVED])).partials).toEqual([]);
    expect(marks('dio mucha cuenta', patternsOf([SAVED])).partials).toEqual([]);
  });

  it('a full match always wins over a partial one', () => {
    const both = patternsOf([SAVED, row(['dio', 'cuenta'], {}, '2026-12-01T00:00:00Z')]);
    expect(marks('no se dio cuenta', both)).toEqual({ chunks: [[2, 3]], partials: [] });
  });

  it('none when every word matched is among the commonest', () => {
    const common = patternsOf([row(['tener', 'mucho', 'tiempo'])]);
    expect(marks('tiene mucho tiempo', common).partials).toEqual([]);
  });

  it('a phrase with fewer than two content words gives none', () => {
    expect(patternsOf([row(['de', 'cuenta'])]).partial.size).toBe(0);
  });

  it('"Different phrase" stops the suggestion for that pair only', () => {
    const declined = patternsOf([withDeclined(SAVED, 'dar cuenta')]);
    expect(marks('no se dio cuenta', declined).partials).toEqual([]);
    const three = patternsOf([withDeclined(row(['echarse', 'la', 'culpa', 'encima']), 'echar culpa')]);
    expect(marks('echó a la culpa encima', three).partials).toEqual([[0, 4, 'echar culpa encima']]);
  });
});

describe('variants (V.3)', () => {
  const variant = { text: 'dio cuenta', words: ['dio', 'cuenta'], forms: ['dar', 'cuenta'], sentence: 'No se dio cuenta.', added: '2026-11-30T11:00:00Z' };

  it('"Same phrase" turns this shape and another inflection into full chunks', () => {
    const kept = patternsOf([withVariant(SAVED, variant)]);
    expect(marks('no se dio cuenta', kept)).toEqual({ chunks: [[2, 3]], partials: [] });
    expect(marks('se dieron cuenta', kept)).toEqual({ chunks: [[1, 2]], partials: [] });
    // Only grammar words between.
    expect(marks('se daba ya cuenta', kept).chunks).toEqual([[1, 3]]);
    expect(marks('dio mucha cuenta', kept).chunks).toEqual([]);
  });

  it('a variant replaces one with the same forms, clears a decline, and can be taken back', () => {
    const declined = withDeclined(SAVED, 'dar cuenta');
    const kept = withVariant(withVariant(declined, variant), { ...variant, text: 'dieron cuenta' });
    expect(kept.variants!.map((v) => v.text)).toEqual(['dieron cuenta']);
    expect(kept.notSame).toBeUndefined();
    expect(withoutVariant(kept, variant).variants).toBeUndefined();
  });

  it('is kept by cleanPhrase (stored rows and backups); a row from before still reads', () => {
    const stored = cleanPhrase(withDeclined(withVariant(SAVED, variant), 'echar culpa'))!;
    expect(stored.variants).toEqual([variant]);
    expect(stored.notSame).toEqual(['echar culpa']);
    const old = cleanPhrase({ ...SAVED, variants: undefined })!;
    expect(old).toEqual(SAVED);
    expect('variants' in old).toBe(false);
    // A malformed variant is dropped, the row kept.
    expect(cleanPhrase({ ...SAVED, variants: [{ text: 'x', words: ['x'], forms: ['x'] }, 'nonsense'] })!.variants).toBeUndefined();
  });

  it('is made from a partial match on the page', () => {
    const spans = ['dio', 'cuenta'].map((w) => Object.assign(document.createElement('span'), { textContent: w }));
    spans.forEach((s, i) => (s.dataset.word = ['dio', 'cuenta'][i]));
    expect(variantOf({ matched: spans, key: 'dar cuenta' }, 'dio cuenta', 'No se dio cuenta.', 'now')).toEqual({ ...variant, added: 'now' });
  });
});

describe('words set aside (V.4)', () => {
  it('the expression is the other words; it matches in full with grammar words between', () => {
    expect(expressionOf({ words: ['sin', 'darse', 'cuenta'], aside: [0] })).toEqual({ words: ['darse', 'cuenta'], gaps: [0] });
    const aside = patternsOf([{ ...SAVED, aside: [0] }]);
    expect(marks('no se dio cuenta', aside)).toEqual({ chunks: [[2, 3]], partials: [] });
    expect(marks('se dio ya cuenta', aside).chunks).toEqual([[1, 3]]);
  });

  it('a word set aside in the middle leaves room for any one word in its place', () => {
    const middle = patternsOf([{ ...row(['echar', 'toda', 'culpa']), aside: [1] }]);
    expect(marks('echó mucha culpa', middle).chunks).toEqual([[0, 2]]);
    expect(marks('echó mucha más culpa', middle).chunks).toEqual([[0, 3]]);
    expect(marks('echó mucha otra culpa', middle).chunks).toEqual([]);
  });

  it('at least two words stay', () => {
    expect(asideAfter([0], 1, 3)).toEqual([0]);
    expect(asideAfter([0], 0, 3)).toEqual([]);
    expect(asideAfter([], 2, 3)).toEqual([2]);
    expect(cleanAside([0, 1], 3)).toBeUndefined();
    expect(cleanAside([2, 0, 0, 7], 4)).toEqual([0, 2]);
    expect(expressionOf({ words: ['a', 'b'], aside: [0] })).toEqual({ words: ['a', 'b'] });
    expect(cleanPhrase({ ...SAVED, aside: [0] })!.aside).toEqual([0]);
  });
});

describe('partial matches on the page (V.2)', () => {
  function page(html: string): HTMLElement {
    const root = document.createElement('div');
    root.innerHTML = html;
    highlightWords(root, 'es', () => 0);
    return root;
  }

  it('draws nothing for them: whether they are the phrase is asked on its Vocabulary page, not in the book (Ane, 10 Dec)', () => {
    const root = page('<p>Pero no se dio <em>a la</em> cuenta de nada.</p>');
    let drawn = 0;
    for (const block of root.querySelectorAll('p')) drawn += chunkBlock([...block.querySelectorAll<HTMLElement>('.hl-word')], patternsOf([SAVED]));
    expect(drawn).toBe(0);
    expect(root.querySelector('.hl-chunk')).toBeNull();
    unwrapChunks(root);
    expect(root.textContent).toBe('Pero no se dio a la cuenta de nada.');
  });
});
