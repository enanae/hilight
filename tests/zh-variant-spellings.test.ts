// pat-6 (17 Dec 2026): since #1053 a Taiwan variant spelling is saved as printed (閒逛), not as the dictionary's (閑逛).
// A Traditional-script reader's level, note, practice and phrases kept under 閑逛 move to 閒逛 once the page shows it.
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { noteVariantMet } from '../src/text/analysers/chinese-variants';

// What the Chinese analyser notes when the page shows 閒逛 (tested in chinese-words.test.ts).
const pageShowsStroll = () => noteVariantMet('閒逛', '閑逛');

// Each test uses its own language code: a language's words stay loaded in memory between tests.
describe('a word printed in another variant than the dictionary’s', () => {
  beforeEach(async () => {
    const { closeDatabases } = await import('../src/vocab/db');
    await closeDatabases();
    indexedDB = new IDBFactory();
    localStorage.clear();
    (await import('../src/app/variant-spellings')).forgetLookedVariants();
  });

  it('a level saved as 閑逛 before 17 Dec shows again on 閒逛, with its note, practice and phrase, once', async () => {
    const { putWords } = await import('../src/vocab/db');
    const { vocabulary } = await import('../src/vocab/vocabulary');
    const { notes } = await import('../src/notes/notes');
    const { phraseStore } = await import('../src/phrases/store');
    const { records, saveRecord } = await import('../src/practice/store');
    const { moveVariantSpellings } = await import('../src/app/variant-spellings');
    await putWords([{ language: 'zh', word: '閑逛', level: 2, changed: 1000 }]);
    await notes.set('zh', '閑逛', 'to stroll');
    saveRecord('zh', '閑逛', { box: 2, due: 50 });
    await phraseStore.put({ language: 'zh', id: '一邊 閑逛', text: '一邊閒逛', words: ['一邊', '閑逛'], translation: null, sentence: null, book: null, level: 2, saved: '2026-01-01T00:00:00.000Z' });
    pageShowsStroll();

    expect(await moveVariantSpellings('zh')).toBe(1);
    expect(vocabulary.level('zh', '閒逛')).toBe(2);
    expect(vocabulary.changedAt('zh', '閒逛')).toBe(1000);
    // No row of its own: it shares the level of 閒逛 (both-scripts.ts).
    expect(vocabulary.saved('zh').map((row) => row.word)).toEqual(['閒逛']);
    expect(notes.get('zh', '閒逛')).toBe('to stroll');
    expect(records('zh')['閒逛']).toEqual({ box: 2, due: 50 });
    expect(records('zh')['閑逛']).toBeUndefined();
    expect(phraseStore.get('zh', '一邊 閒逛')?.level).toBe(2);
    expect(phraseStore.get('zh', '一邊 閑逛')).toBeUndefined();

    // Idempotent: nothing is left to move.
    (await import('../src/app/variant-spellings')).forgetLookedVariants();
    expect(await moveVariantSpellings('zh')).toBe(0);
    expect(vocabulary.level('zh', '閒逛')).toBe(2);
  });

  it('where both spellings have a level, keeps the one further along and joins the notes', async () => {
    const { putWords } = await import('../src/vocab/db');
    const { vocabulary } = await import('../src/vocab/vocabulary');
    const { notes } = await import('../src/notes/notes');
    const { moveVariantSpellings } = await import('../src/app/variant-spellings');
    await putWords([
      { language: 'zh-TW', word: '閑逛', level: 2, changed: 1000 },
      { language: 'zh-TW', word: '閒逛', level: 1, changed: 2000 },
    ]);
    await notes.set('zh-TW', '閑逛', 'old note');
    await notes.set('zh-TW', '閒逛', 'new note');
    pageShowsStroll();
    expect(await moveVariantSpellings('zh-TW')).toBe(1);
    expect(vocabulary.level('zh-TW', '閒逛')).toBe(2);
    expect(vocabulary.level('zh-TW', '閑逛')).toBe(0);
    expect(notes.get('zh-TW', '閒逛')).toContain('old note');
    expect(notes.get('zh-TW', '閒逛')).toContain('new note');
  });

  it('keeps the printed spelling’s level when it is further along', async () => {
    const { putWords } = await import('../src/vocab/db');
    const { vocabulary } = await import('../src/vocab/vocabulary');
    const { moveVariantSpellings } = await import('../src/app/variant-spellings');
    await putWords([
      { language: 'zh-HK', word: '閑逛', level: 1 },
      { language: 'zh-HK', word: '閒逛', level: 2 },
    ]);
    pageShowsStroll();
    expect(await moveVariantSpellings('zh-HK')).toBe(1);
    expect(vocabulary.level('zh-HK', '閒逛')).toBe(2);
    expect(vocabulary.saved('zh-HK').map((w) => w.word)).toEqual(['閒逛']);
  });

  it('leaves other languages alone', async () => {
    const { moveVariantSpellings } = await import('../src/app/variant-spellings');
    expect(await moveVariantSpellings('ja')).toBe(0);
  });
});
