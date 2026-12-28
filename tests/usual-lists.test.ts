// @vitest-environment node
// A list of usual words decides whose level a spelling shows. Changing one without saying what it was before takes
// readers' marks off the page after the update (src/forms/usual-lists.ts says what to do when this test fails).
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { usualListNumber } from '../src/forms/usual-lists';

const FOLDER = new URL('../src/forms/usual/', import.meta.url);
/** The pairs such as niño and niña decide it too, and count as part of the language's list (src/forms/word-pairs.ts). */
const PAIRS = new URL('../src/forms/pairs/', import.meta.url);

/** Per language, the number of its list and the fingerprint of its lines. */
const LISTS = {
  ar: '6 fe99386c200c',
  da: '3 49263b431be9',
  de: '3 821af9b308b9',
  en: '1 a1d72df2cf2d',
  es: '3 7298cf3bdc1e',
  fi: '1 1e2d187c1f3a',
  fr: '3 33423cc127f5',
  hi: '3 3fde8dc2c839',
  id: '0 937a9efdc25a',
  uk: '2 c7e3d1a40591',
  it: '3 b561132997d3',
  nb: '2 f886962bc1aa',
  nl: '3 c0c8ba19ff65',
  pl: '2 134aa068b831',
  pt: '4 643c89d15aab',
  ru: '4 fed6d94f2514',
  sv: '3 d78bef0026bb',
  tr: '2 36433429428f',
};

it('every list of usual words is the one its number was given to', () => {
  const languages = readdirSync(FOLDER).filter((file) => file.endsWith('.txt')).map((file) => file.slice(0, -'.txt'.length)).sort();
  const linesOf = (folder: URL, language: string) => readFileSync(new URL(`${language}.txt`, folder), 'utf8').split('\n').filter(Boolean).sort();
  const paired = new Set(readdirSync(PAIRS));
  const lists = Object.fromEntries(
    languages.map((language) => {
      const lines = [...linesOf(FOLDER, language), ...(paired.has(`${language}.txt`) ? linesOf(PAIRS, language) : [])];
      return [language, `${usualListNumber(language)} ${createHash('sha256').update(lines.join('\n')).digest('hex').slice(0, 12)}`];
    }),
  );
  expect(lists).toEqual(LISTS);
});
