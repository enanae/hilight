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
  ar: '4 2e5660d197ee',
  da: '2 a59cab21ab20',
  de: '1 09ff33099ed1',
  es: '1 e4ae79e2ed0f',
  fi: '1 160e77a637fd',
  fr: '1 b5ac6ce58216',
  hi: '1 55b405c54391',
  id: '0 937a9efdc25a',
  uk: '0 73ec11ceaa1b',
  it: '1 1ada3593bc21',
  nb: '1 53358e84830c',
  nl: '1 462ec3d5dc28',
  pl: '0 23d232e2ccd2',
  pt: '1 ac2d1de31a96',
  ru: '1 f8ed16e15a87',
  sv: '1 0fcc4027bb5a',
  tr: '1 40004877f715',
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
