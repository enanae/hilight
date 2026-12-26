// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { usualSense } from '../src/text/analysers/korean-usual-senses';

const LISTS = ['src/text/analysers/korean-usual-senses.txt', 'tools/korean-usual-senses-checked.txt'];
const linesOf = (list: string) => readFileSync(list, 'utf8').split('\n').filter((line) => line && !line.startsWith('#'));

describe('the usual senses of Korean words', () => {
  // A line without the hanja column is passed over in silence: 239 lines written by hand did nothing (23 Dec 2026).
  it.each(LISTS)('gives a word, its class, its hanja or nothing, and English on every line of %s', (list) => {
    const wrong = linesOf(list).filter((line) => {
      const [word, wordClass, , english, ...more] = line.split('\t');
      return !word || !wordClass || !english || more.length > 0;
    });
    expect(wrong).toEqual([]);
  });

  it('gives a verb with several meanings its everyday one first', () => {
    expect(usualSense('밝히다', 'Verb')?.english).toMatch(/^to reveal/u);
    expect(usualSense('타다', 'Verb')?.english).toMatch(/^to ride/u);
    expect(usualSense('돌다', 'Verb')?.english).toMatch(/^to turn/u);
  });

  it('says "political", not "being political", for a noun that is an adjective in English (25 Dec 2026)', () => {
    expect(linesOf(LISTS[0]!).filter((line) => /적\tNoun\t[^\t]*\t(?:.*; )?being /u.test(line))).toEqual([]);
    expect(usualSense('정치적', 'Noun')?.english).toBe('political');
    expect(usualSense('당선', 'Noun')?.english).toBe('being elected');
  });

  it('gives a noun with several meanings its everyday one first', () => {
    expect(usualSense('전자', 'Noun')?.english).toMatch(/^electron/u);
    expect(usualSense('시대', 'Noun')?.english).toMatch(/^era/u);
    expect(usualSense('양', 'Noun')?.english).toMatch(/^amount/u);
  });
});
