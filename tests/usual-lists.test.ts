// @vitest-environment node
// A list of usual words decides whose level a spelling shows. Changing one without saying what it was before takes
// readers' marks off the page after the update (src/forms/usual-lists.ts says what to do when this test fails).
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { usualListNumber } from '../src/forms/usual-lists';

const FOLDER = new URL('../src/forms/usual/', import.meta.url);

/** Per language, the number of its list and the fingerprint of its lines. */
const LISTS = {
  ar: '5 a5f5587b3e07',
  da: '3 db42ce24eaaf',
  de: '2 62ea1af00cb0',
  es: '2 c58a14b16848',
  fi: '1 2f69e43797a1',
  fr: '2 25d1fa696167',
  hi: '2 0fd2f1cbe0e9',
  id: '0 937a9efdc25a',
  uk: '1 d3ebcd6cd309',
  it: '2 4d9ceffe86e5',
  nb: '2 25b9a93a4b2f',
  nl: '2 573f5e879b33',
  pl: '1 358e2638d900',
  pt: '3 30a7b9d167b8',
  ru: '3 0b24f4823069',
  sv: '2 51ab9168507a',
  tr: '2 342fe9bc21c0',
};

it('every list of usual words is the one its number was given to', () => {
  const languages = readdirSync(FOLDER).filter((file) => file.endsWith('.txt')).map((file) => file.slice(0, -'.txt'.length)).sort();
  const lists = Object.fromEntries(
    languages.map((language) => {
      const lines = readFileSync(new URL(`${language}.txt`, FOLDER), 'utf8').split('\n').filter(Boolean).sort();
      return [language, `${usualListNumber(language)} ${createHash('sha256').update(lines.join('\n')).digest('hex').slice(0, 12)}`];
    }),
  );
  expect(lists).toEqual(LISTS);
});
