// @vitest-environment node
import { TokenizerBuilder } from 'lindera-wasm-cc-cedict-nodejs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { chineseAnalyser } from '../src/text/analysers/chinese';
import { bookNames, commonCharacters, nameGloss } from '../src/text/analysers/chinese-names';
import { chineseWords, loadChineseWords, setBookNames, setChineseWords } from '../src/text/analysers/chinese-words';
import type { LinderaTokenizer } from '../src/text/analysers/lindera';

const { readFileSync } = await vi.importActual<{ readFileSync(path: string): Uint8Array }>('node:fs');

const builder = new TokenizerBuilder();
builder.setDictionary('embedded://cc-cedict');
builder.setMode('normal');
const tokenizer = builder.build() as unknown as LinderaTokenizer;
const analyser = chineseAnalyser(tokenizer);
const split = (text: string) => analyser.tokenize(text).filter((t) => t.isWord).map((t) => t.text);

/** A story where 辛波薇亞 comes back in different places, and 帶著 ("carrying") too. */
const STORY = [
  '辛波薇亞說：「你好。」',
  '我和辛波薇亞去河邊。',
  '辛波薇亞的媽媽來了。',
  '他看見辛波薇亞在樹下。',
  '這是辛波薇亞。',
  '她帶著水。我帶著火。你帶著書。他們帶著飯。媽媽帶著孩子。她幫著我。我幫著你。你幫著他。他幫著媽媽。爸爸幫著她。',
];

describe('names found in the book (Chinese splitting, 8 Dec 2026)', () => {
  beforeAll(async () => {
    await loadChineseWords(async (url) => new Response(new Blob([readFileSync(`public/words/${url.split('/').pop()}`) as Uint8Array<ArrayBuffer>])));
  });
  afterAll(() => {
    setBookNames([]);
    setChineseWords(null);
  });

  it('finds a name that comes back next to common words, and not a verb with 著', () => {
    const names = bookNames(STORY, tokenizer, commonCharacters(chineseWords()!));
    expect([...names]).toContain('辛波薇亞');
    expect([...names]).not.toContain('帶著');
    expect([...names]).not.toContain('幫著');
    expect([...names].some((name) => name !== '辛波薇亞' && '辛波薇亞'.includes(name))).toBe(false);
  });

  it('keeps a found name whole, read as its characters are', () => {
    // 駱聞舟 is no foreign name spelled in characters (chinese-names.ts SPELLING), so only the book's names keep it whole.
    expect(split('駱聞舟說')).toEqual(['駱', '聞', '舟', '說']);
    setBookNames(['駱聞舟']);
    expect(split('駱聞舟說')).toEqual(['駱聞舟', '說']);
    expect(analyser.tokenize('駱聞舟說').find((t) => t.text === '駱聞舟')?.reading).toMatch(/^luò ?wén ?zhōu$/);
  });

  it('keeps a foreign name spelled in characters whole without the book\'s names, read as its characters are', () => {
    setBookNames([]);
    expect(split('辛波薇亞說')).toEqual(['辛波薇亞', '說']);
    expect(analyser.tokenize('辛波薇亞說').find((t) => t.text === '辛波薇亞')?.reading).toMatch(/^xīn ?bō ?wēi ?yà$/);
  });

  it('takes the common characters from the counts: 的 is one, 薇 is not', () => {
    const common = commonCharacters(chineseWords()!);
    expect(common.has('的')).toBe(true);
    expect(common.has('薇')).toBe(false);
  });

  it('says that a word no dictionary has is a name, where its characters say so (25 Dec 2026)', () => {
    expect(nameGloss('齐瑞凡')).toBe("probably a person's name");
    expect(nameGloss('霍寒川')).toBe("probably a person's name");
    expect(nameGloss('帕盧')).toBe('a foreign name, written as it sounds');
    expect(nameGloss('指蜜鳥')).toBeUndefined();
  });

  it('gives a kept name that gloss', () => {
    setBookNames(['齐瑞凡']);
    expect(analyser.tokenize('齐瑞凡说').find((t) => t.text === '齐瑞凡')?.gloss).toBe("probably a person's name");
    expect(analyser.tokenize('由普特南的').find((t) => t.text === '普特南')?.gloss).toBe('a foreign name, written as it sounds');
  });
});
