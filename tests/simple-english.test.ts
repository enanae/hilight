// @vitest-environment node
/** The definitions in simple words shown first for an English word (dictionary/simple-english.ts). */
import fs from 'node:fs';
import { gunzipSync, strFromU8 } from 'fflate';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useDictionaryStorage } from '../src/dictionary/offline-dictionary';
import partsList from '../src/dictionary/simple-english-parts.json';
import { forgetSimpleEnglish, loadSimpleEnglish, simpleEnglishSettled, simpleWordOf, withSimpleEnglish, wordsOfEntry } from '../src/dictionary/simple-english';
import type { Definition, DictionaryEntry } from '../src/types';

const FOLDER = 'public/dictionaries/en/';
const onSite = async (url: string) => new Response(fs.readFileSync(FOLDER + url.split('/').at(-1)!));

/** Answers what is asked of the site. */
function serve(answer: (url: string) => Promise<Response>) {
  const asked = vi.fn(answer);
  useDictionaryStorage({ base: 'http://test/dictionaries/', open: async () => null, fetch: asked, gunzip: async (bytes) => strFromU8(gunzipSync(bytes)) });
  return asked;
}

const definition = (partOfSpeech: string, text: string, more: Partial<Definition> = {}): Definition => ({ partOfSpeech, text, ...more });
const entry = (word: string, definitions: Definition[], more: Partial<DictionaryEntry> = {}): DictionaryEntry => ({ word, phonetic: '', definitions, ...more });

async function shown(word: string, given: DictionaryEntry): Promise<DictionaryEntry> {
  await loadSimpleEnglish('en', wordsOfEntry(word, given));
  return withSimpleEnglish('en', word, given);
}

beforeEach(() => {
  forgetSimpleEnglish();
  serve(onSite);
});

describe('definitions in simple words', () => {
  it('come first, with the dictionary’s own below them', async () => {
    const { definitions } = await shown('tend', entry('tend', [definition('Verb', 'To make a tender of; to offer.')]));
    expect(definitions[0]).toMatchObject({ partOfSpeech: 'Verb', simple: true });
    expect(definitions[0]!.text).toBe('to usually do or be something; or to look after someone or something');
    expect(definitions[1]!.text).toContain('likely to do something');
    expect(definitions.at(-1)!.text).toBe('To make a tender of; to offer.');
  });

  it('are given only for the kinds of word the entry has', async () => {
    const { definitions } = await shown('long', entry('long', [definition('Adjective', 'Having much distance.')]));
    expect(new Set(definitions.map((each) => each.partOfSpeech))).toEqual(new Set(['Adjective']));
  });

  it('follow the corrections read by hand: which goes first, and which are left out', async () => {
    const result = await shown('result', entry('result', [definition('Noun', 'That which results.')]));
    expect(result.definitions[0]!.text).toContain('at the end');
    const rule = await shown('rule', entry('rule', [definition('Noun', 'A regulation.')]));
    expect(rule.definitions.map((each) => each.text).join(' ')).not.toContain('spanked');
  });

  it('start with the one written for HiLight where the word has two everyday meanings, which credits no page alone', async () => {
    const platform = await shown('platform', entry('platform', [definition('Noun', 'A raised stage.')]));
    expect(platform.definitions[0]).toMatchObject({ simple: true, written: true });
    expect(platform.definitions[0]!.text).toContain('or a website');
    expect(platform.definitions[1]).not.toHaveProperty('written');
    expect(simpleWordOf(platform)).toBe('platform');
    expect(simpleWordOf({ ...platform, definitions: platform.definitions.slice(0, 1) })).toBeNull();
  });

  it('are left out where the page is vandalised and the check of the tool stops it', async () => {
    const own = definition('Noun', 'Something that is owned.');
    const property = await shown('property', entry('property', [own]));
    expect(property.definitions).toEqual([own]);
  });

  it('are given for the dictionary form of a form, whose line stays first', async () => {
    const formLine = definition('Noun', 'plural of letter', { formOf: true, lemma: 'letter' });
    const letters = await shown('letters', entry('letters', [formLine], { lemma: 'letter', lemmaDefinitions: [definition('Noun', 'A symbol in an alphabet.', { of: 'letter' })] }));
    expect(letters.definitions[0]).toBe(formLine);
    expect(letters.lemmaDefinitions![0]).toMatchObject({ simple: true, of: 'letter' });
    expect(simpleWordOf(letters)).toBe('letter');
  });

  it('are given for the dictionary form of a word that also has a meaning of its own, whose entry names no form', async () => {
    const shared = await shown('shared', entry('shared', [definition('Adjective', 'Used by several.')], { lemmaDefinitions: [definition('Verb', 'To divide and distribute.', { of: 'share' })] }));
    expect(shared.lemmaDefinitions![0]).toMatchObject({ partOfSpeech: 'Verb', simple: true, of: 'share' });
  });

  it('stand under the word class the dictionary gives where Simple English Wiktionary says preposition', async () => {
    const { definitions } = await shown('online', entry('online', [definition('Adjective', 'Connected to the Internet.')]));
    expect(definitions[0]).toMatchObject({ partOfSpeech: 'Adjective', simple: true });
  });

  it('of the ordinary word are not given for a name spelled the same (John is not john "a toilet")', async () => {
    const john = entry('John', [definition('Proper noun', 'A male given name.'), definition('Noun', 'A new recruit.')]);
    expect((await shown('john', john)).definitions[0]!.text).toBe('A male given name.');
  });

  it('are left out for HiLight’s own grammar words, for other languages and for words without any', async () => {
    const own = entry('of', [definition('Preposition', 'belonging to', { ownSense: true })]);
    expect(await shown('of', own)).toBe(own);
    const spanish = entry('red', [definition('Noun', 'net')]);
    expect(withSimpleEnglish('es', 'red', spanish)).toBe(spanish);
    expect(simpleWordOf(await shown('zzyzx', entry('zzyzx', [definition('Noun', 'a place')])))).toBeNull();
  });

  it('are done without when their file cannot be read, and are not asked for again at once', async () => {
    const asked = serve(async () => { throw new TypeError('offline'); });
    const given = entry('tend', [definition('Verb', 'To offer.')]);
    expect((await shown('tend', given)).definitions).toEqual(given.definitions);
    expect(simpleEnglishSettled('en', ['tend'])).toBe(true);
    await loadSimpleEnglish('en', ['tend']);
    expect(asked).toHaveBeenCalledTimes(1);
  });

  it('are kept in the parts the English dictionary’s index names, so that a download has them all', () => {
    const index = JSON.parse(fs.readFileSync(`${FOLDER}index.json`, 'utf8')) as { simple: unknown };
    expect(index.simple).toEqual(partsList);
    expect(partsList.map((part) => part.file).sort()).toEqual(fs.readdirSync(FOLDER).filter((name) => name.startsWith('simple-')).sort());
  });
});
