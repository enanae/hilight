// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { memoryKey, remember, remembers } from '../src/dictionary/definition-memory';
import { useGrammarSenses } from '../src/dictionary/grammar-senses';
import { useUsualSenses } from '../src/dictionary/usual-senses';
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
});
