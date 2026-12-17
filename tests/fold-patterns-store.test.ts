import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Level } from '../src/types';

describe('folding saved phrases into patterns, in the app', () => {
  beforeEach(async () => {
    const { closeDatabases } = await import('../src/vocab/db');
    await closeDatabases();
    indexedDB = new IDBFactory();
    localStorage.clear();
  });

  it('keeps a saved phrase whose words are a set phrase’s own (一緒に, 어이가 없다)', async () => {
    const { phraseStore } = await import('../src/phrases/store');
    const { foldPhrasesIntoPatterns } = await import('../src/app/fold-patterns');
    const ja = { language: 'ja', id: '一緒 に', text: '一緒に', words: ['一緒', 'に'], translation: 'together', sentence: '一緒に行こう。', book: 'こころ', level: 3 as Level, saved: '2026-12-01T00:00:00.000Z', note: 'mine' };
    const ko = { language: 'ko', id: '어이가 없다', text: '어이가 없었다', words: ['어이가', '없다'], translation: 'dumbfounded', sentence: null, book: null, level: 2 as Level, saved: '2026-12-01T00:00:00.000Z' };
    await phraseStore.put(ja);
    await phraseStore.put(ko);
    await foldPhrasesIntoPatterns('ja');
    await foldPhrasesIntoPatterns('ko');
    await phraseStore.load('ja');
    await phraseStore.load('ko');
    expect(phraseStore.get('ja', '一緒 に')).toMatchObject({ level: 3, note: 'mine', translation: 'together' });
    expect(phraseStore.get('ko', '어이가 없다')).toMatchObject({ level: 2, translation: 'dumbfounded' });
  });
});
