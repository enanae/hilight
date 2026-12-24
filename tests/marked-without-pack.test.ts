// Words marked without a language's pack go to the word the book reads them as, once, on this device or another.
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { makeBackup, restoreBackup } from '../src/app/backup';
import { correctionList, keepAsOneWord, splitWord } from '../src/app/corrections';
import { cleanConverted, cleanMarkedWithoutPack, CONVERTED_KEY, convertedLanguages, entriesMovingTo, markedWithoutPackSince, planMarkedWithoutPack, splitByThePack } from '../src/app/marked-without-pack';
import { tokenize } from '../src/text/tokenizer';
import { setAnalyser, type Token } from '../src/text/tokenizer';
import type { WordLevel } from '../src/types';
import { closeDatabases } from '../src/vocab/db';
import { vocabulary } from '../src/vocab/vocabulary';

const word = (text: string, lemma: string): Token => ({ text, isWord: true, lemma });
/** In a sentence 좋아해요 is 좋아하다, "to like"; alone the pack reads it as 좋다, "good". */
const READ: Record<string, Token[]> = {
  '책을 좋아해요': [word('책을', '책'), { text: ' ', isWord: false }, word('좋아해요', '좋아하다')],
  좋아해요: [word('좋아해요', '좋다')],
  먹었어요: [word('먹었어요', '먹다')],
};
const pack = { tokenize: (text: string) => READ[text] ?? [{ text, isWord: true }] };

beforeEach(async () => {
  await closeDatabases();
  indexedDB = new IDBFactory();
  localStorage.clear();
});
afterEach(() => setAnalyser('ko', null));

describe('words marked without the pack', () => {
  it('are noted from the first mark on, and none is with the pack in use', async () => {
    setAnalyser('ko', pack);
    await vocabulary.set('ko', [{ word: '책', level: 1 }]);
    expect(markedWithoutPackSince('ko')).toBeUndefined();
    setAnalyser('ko', null);
    await vocabulary.set('ko', [{ word: '먹었어요', level: 1 }]);
    expect(markedWithoutPackSince('ko')).toBeGreaterThan(Date.now() - 60_000);
  });

  it('go to the word the book reads them as, else the one the pack reads alone', async () => {
    setAnalyser('ko', pack);
    const plan = await planMarkedWithoutPack([{ word: '좋아해요', level: 2 }, { word: '먹었어요', level: 1 }, { word: '책', level: 1 }], 'ko', ['책을 좋아해요']);
    expect(plan.map(({ from, to }) => [from.word, to])).toEqual([['좋아해요', '좋아하다'], ['먹었어요', '먹다']]);
  });

  it('keep the level given last where several meet', async () => {
    await vocabulary.set('ko', [{ word: '먹다', level: 2, changed: 100 }, { word: '먹었어요', level: 1, changed: 200 }, { word: '먹어요', level: 2, changed: 50 }], { exact: true, dated: true });
    const plan = ['먹었어요', '먹어요'].map((from) => ({ from: { word: from, level: vocabulary.level('ko', from) }, to: '먹다' }));
    expect(entriesMovingTo(plan, 'ko')).toEqual([{ word: '먹었어요', level: 0 }, { word: '먹어요', level: 0 }, { word: '먹다', level: 1 }]);
  });
});

/** The pack splits 小明 and 第一章, which the browser gave the reader as one word each. */
const PIECES: Record<string, Token[]> = {
  '第一章小明，一本书': [word('第一', '第一'), word('章', '章'), word('小', '小'), word('明', '明'), { text: '，', isWord: false }, word('一', '一'), word('本', '本'), word('书', '书')],
};
const chinesePack = { tokenize: (text: string) => PIECES[text] ?? [word(text, text)] };

describe('a word marked as one where the pack splits it (24 Dec 2026)', () => {
  afterEach(() => setAnalyser('zh', null));

  it('is named as printed, and only where the pack splits it into whole words', async () => {
    setAnalyser('zh', chinesePack);
    const marked: WordLevel[] = [{ word: '小明', level: 1 }, { word: '第一章', level: 2 }, { word: '书', level: 1 }, { word: '明，一', level: 1 }, { word: '本书', level: 1 }];
    expect(await splitByThePack(marked, 'zh', ['第一章小明，一本书'])).toEqual(['第一章', '小明', '本书']);
  });

  it('stays one word from then on, beside the reader\'s own corrections', async () => {
    setAnalyser('zh', chinesePack);
    splitWord('zh', '本书', ['本', '书']);
    keepAsOneWord('zh', ['小明', '第一章', '本书']);
    expect(correctionList('zh').filter((c) => c.kind === 'join').map((c) => c.kind === 'join' && c.text).sort()).toEqual(['小明', '第一章'].sort());
    expect(correctionList('zh').some((c) => c.kind === 'split' && c.text === '本书')).toBe(true);
    expect(tokenize('第一章小明，一本书', 'zh').filter((t) => t.isWord).map((t) => t.text)).toEqual(['第一章', '小明', '一', '本', '书']);
  });
});

/** The pack reads 通っていた as 通る and 日本 as itself; the browser had cut 通 and 日 out of them. */
const JAPANESE: Record<string, Token[]> = {
  '日本に通っていた': [word('日本', '日本'), word('に', 'に'), word('通っていた', '通る')],
};
const japanesePack = { tokenize: (text: string) => JAPANESE[text] ?? [word(text, text)] };

describe('a stem marked without the Japanese pack (24 Dec 2026)', () => {
  afterEach(() => setAnalyser('ja', null));

  it('goes to the word the book reads it in when only kana follow it, and never to a longer word of its own', async () => {
    setAnalyser('ja', japanesePack);
    const plan = await planMarkedWithoutPack([{ word: '通', level: 2 }, { word: '日', level: 1 }], 'ja', ['日本に通っていた']);
    expect(plan.map(({ from, to }) => [from.word, to])).toEqual([['通', '通る']]);
  });
});

describe('on another device', () => {
  it('words moved before are not moved again, and the ones marked without the pack still wait', async () => {
    // A language no earlier test has read into memory.
    localStorage.setItem(CONVERTED_KEY, JSON.stringify(['ja']));
    await vocabulary.set('ja', [{ word: '開け', level: 1 }]);
    const since = markedWithoutPackSince('ja');
    const backup = JSON.parse(JSON.stringify(await makeBackup()));
    localStorage.clear();
    await restoreBackup(backup);
    expect(convertedLanguages()).toEqual(['ja']);
    expect(markedWithoutPackSince('ja')).toBe(since);
  });

  it('an older backup of a reader who used the pack counts as moved, unless other words are here', async () => {
    const words = vocabulary.saved('ja').map((row) => ({ language: 'ja', ...row }));
    await restoreBackup({ app: 'hilight', backup: 1, created: '', words, phrases: [], settings: { analysers: { ja: 'yes' } } });
    expect(convertedLanguages()).toEqual(['ja']);
    localStorage.clear();
    await vocabulary.set('ja', [{ word: '走った', level: 1 }]);
    await restoreBackup({ app: 'hilight', backup: 1, created: '', words, phrases: [], settings: { analysers: { ja: 'yes' } } });
    expect(convertedLanguages()).toEqual([]);
  });

  it('keeps both Chinese scripts the words were moved in, so neither moves them again (23 Dec 2026)', async () => {
    const words = [{ language: 'zh', word: '電話', level: 1 }];
    await restoreBackup({ app: 'hilight', backup: 1, created: '', words, phrases: [], settings: { wordsMovedToPack: ['zh-cn', 'zh-tw'] } });
    expect(convertedLanguages()).toEqual(['zh-cn', 'zh-tw']);
  });

  it('reads only what it wrote', () => {
    expect(cleanConverted(['ko', 'zh-tw', 'es', 3])).toEqual(['ko', 'zh-tw']);
    expect(cleanMarkedWithoutPack({ ko: 5, es: 5, ja: 'x' })).toEqual({ ko: 5 });
  });
});
