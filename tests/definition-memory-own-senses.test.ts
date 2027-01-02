// @vitest-environment node
import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { keptDefinition } from '../src/dictionary/cached-lookup';
import { memoryKey, remember, remembers } from '../src/dictionary/definition-memory';
import { useGrammarSenses } from '../src/dictionary/grammar-senses';
import { useUsualSenses } from '../src/dictionary/usual-senses';
import { WIKTIONARY_SOURCE } from '../src/stored-versions';
import { putDefinition } from '../src/vocab/db';
import type { DictionaryEntry } from '../src/types';

const sie: DictionaryEntry = { word: 'sie', phonetic: '', definitions: [{ partOfSpeech: 'Pronoun', text: 'test meaning of sie' }] };

describe('remembered entries and the app’s own senses', () => {
  it('an entry remembered before its language’s own senses were read gains them once they are', () => {
    const key = memoryKey('wiktionary', 'de', 'sie');
    remember(key, sie);
    expect(remembers(key)?.definitions[0]?.text).toBe('test meaning of sie');
    useGrammarSenses('de', 'sie\tPronoun\tshe\nsie\tPronoun\tthey\n');
    useUsualSenses('de', '');
    expect(remembers(key)?.definitions.map((definition) => definition.text)).toEqual(['she', 'they', 'test meaning of sie']);
    // Made once: the same entry for every later read.
    expect(remembers(key)).toBe(remembers(key));
  });

  it('an entry kept on the device is read with them too: Vocabulary’s list said another definition than the word’s page', async () => {
    useGrammarSenses('de', 'wollen\tAuxiliary\twant (to)\n');
    await putDefinition('de', 'wollen', WIKTIONARY_SOURCE, { word: 'wollen', phonetic: '', definitions: [{ partOfSpeech: 'Adjective', text: 'wool; woolen' }] });
    expect((await keptDefinition('de', 'wollen'))?.definitions.map((definition) => definition.text)).toEqual(['want (to)', 'wool; woolen']);
    expect(await keptDefinition('de', 'never looked up')).toBeNull();
  });

  it('a German noun read in its sentence is found again by a list, in lower case or as the dictionary writes it', async () => {
    await putDefinition('de', 'mutter', `${WIKTIONARY_SOURCE}#capital`, { word: 'Mutter', phonetic: '', definitions: [{ partOfSpeech: 'Noun', text: 'mother' }] });
    for (const asListed of ['mutter', 'Mutter']) expect((await keptDefinition('de', asListed))?.definitions[0]?.text).toBe('mother');
  });
});
