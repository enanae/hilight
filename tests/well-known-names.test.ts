import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lookupCasing } from '../src/dictionary/casing';
import { withLayers } from '../src/dictionary/definition-layers';
import { forgetRemembered } from '../src/dictionary/definition-memory';
import { lookupWord } from '../src/dictionary/lookup';
import { wellKnownName } from '../src/dictionary/well-known-names';
import listedEveryday from '../src/dictionary/everyday-words-en.txt?raw';
import listed from '../src/dictionary/well-known-names.txt?raw';
import { forgetMisses } from '../src/dictionary/wiktionary-lookup';

vi.mock('../src/vocab/db', () => ({
  getDefinitionFrom: vi.fn(async () => null),
  putDefinition: vi.fn(async () => {}),
  deleteDefinitionsFrom: vi.fn(async () => {}),
}));

describe('a well-known name', () => {
  it('is one with its capital only, and not where its letters are as often another word', () => {
    expect(wellKnownName('sv', 'Potter')?.text).toBe('Potter (a surname)');
    expect(wellKnownName('sv', 'potter')).toBeNull();
    expect(wellKnownName('sv', 'POTTER')).toBeNull();
    expect(wellKnownName('en', 'Rose')).toBeNull();
    expect(wellKnownName('en-GB', 'Rose')).toBeNull();
    expect(wellKnownName('sv', 'Rose')?.text).toBe('Rose (a first name)');
    expect(wellKnownName('tr', 'Ian')?.text).toBe('Ian (a first name)');
  });

  it('is listed once', () => {
    const names = listed.split('\n').filter((line) => line && !line.startsWith('#')).flatMap((line) => line.split('\t')[1]!.split(' '));
    const spelled = names.map((name) => name.split('-')[0]);
    expect(spelled.filter((name, i) => spelled.indexOf(name) !== i)).toEqual([]);
  });

  it('is not one in English where the word is most often the ordinary one also with a capital', () => {
    const everyday = listedEveryday.replace(/^#.*$/gmu, '').split(/\s+/u).filter(Boolean);
    expect(everyday.filter((word) => wellKnownName('en', word.charAt(0).toUpperCase() + word.slice(1)))).toEqual([]);
  });

  it('is looked up as a name also where long names hold ordinary words', () => {
    expect(lookupCasing('nl', 'kent', 'Kent', false)?.casing).toBe('capital');
    expect(lookupCasing('nl', 'kerk', 'Kerk', false)?.casing).toBe('either');
  });

  it("comes before the other words of its page, and without those of the word in small letters", () => {
    const page = {
      word: 'Jane',
      phonetic: '',
      definitions: [{ partOfSpeech: 'Noun', text: 'a girlfriend' }],
      lemma: 'jane',
      lemmaDefinitions: [{ partOfSpeech: 'Noun', text: 'a silver coin' }],
    };
    const shown = withLayers('en', 'jane', page, false);
    expect(shown.definitions.map((d) => d.text)).toEqual(['Jane (a first name)', 'a girlfriend']);
    expect(shown.lemmaDefinitions).toEqual([]);
    expect(withLayers('en', 'jane', page, true)).toEqual(page);
  });

  describe('without a page in the language', () => {
    beforeEach(() => {
      forgetRemembered();
      forgetMisses();
    });
    afterEach(() => vi.unstubAllGlobals());

    it('is not read as the word its letters spell, and is not asked for in the English part', async () => {
      const asked: string[] = [];
      vi.stubGlobal('fetch', async (url: string) => {
        asked.push(String(url));
        return new Response('{}', { status: 404 });
      });
      const result = await lookupWord('sv', 'potter', { printed: 'Potter', opening: false });
      expect(result.ok && result.entry.definitions.map((d) => d.text)).toEqual(['Potter (a surname)']);
      expect(asked.filter((url) => /potter/u.test(url))).toEqual([]);
    });
  });
});
