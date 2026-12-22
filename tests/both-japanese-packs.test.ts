import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { makeBackup, restoreBackup } from '../src/app/backup';
import { BOTH_JAPANESE_PACKS_KEY, bothPacksFromBackup, noteBothPacksUsed, readAsThePackDoes, readByWordsSavedNow } from '../src/app/both-japanese-packs';
import { splittingKey } from '../src/text/splitting-key';
import { setAnalyser, tokenize } from '../src/text/tokenizer';
import { vocabulary } from '../src/vocab/vocabulary';

const wordsOf = (text: string) => tokenize(text, 'ja').map((token) => token.text);

beforeEach(async () => {
  localStorage.clear();
  readAsThePackDoes();
  setAnalyser('ja', { key: () => 'pack', tokenize: () => ['神', '様'].map((text) => ({ text, isWord: true, lemma: text })) });
  await vocabulary.set('ja', [{ word: '神様', level: 2 }]);
});

describe('words marked with the other Japanese pack', () => {
  it('are kept as they were marked once the reader has used both packs', async () => {
    noteBothPacksUsed();
    expect(await readByWordsSavedNow()).toBe(true);
    expect(wordsOf('神様')).toEqual(['神様']);
  });

  it('leave the page of a reader who has only used one as the pack reads it', async () => {
    expect(await readByWordsSavedNow()).toBe(false);
    expect(wordsOf('神様')).toEqual(['神', '様']);
  });

  it('have a book read again only at the start after words were saved, not at a mark or for another level', async () => {
    noteBothPacksUsed();
    await readByWordsSavedNow();
    const key = splittingKey('ja');
    await vocabulary.set('ja', [{ word: '猫', level: 1 }]);
    expect(splittingKey('ja')).toBe(key);
    await readByWordsSavedNow();
    const withTheNewWord = splittingKey('ja');
    expect(withTheNewWord).not.toBe(key);
    await vocabulary.set('ja', [{ word: '猫', level: 3 }]);
    await readByWordsSavedNow();
    expect(splittingKey('ja')).toBe(withTheNewWord);
  });

  it('are known to be there on a device that takes in a backup, which then reads the page again', async () => {
    noteBothPacksUsed();
    const backup = JSON.parse(JSON.stringify(await makeBackup()));
    localStorage.clear();
    const before = bothPacksFromBackup.value;
    await restoreBackup(backup);
    expect(localStorage.getItem(BOTH_JAPANESE_PACKS_KEY)).toBe('yes');
    expect(bothPacksFromBackup.value).toBe(before + 1);
  });
});
