// @vitest-environment node
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { parseFamilies, type RootsData } from '../src/families/families';
import { verbParts } from '../src/families/verb-parts';

const fileOf = (language: string) => parseFamilies(gunzipSync(readFileSync(new URL(`../public/families/${language}.json.gz`, import.meta.url))).toString()) as RootsData;
const ukrainian = fileOf('uk');
const russian = fileOf('ru');
const polish = fileOf('pl');

describe('what a finished verb is made of', () => {
  it('shows the prefix where it can be seen before the ongoing verb', () => {
    expect(verbParts(ukrainian, 'випити')).toEqual({ kind: 'built', prefix: 'ви-', verb: 'пити', yourself: null });
    expect(verbParts(russian, 'сделать')).toEqual({ kind: 'built', prefix: 'с-', verb: 'делать', yourself: null });
    expect(verbParts(polish, 'zrobić')).toEqual({ kind: 'built', prefix: 'z-', verb: 'robić', yourself: null });
  });

  it('names the ongoing verb where the finished one is another word or has another ending', () => {
    expect(verbParts(ukrainian, 'взяти')).toEqual({ kind: 'form of', word: 'взяти', verb: 'брати' });
    expect(verbParts(ukrainian, 'початися')).toEqual({ kind: 'form of', word: 'початися', verb: 'починатися' });
    expect(verbParts(polish, 'wziąć')).toEqual({ kind: 'form of', word: 'wziąć', verb: 'brać' });
  });

  it('says "yourself" for -ся only for a verb checked by hand', () => {
    expect(verbParts(ukrainian, 'сховатися')).toEqual({ kind: 'built', prefix: 'с-', verb: 'ховати', yourself: '-ся' });
    expect(verbParts(russian, 'прятаться')).toEqual({ kind: 'built', prefix: null, verb: 'прятать', yourself: '-ся' });
    // To laugh is not to laugh yourself, and a finished verb keeps its -ся inside the ongoing one.
    expect(verbParts(ukrainian, 'сміятися')).toBeNull();
    expect(verbParts(russian, 'понравиться')).toEqual({ kind: 'built', prefix: 'по-', verb: 'нравиться', yourself: null });
  });

  it('says nothing of an ongoing verb, or of a prefix that makes another verb', () => {
    expect(verbParts(ukrainian, 'пити')).toBeNull();
    expect(verbParts(ukrainian, 'запити')).not.toMatchObject({ verb: 'пити' });
    expect(verbParts(ukrainian, 'зазнати')).toBeNull();
    // To begin to bark.
    expect(verbParts(russian, 'залаять')).toBeNull();
    // To contain, not to boil.
    expect(verbParts(polish, 'zawrzeć')).toMatchObject({ verb: 'zawierać' });
  });

  it('has only verbs that are not their own partner', () => {
    for (const { finished = {}, yourself = {} } of [ukrainian, russian, polish]) {
      expect(Object.keys(finished).length).toBeGreaterThan(1500);
      for (const [word, ongoing] of Object.entries(finished)) expect(ongoing in finished, word).toBe(false);
      for (const [word, without] of Object.entries(yourself)) expect(word.startsWith(without) && word !== without).toBe(true);
    }
  });
});
