// @vitest-environment node
// @ts-expect-error: Node's modules have no type declarations in this project (no @types/node); the test runs in Node.
import { readFileSync } from 'node:fs';
// @ts-expect-error: Node's modules have no type declarations in this project (no @types/node); the test runs in Node.
import { gunzipSync } from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setFormTable } from '../src/forms/registry';
import { joinTables, parseFormTable } from '../src/forms/table';
import { loadGrammarLists } from '../src/text/grammar-lists';
import { personByVerb, senseByVerb } from '../src/app/pronoun-person';

/** The word at its first place in the sentence, with the text around it. */
function at(sentence: string, word: string) {
  const start = new RegExp(`(?<![\\p{L}])${word}(?![\\p{L}])`, 'u').exec(sentence)!.index;
  return { sentence, before: sentence.slice(0, start), word, after: sentence.slice(start + word.length) };
}

describe('which person "sie" is, by the verb beside it (language readiness, 14 Dec: "sie" showed "she" for "they")', () => {
  beforeAll(async () => {
    const tables = (language: string) => {
      const index = JSON.parse(readFileSync('public/forms/index.json', 'utf8')) as { languages: Record<string, { files: { path: string }[] }> };
      return joinTables(index.languages[language]!.files.map((file) => parseFormTable(gunzipSync(readFileSync(`public/forms/${file.path}`)).toString('utf8'))));
    };
    setFormTable('de', tables('de'));
    setFormTable('nl', tables('nl'));
    await Promise.all(['de', 'nl'].map(loadGrammarLists));
  }, 60000);
  afterAll(() => {
    setFormTable('de', null);
    setFormTable('nl', null);
  });

  it('is they before a plural verb and she before a singular one', () => {
    expect(personByVerb(at('Am Abend gingen sie nach Hause.', 'sie'), 'de')).toBeNull();
    expect(personByVerb(at('Dann gingen sie nach Hause.', 'sie'), 'de')).toBe('they');
    expect(personByVerb(at('Sie gehen nach Hause.', 'Sie'), 'de')).toBe('they');
    expect(personByVerb(at('Und sie sind müde.', 'sie'), 'de')).toBe('they');
    expect(personByVerb(at('Und sie hatten Hunger.', 'sie'), 'de')).toBe('they');
    expect(personByVerb(at('Und sie geht nach Hause.', 'sie'), 'de')).toBe('she');
    expect(personByVerb(at('Und sie ging nach Hause.', 'sie'), 'de')).toBe('she');
    expect(personByVerb(at('Und sie ist müde.', 'sie'), 'de')).toBe('she');
    expect(personByVerb(at('Und sie kann schwimmen.', 'sie'), 'de')).toBe('she');
  });

  it('is the polite you written with a capital inside a sentence', () => {
    expect(personByVerb(at('Können Sie mir helfen?', 'Sie'), 'de')).toBe('you');
  });

  it('says nothing for an object, a clause with its verb last, or a participle', () => {
    expect(personByVerb(at('Er sah sie nicht.', 'sie'), 'de')).toBeNull();
    expect(personByVerb(at('Ich weiß, dass sie gegangen ist.', 'sie'), 'de')).toBeNull();
    expect(personByVerb(at('Ich weiß, dass sie nach Hause gehen.', 'sie'), 'de')).toBeNull();
  });

  it('works the same for Dutch ze and zij', () => {
    expect(personByVerb(at('En ze lopen naar huis.', 'ze'), 'nl')).toBe('they');
    expect(personByVerb(at('En ze loopt naar huis.', 'ze'), 'nl')).toBe('she');
    expect(personByVerb(at('En zij zijn moe.', 'zij'), 'nl')).toBe('they');
    expect(personByVerb(at('En zij is moe.', 'zij'), 'nl')).toBe('she');
  });

  it('chooses that sense among the word\'s own', () => {
    const senses = [{ text: 'she' }, { text: 'they' }, { text: 'you (polite, written Sie)' }, { text: 'her, them (as object)' }];
    expect(senseByVerb(senses, at('Und sie gehen.', 'sie'), 'de')).toBe(1);
    expect(senseByVerb(senses, at('Können Sie das?', 'Sie'), 'de')).toBe(2);
    expect(senseByVerb(senses, at('Er sah sie.', 'sie'), 'de')).toBe(-1);
    expect(senseByVerb(senses, null, 'de')).toBe(-1);
  });
});
