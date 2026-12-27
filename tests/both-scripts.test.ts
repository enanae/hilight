import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import * as characters from '../src/text/simplified';
import { bothScriptsKey, loadScripts, otherSpellings } from '../src/vocab/both-scripts';
import { closeDatabases } from '../src/vocab/db';
import { createVocabulary } from '../src/vocab/vocabulary';
import { KNOWN, LEARNING, type VocabChange } from '../src/types';

beforeEach(async () => {
  await closeDatabases();
  indexedDB = new IDBFactory();
});

async function chineseWith(rows: [string, 1 | 2][]) {
  const vocab = createVocabulary();
  await vocab.load('zh');
  await vocab.set('zh', rows.map(([word, level]) => ({ word, level })), { exact: true });
  return vocab;
}

describe('Traditional and Simplified share a level', () => {
  it('shows a word saved in one script on its spelling in the other, both ways', async () => {
    const vocab = await chineseWith([['書', KNOWN], ['頭髮', LEARNING], ['电话', KNOWN], ['裡', KNOWN]]);
    expect(vocab.level('zh', '书')).toBe(KNOWN);
    expect(vocab.level('zh', '头发')).toBe(LEARNING);
    expect(vocab.level('zh', '電話')).toBe(KNOWN);
    expect(vocab.level('zh', '里')).toBe(KNOWN);
  });

  it('keeps a lone character that stands for two Traditional words apart from them', async () => {
    const vocab = await chineseWith([['髮', KNOWN], ['隻', KNOWN], ['后', KNOWN]]);
    expect(vocab.level('zh', '发')).toBe(0);
    expect(vocab.level('zh', '發')).toBe(0);
    expect(vocab.level('zh', '只')).toBe(0);
    expect(vocab.level('zh', '後')).toBe(0);
  });

  it('keeps 遊 ("roam") and 游 ("swim") apart alone, and joins them inside a longer word', async () => {
    const vocab = await chineseWith([['遊', KNOWN], ['遊戲', KNOWN]]);
    expect(vocab.level('zh', '游')).toBe(0);
    expect(vocab.level('zh', '游戏')).toBe(KNOWN);
  });

  it('keeps the longer words with two Traditional spellings apart', async () => {
    const vocab = await chineseWith([['機制', KNOWN]]);
    expect(vocab.level('zh', '機製')).toBe(0);
    expect(vocab.level('zh', '机制')).toBe(0);
  });

  it('sets the saved spelling when the other spelling is marked, and saves nothing in the other script', async () => {
    const vocab = await chineseWith([['書', LEARNING]]);
    await vocab.set('zh', [{ word: '书', level: KNOWN }]);
    expect(vocab.saved('zh')).toEqual([{ word: '書', level: KNOWN }]);
    expect(vocab.level('zh', '书')).toBe(KNOWN);
    expect(vocab.levelWord('zh', '书')).toBe('書');
  });

  it('saves a new word as printed', async () => {
    const vocab = await chineseWith([]);
    await vocab.set('zh', [{ word: '頭髮', level: KNOWN }]);
    expect(vocab.saved('zh')).toEqual([{ word: '頭髮', level: KNOWN }]);
    expect(vocab.level('zh', '头发')).toBe(KNOWN);
  });

  it('leaves a word saved in both scripts with its own two levels', async () => {
    const vocab = await chineseWith([['書', KNOWN], ['书', LEARNING]]);
    expect(vocab.level('zh', '書')).toBe(KNOWN);
    expect(vocab.level('zh', '书')).toBe(LEARNING);
    await vocab.set('zh', [{ word: '书', level: KNOWN }]);
    expect(vocab.saved('zh')).toEqual([{ word: '書', level: KNOWN }, { word: '书', level: KNOWN }]);
  });

  it('names the other spellings when a level changes, so that the page shows it on them too', async () => {
    const vocab = await chineseWith([]);
    const changes: VocabChange[] = [];
    vocab.subscribe((change) => changes.push(change));
    await vocab.set('zh', [{ word: '書', level: KNOWN }]);
    expect(changes.at(-1)!.forms).toContain('书');
  });

  it('touches no other language', async () => {
    const vocab = createVocabulary();
    await vocab.load('ja');
    await vocab.set('ja', [{ word: '書', level: KNOWN }]);
    expect(vocab.level('ja', '书')).toBe(0);
  });

  it('names spellings only within the guard', async () => {
    await loadScripts('zh');
    expect(bothScriptsKey('發', characters)).toBeNull();
    expect(otherSpellings('头发')).toEqual(expect.arrayContaining(['頭髮', '頭發']));
    expect(otherSpellings('发')).toEqual([]);
  });
});
