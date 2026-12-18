// @vitest-environment node
import { TokenizerBuilder } from 'lindera-wasm-cc-cedict-nodejs';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { chineseAnalyser } from '../src/text/analysers/chinese';
import { setChineseScript } from '../src/text/chinese-script';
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
    const fetchFile = async (url: string) => new Response(new Blob([readFileSync(`public/words/${url.split('/').pop()}`) as Uint8Array<ArrayBuffer>]));
    expect(await loadChineseWords(fetchFile)).toBe(true);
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
    // Saved and looked up as printed: Wiktionary has a page for 閒逛, none for 閑逛 (Ane, 17 Dec 2026).
    expect(stroll?.lookup).toBeUndefined();
    expect(stroll?.lemma).toBe('閒逛');
    setChineseScript('simplified');
    try {
      expect(analyser.tokenize('河馬在河邊閒逛').find((t) => t.text === '閒逛')?.lemma).toBe('闲逛');
    } finally {
      setChineseScript('traditional');
    }
  });

  it('notes the dictionary\'s spelling a Taiwan variant was saved under before 17 Dec, so that its level can move (pat-6)', async () => {
    const { variantsMet } = await import('../src/text/analysers/chinese-variants');
    analyser.tokenize('河馬在河邊閒逛');
    expect(variantsMet().get('閒逛')).toBe('閑逛');
    // A word printed as the dictionary spells it is not a variant.
    analyser.tokenize('河馬在河邊散步');
    expect(variantsMet().has('散步')).toBe(false);
  });

  it('does not take a name\'s entry for a word that shares its Simplified spelling (水裡 is not the township 水里)', () => {
    const water = analyser.tokenize('河馬從水裡出來').filter((t) => t.isWord);
    expect(water.map((t) => t.gloss ?? '').join(' ')).not.toMatch(/Shuili/);
  });

  it('keeps whole the common words lindera\'s old dictionary lacks, with the current CC-CEDICT\'s entry (看到, 只有, 一個)', () => {
    expect(split('兔子看到了火')).toEqual(['兔子', '看到', '了', '火']);
    expect(split('他只有一個朋友')).toEqual(['他', '只有', '一個', '朋友']);
    const see = analyser.tokenize('兔子看到了火').find((t) => t.text === '看到');
    expect(see?.gloss).toBe('to see');
    expect(see?.reading).toBe('kàndào');
    // Before, 只 alone was read as the classifier for birds.
    const only = analyser.tokenize('他只有一個朋友').find((t) => t.text === '只有');
    expect(only?.gloss).toMatch(/^only have/);
  });

  it('keeps an ordinal\'s number with 第 (第一 | 個, not 第 | 一個)', () => {
    expect(split('她第一個開始縫')).toEqual(['她', '第一', '個', '開始', '縫']);
  });

  it('keeps a foreign name spelled in characters whole (尼亞·坎亞達, 亨茨維爾)', () => {
    expect(split('孩子們和尼亞·坎亞達一起去')).toEqual(['孩子們', '和', '尼亞', '坎亞達', '一起', '去']);
    expect(split('它在位於亨茨維爾的空間系統中心')).toContain('亨茨維爾');
    // A row of everyday words is no name.
    expect(split('他特別喜歡吃米飯')).toEqual(['他', '特別', '喜歡', '吃', '米飯']);
  });

  it('keeps a two-character name spelled in characters whole (Round 5, 14 Dec: names in UD Chinese PUD)', () => {
    expect(split('他們見到了瑞頓先生')).toEqual(['他們', '見到', '了', '瑞頓', '先生']);
    expect(split('芭芮和朋友去河邊')).toEqual(['芭芮', '和', '朋友', '去', '河邊']);
    expect(split('茵蒂去市場')).toEqual(['茵蒂', '去', '市場']);
  });

  it('files a Traditional word under its Simplified spelling, through a variant (麼 to 麽 to 么)', () => {
    expect(keyOf('為什麼')).toBe('为什么');
  });

  it('uses lindera\'s split until the counts are loaded', () => {
    setChineseWords(null);
    expect(split('朝著河馬大吼')).toEqual(['朝著', '河', '馬大', '吼']);
  });
});
