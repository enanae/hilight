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

describe('folding a phrase with what the reader wrote', () => {
  beforeEach(async () => {
    const { closeDatabases } = await import('../src/vocab/db');
    await closeDatabases();
    indexedDB = new IDBFactory();
    localStorage.clear();
  });

  it('keeps the definition the reader wrote for it', async () => {
    const { phraseStore } = await import('../src/phrases/store');
    const { foldPhrasesIntoPatterns } = await import('../src/app/fold-patterns');
    const own = { language: 'es', id: 'voy a comer', text: 'voy a comer', words: ['voy', 'a', 'comer'], translation: 'I am going to eat', definition: { text: 'future with ir: I will eat soon', from: 'yours' as const }, sentence: null, book: null, level: 2 as Level, saved: '2026-12-01T00:00:00.000Z' };
    await phraseStore.put(own);
    (await import('../src/forms/registry')).settleFormTable('es');
    const moved = await foldPhrasesIntoPatterns('es');
    await phraseStore.load('es');
    const all = JSON.stringify(phraseStore.list('es'));
    expect(moved).toBe(0);
    expect(phraseStore.get('es', 'voy a comer')).toEqual(own);
    expect(all).toContain('future with ir: I will eat soon');
  });
});

describe('a saved pattern whose pattern is now written with other words or another name', () => {
  beforeEach(async () => {
    const { closeDatabases } = await import('../src/vocab/db');
    await closeDatabases();
    indexedDB = new IDBFactory();
    localStorage.clear();
  });

  it('is saved under the pattern’s words and name of today, with its level, note and practice', async () => {
    const { phraseStore } = await import('../src/phrases/store');
    const { foldPhrasesIntoPatterns } = await import('../src/app/fold-patterns');
    const { loadPatterns, patternNamed, patternWords } = await import('../src/phrases/grammar-patterns');
    const { records, saveRecord, PHRASE_PRACTICE_KEY } = await import('../src/practice/store');
    // As saved before 17 Dec 2026: 〜ことがある was "… こと ある", 是……的 "是 … … 的"; 將's pattern had another name.
    const koto = { language: 'ja', id: '… こと ある', text: '〜ことがある', words: ['…', 'こと', 'ある'], translation: null, definition: { text: 'sometimes (does)', from: 'dictionary' as const }, sentence: '行くことがある。', book: 'こころ', level: 3 as Level, saved: '2026-12-01T00:00:00.000Z', note: 'mine' };
    const shi = { language: 'zh', id: '是 … … 的', text: '是……的', words: ['是', '…', '…', '的'], translation: null, sentence: null, book: null, level: 2 as Level, saved: '2026-12-01T00:00:00.000Z' };
    const jiang = { language: 'zh', id: '將 … …', text: '將 + object + verb', words: ['將', '…', '…'], translation: null, sentence: null, book: null, level: 4 as Level, saved: '2026-12-01T00:00:00.000Z' };
    for (const row of [koto, shi, jiang]) await phraseStore.put(row);
    saveRecord('ja', '… こと ある', { box: 3, due: 99 }, PHRASE_PRACTICE_KEY);
    await loadPatterns('ja');
    await loadPatterns('zh');
    await foldPhrasesIntoPatterns('ja');
    await foldPhrasesIntoPatterns('zh');
    const kotoNow = patternWords(patternNamed('ja', '〜ことがある')!).join(' ');
    const shiNow = patternWords(patternNamed('zh', '是……的')!).join(' ');
    expect(JSON.parse(localStorage.getItem('hilight-phrases-in-patterns')!).ja.patterns).toMatch(/\/2$/);
    expect(phraseStore.get('ja', kotoNow)).toMatchObject({ text: '〜ことがある', level: 3, note: 'mine', sentence: '行くことがある。', book: 'こころ' });
    expect(phraseStore.get('ja', '… こと ある')).toBeUndefined();
    expect(records('ja', PHRASE_PRACTICE_KEY)[kotoNow]).toEqual({ box: 3, due: 99 });
    expect(phraseStore.get('zh', shiNow)).toMatchObject({ text: '是……的', level: 2 });
    expect(phraseStore.get('zh', '將 … …')).toMatchObject({ text: '將 (will, or like 把)', level: 4 });
    expect(phraseStore.get('zh', '是 … … 的')).toBeUndefined();
  });
});

describe('phrases the reader kept apart with Undo', () => {
  beforeEach(async () => {
    const { closeDatabases } = await import('../src/vocab/db');
    await closeDatabases();
    indexedDB = new IDBFactory();
    localStorage.clear();
  });

  it('are not folded again when an update brings new patterns', async () => {
    const { phraseStore } = await import('../src/phrases/store');
    const { foldPhrasesIntoPatterns, PATTERNS_FOLDED_KEY } = await import('../src/app/fold-patterns');
    const { placedMessage } = await import('../src/app/state');
    const voy = { language: 'es', id: 'voy a leer', text: 'voy a leer', words: ['voy', 'a', 'leer'], translation: 'I am going to read', sentence: null, book: null, level: 2 as Level, saved: '2026-12-01T00:00:00.000Z' };
    await phraseStore.put(voy);
    (await import('../src/forms/registry')).settleFormTable('es');
    expect(await foldPhrasesIntoPatterns('es')).toBe(1);
    await placedMessage.value!.undo!();
    expect(phraseStore.get('es', 'voy a leer')).toEqual(voy);
    // An update with another list of Spanish patterns.
    const stored = JSON.parse(localStorage.getItem(PATTERNS_FOLDED_KEY)!);
    localStorage.setItem(PATTERNS_FOLDED_KEY, JSON.stringify({ ...stored, es: { ...stored.es, patterns: 'an older list' } }));
    expect(await foldPhrasesIntoPatterns('es')).toBe(0);
    expect(phraseStore.get('es', 'voy a leer')).toEqual(voy);
  });
});

describe('two folds at once (a book opened as the language changes)', () => {
  beforeEach(async () => {
    const { closeDatabases } = await import('../src/vocab/db');
    await closeDatabases();
    indexedDB = new IDBFactory();
    localStorage.clear();
  });

  it('fold once, and Undo puts everything back', async () => {
    const { phraseStore } = await import('../src/phrases/store');
    const { foldPhrasesIntoPatterns } = await import('../src/app/fold-patterns');
    const { placedMessage } = await import('../src/app/state');
    await phraseStore.load('es');
    for (const left of phraseStore.list('es')) await phraseStore.remove('es', left.id);
    const row = { language: 'es', id: 'vamos a cantar', text: 'vamos a cantar', words: ['vamos', 'a', 'cantar'], translation: null, sentence: null, book: null, level: 2 as Level, saved: '2026-12-01T00:00:00.000Z' };
    await phraseStore.put(row);
    (await import('../src/forms/registry')).settleFormTable('es');
    const ids = () => phraseStore.list('es').map((r) => r.id).sort();
    const [a, b] = await Promise.all([foldPhrasesIntoPatterns('es'), foldPhrasesIntoPatterns('es')]);
    expect(a + b).toBe(1);
    const folded = ids();
    expect(folded).not.toContain('vamos a cantar');
    await placedMessage.value!.undo!();
    expect(phraseStore.get('es', 'vamos a cantar')).toEqual(row);
    expect(ids()).toEqual(['vamos a cantar']);
  });
});

describe('a saved fixed expression whose words a new pattern also takes', () => {
  beforeEach(async () => {
    const { closeDatabases } = await import('../src/vocab/db');
    await closeDatabases();
    indexedDB = new IDBFactory();
    localStorage.clear();
  });

  // The page opens "as soon as" as its expression (expression-here.ts: it takes more words than "as … as" has of its
  // own), so folding it into the pattern would leave the reader's expression unsaved, its meaning and translation gone.
  it('stays the expression it was saved as ("as soon as" is not "as … as", "pour l’heure" not "pour + infinitive")', async () => {
    const { phraseStore } = await import('../src/phrases/store');
    const { foldPhrasesIntoPatterns } = await import('../src/app/fold-patterns');
    const en = { language: 'en', id: 'as soon as', text: 'as soon as', words: ['as', 'soon', 'as'], translation: 'dès que', definition: { text: 'Immediately after.', from: 'dictionary' as const }, sentence: 'Call me as soon as you arrive.', book: 'Emma', level: 3 as Level, saved: '2026-12-01T00:00:00.000Z' };
    const fr = { language: 'fr', id: "pour l'heure", text: "pour l'heure", words: ['pour', "l'heure"], translation: 'for now', definition: { text: 'For now.', from: 'dictionary' as const }, sentence: null, book: null, level: 2 as Level, saved: '2026-12-01T00:00:00.000Z' };
    await phraseStore.put(en);
    await phraseStore.put(fr);
    const registry = await import('../src/forms/registry');
    registry.settleFormTable('en');
    registry.settleFormTable('fr');
    expect(await foldPhrasesIntoPatterns('en')).toBe(0);
    expect(await foldPhrasesIntoPatterns('fr')).toBe(0);
    await phraseStore.load('en');
    await phraseStore.load('fr');
    expect(phraseStore.get('en', 'as soon as')).toEqual(en);
    expect(phraseStore.get('fr', "pour l'heure")).toEqual(fr);
  });
});
