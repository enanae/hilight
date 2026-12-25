/** Opening an Anki file loads the lists that split some languages into words, also when no book has been opened yet. */
import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { wordOnCard } from '../src/anki/word-on-card';
import { openAnkiFile } from '../src/app/anki-import/file';

const anyDeck = () => new File([readFileSync('tests/fixtures/anki/older.apkg')], 'deck.apkg');

it.each([
  ['vi', 'em gái'],
  ['fr', 'grand-mère'],
])('in %s, takes "%s" as one word', async (language, word) => {
  await openAnkiFile(anyDeck(), language);
  expect(wordOnCard(word, language, () => true)).toMatchObject({ kind: 'word', word });
});
