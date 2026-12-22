import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { makeBackup, restoreBackup } from '../src/app/backup';
import { BOTH_JAPANESE_PACKS_KEY, bothPacksFromBackup, readAsThePackDoes, readByWordsMarkedBefore } from '../src/app/both-japanese-packs';
import { splittingKey } from '../src/text/splitting-key';
import { setAnalyser, tokenize } from '../src/text/tokenizer';
import { clearBook, loadJapaneseByPack, saveJapaneseByPack } from '../src/vocab/db';
import { vocabulary } from '../src/vocab/vocabulary';

const wordsOf = (text: string) => tokenize(text, 'ja').map((token) => token.text);
const mark = (word: string) => vocabulary.set('ja', [{ word, level: 2 }]);

beforeEach(async () => {
  localStorage.clear();
  await clearBook();
  await saveJapaneseByPack({ pack: '', marked: [] });
  readAsThePackDoes();
  setAnalyser('ja', { key: () => 'pack', tokenize: () => ['神', '様'].map((text) => ({ text, isWord: true, lemma: text })) });
  await vocabulary.set('ja', vocabulary.saved('ja').map(({ word }) => ({ word, level: 0 as const })));
  await mark('神様');
});

describe('words marked with the other Japanese pack', () => {
  it("are kept as they were marked from the larger pack's first use on", async () => {
    expect(await readByWordsMarkedBefore('sudachi')).toBe(true);
    expect(wordsOf('神様')).toEqual(['神様']);
    expect(await loadJapaneseByPack()).toEqual({ pack: 'sudachi', marked: [{ pack: 'ipadic', words: ['神様'] }] });
  });

  it('leave the page of a reader who has only used one as the pack reads it', async () => {
    expect(await readByWordsMarkedBefore('ipadic')).toBe(false);
    expect(wordsOf('神様')).toEqual(['神', '様']);
  });

  it('are listed when the pack is changed, not at each start, and leave the list when they are no longer saved', async () => {
    await readByWordsMarkedBefore('sudachi');
    await mark('路ばた');
    await readByWordsMarkedBefore('sudachi');
    expect(await loadJapaneseByPack()).toMatchObject({ marked: [{ pack: 'ipadic', words: ['神様'] }] });
    await readByWordsMarkedBefore('ipadic');
    expect(await loadJapaneseByPack()).toEqual({ pack: 'ipadic', marked: [{ pack: 'ipadic', words: ['神様'] }, { pack: 'sudachi', words: ['路ばた'] }] });
    await vocabulary.set('ja', [{ word: '神様', level: 0 }]);
    await readByWordsMarkedBefore('sudachi');
    expect(await loadJapaneseByPack()).toEqual({ pack: 'sudachi', marked: [{ pack: 'sudachi', words: ['路ばた'] }] });
  });

  it('are listed at once when they come from elsewhere', async () => {
    await readByWordsMarkedBefore('sudachi');
    await mark('路ばた');
    await readByWordsMarkedBefore('sudachi', true);
    expect(await loadJapaneseByPack()).toEqual({ pack: 'sudachi', marked: [{ pack: 'ipadic', words: ['神様'] }, { pack: 'sudachi', words: ['路ばた'] }] });
  });

  it('have a book read again only at the start after the pack was changed, not after a mark', async () => {
    await readByWordsMarkedBefore('sudachi');
    const key = splittingKey('ja');
    await mark('猫');
    await readByWordsMarkedBefore('sudachi');
    expect(splittingKey('ja')).toBe(key);
    await readByWordsMarkedBefore('ipadic');
    expect(splittingKey('ja')).not.toBe(key);
  });

  it('are known to be there on a device that takes in a backup, which then reads the page again', async () => {
    await readByWordsMarkedBefore('sudachi');
    const backup = JSON.parse(JSON.stringify(await makeBackup()));
    localStorage.clear();
    const before = bothPacksFromBackup.value;
    await restoreBackup(backup);
    expect(localStorage.getItem(BOTH_JAPANESE_PACKS_KEY)).toBe('yes');
    expect(bothPacksFromBackup.value).toBe(before + 1);
  });
});
