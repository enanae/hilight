// On a slow connection right after an update, the list of changed texts may not come: a kept definition does not wait for it.
import { expect, it, vi } from 'vitest';
import { cachedEntry, isDefinitionCached, peekDefinition } from '../src/dictionary/definition-memory';
import { WIKTIONARY_SOURCE } from '../src/stored-versions';
import { loadReworded } from '../src/dictionary/reworded-definitions';
import { putDefinition } from '../src/vocab/db';

const list = vi.hoisted(() => {
  let arrive = (_text: string): void => {};
  const text = new Promise<string>((resolve) => (arrive = resolve));
  return { text, arrive };
});
vi.mock('../src/dictionary/reworded/ko.txt?raw', async () => ({ default: await list.text }));

const textsOf = (entry: { definitions: { text: string }[] } | null) => entry?.definitions.map(({ text }) => text);

it('is shown as it was kept while the list has not come, and with the texts of today once it has', async () => {
  await putDefinition('ko', '결정적', WIKTIONARY_SOURCE, { word: '결정적', phonetic: '', definitions: [{ partOfSpeech: 'Noun', text: 'being crucial' }] });
  expect(textsOf(await cachedEntry('ko', '결정적', WIKTIONARY_SOURCE))).toEqual(['being crucial']);
  await isDefinitionCached('ko', '결정적');
  expect(textsOf(peekDefinition('ko', '결정적'))).toEqual(['being crucial']);

  list.arrive('결정적\tbeing crucial\tcrucial\n');
  await loadReworded('ko');
  expect(textsOf(peekDefinition('ko', '결정적'))).toEqual(['crucial']);
});
