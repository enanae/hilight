// @vitest-environment node
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { parseFamilies, type RootsData } from '../src/families/families';
import { verbParts, verbPartsText } from '../src/families/verb-parts';

const fileOf = (language: string) => parseFamilies(gunzipSync(readFileSync(new URL(`../public/families/${language}.json.gz`, import.meta.url))).toString()) as RootsData;
const ukrainian = fileOf('uk');
const russian = fileOf('ru');
const polish = fileOf('pl');

describe('what a finished verb is made of', () => {
  it('shows the prefix where it can be seen before the ongoing verb', () => {
    expect(verbParts(ukrainian, 'випити')).toEqual({ kind: 'built', prefix: 'ви-', verb: 'пити', pronoun: null, yourself: null });
    expect(verbParts(russian, 'сделать')).toEqual({ kind: 'built', prefix: 'с-', verb: 'делать', pronoun: null, yourself: null });
    expect(verbParts(polish, 'zrobić')).toEqual({ kind: 'built', prefix: 'z-', verb: 'robić', pronoun: null, yourself: null });
  });

  it('names the ongoing verb where the finished one is another word or has another ending', () => {
    expect(verbParts(ukrainian, 'взяти')).toEqual({ kind: 'form of', word: 'взяти', verb: 'брати', pronoun: null });
    expect(verbParts(ukrainian, 'початися')).toEqual({ kind: 'form of', word: 'початися', verb: 'починатися', pronoun: null });
    expect(verbParts(polish, 'wziąć')).toEqual({ kind: 'form of', word: 'wziąć', verb: 'brać', pronoun: null });
  });

  it('shows się with a Polish verb that is hardly used without it', () => {
    expect(verbParts(polish, 'rozejrzeć')).toEqual({ kind: 'form of', word: 'rozejrzeć', verb: 'rozglądać', pronoun: 'się' });
    expect(verbParts(polish, 'zlitować')).toEqual({ kind: 'built', prefix: 'z-', verb: 'litować', pronoun: 'się', yourself: null });
  });

  it('names the usual ongoing verb, not a rare one or one of another definition', () => {
    expect(verbParts(polish, 'przestraszyć')).toMatchObject({ verb: 'straszyć' });
    expect(verbParts(russian, 'узнать')).toMatchObject({ verb: 'узнавать' });
    // Its prefix is по-, not "п-".
    expect(verbParts(ukrainian, 'піти')).toMatchObject({ kind: 'form of', verb: 'іти' });
  });

  it('says "yourself" for -ся only for a verb checked by hand', () => {
    expect(verbParts(ukrainian, 'сховатися')).toEqual({ kind: 'built', prefix: 'с-', verb: 'ховати', pronoun: null, yourself: '-ся' });
    expect(verbParts(russian, 'прятаться')).toEqual({ kind: 'built', prefix: null, verb: 'прятать', pronoun: null, yourself: '-ся' });
    // To laugh is not to laugh yourself, and a finished verb keeps its -ся inside the ongoing one.
    expect(verbParts(ukrainian, 'сміятися')).toBeNull();
    expect(verbParts(russian, 'понравиться')).toEqual({ kind: 'built', prefix: 'по-', verb: 'нравиться', pronoun: null, yourself: null });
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

  it('can be said in plain text', () => {
    expect(verbPartsText(verbParts(ukrainian, 'сховатися')!)).toBe('с- + ховати + -ся');
    expect(verbPartsText(verbParts(ukrainian, 'взяти')!)).toBe('form of брати');
    expect(verbPartsText(verbParts(polish, 'rozejrzeć')!)).toBe('form of rozglądać się');
  });

  it('has only verbs that are not their own partner', () => {
    for (const { finished = {}, yourself = {} } of [ukrainian, russian, polish]) {
      expect(Object.keys(finished).length).toBeGreaterThan(1500);
      for (const [word, ongoing] of Object.entries(finished)) expect(ongoing.split(' ')[0]! in finished, word).toBe(false);
      for (const [word, without] of Object.entries(yourself)) expect(word.startsWith(without) && word !== without).toBe(true);
    }
  });
});
