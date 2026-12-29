import { expect, test } from 'vitest';
import { spellingsToTry } from '../src/dictionary/spellings-to-try';

test('a Latin letter typed in a Ukrainian or Russian word is read as the Cyrillic one it looks like', async () => {
  expect(await spellingsToTry('uk', 'вiн')).toEqual(['він']);
  expect(await spellingsToTry('ru', 'всë')).toEqual(['всё']);
  expect(await spellingsToTry('ru', 'cок')).toEqual(['сок']);
});

test('a small word after a hyphen is taken off', async () => {
  expect(await spellingsToTry('uk', 'послухай-но')).toEqual(['послухай']);
  expect(await spellingsToTry('ru', 'дай-ка')).toEqual(['дай']);
});

test('a word with one spelling, and one in Latin letters, has no other', async () => {
  expect(await spellingsToTry('uk', 'він')).toEqual([]);
  expect(await spellingsToTry('uk', 'mac')).toEqual([]);
  expect(await spellingsToTry('fr', 'voice')).toEqual([]);
});
