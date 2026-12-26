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
  da: '3 db42ce24eaaf',
  de: '1 09ff33099ed1',
  es: '2 840a9fb72630',
  fi: '1 86fc96a06472',
  fr: '2 7d4c4b5e7948',
  hi: '1 55b405c54391',
  id: '0 937a9efdc25a',
  uk: '1 d3ebcd6cd309',
  it: '2 3d4bed21ff67',
  nb: '2 25b9a93a4b2f',
  nl: '2 573f5e879b33',
  pl: '1 3f59feadfa16',
  pt: '3 20fef9bba938',
  ru: '2 91b98552596c',
  sv: '2 51ab9168507a',
  tr: '2 2e3664e35f88',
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
