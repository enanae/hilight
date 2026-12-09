// @vitest-environment node
import { TokenizerBuilder } from 'lindera-wasm-cc-cedict-nodejs';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { chineseAnalyser } from '../src/text/analysers/chinese';
import { chineseWords, keyOf, loadChineseWords, setChineseWords } from '../src/text/analysers/chinese-words';
import type { LinderaTokenizer } from '../src/text/analysers/lindera';

const { readFileSync } = await vi.importActual<{ readFileSync(path: string): Uint8Array }>('node:fs');

const builder = new TokenizerBuilder();
builder.setDictionary('embedded://cc-cedict');
builder.setMode('normal');
const analyser = chineseAnalyser(builder.build() as unknown as LinderaTokenizer);
const split = (text: string) => analyser.tokenize(text).filter((t) => t.isWord).map((t) => t.text);

describe('Chinese words split by how often they are used (first-page check, 8 Dec 2026)', () => {
  afterAll(() => setChineseWords(null));

  it('loads the counts from public/words/zh.txt.gz', async () => {
    const file = readFileSync('public/words/zh.txt.gz');
    expect(await loadChineseWords(async () => new Response(new Blob([file as Uint8Array<ArrayBuffer>])))).toBe(true);
    expect(chineseWords()?.counts.has(keyOf('河馬'))).toBe(true);
  });

  it('splits by use where lindera made rare words', () => {
    expect(split('朝著河馬大吼')).toEqual(['朝著', '河馬', '大', '吼']);
    expect(split('河馬傷心地說')).toEqual(['河馬', '傷心', '地', '說']);
    expect(split('她不小心踩到了兔子的腳')).toContain('了');
    expect(split('他對火說')).toEqual(['他', '對', '火', '說']);
    // CC-CEDICT's oath 奶奶的 "damn it" is grandma's bananas in a story (word splitting check, 9 Dec).
    expect(split('奶奶的香蕉')).toEqual(['奶奶', '的', '香蕉']);
    expect(split('兔子找到了火')).toEqual(['兔子', '找到', '了', '火']);
  });

  it('keeps lindera\'s words the counts lack, and its entries for the words it made', () => {
    expect(split('孩子們從來不打架')).toContain('孩子們');
    const hippo = analyser.tokenize('河馬大吼').find((t) => t.text === '河馬');
    expect(hippo?.gloss).toMatch(/hippo/);
  });

  it('keeps a Taiwan spelling whole when the dictionary files the word under another variant (閒逛, filed as 閑逛)', () => {
    expect(split('河馬在河邊閒逛')).toContain('閒逛');
    const stroll = analyser.tokenize('河馬在河邊閒逛').find((t) => t.text === '閒逛');
    expect(stroll?.gloss).toMatch(/stroll/);
  });

  it('files a Traditional word under its Simplified spelling, through a variant (麼 to 麽 to 么)', () => {
    expect(keyOf('為什麼')).toBe('为什么');
  });

  it('uses lindera\'s split until the counts are loaded', () => {
    setChineseWords(null);
    expect(split('朝著河馬大吼')).toEqual(['朝著', '河', '馬大', '吼']);
  });
});
