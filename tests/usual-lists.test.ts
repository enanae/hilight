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
  ar: '5 a96e2bb1dae3',
  da: '3 49263b431be9',
  de: '2 3359cc362274',
  en: '0 71b9c0909581',
  es: '2 860e6b81a365',
  fi: '1 1e2d187c1f3a',
  fr: '2 38515f1f086e',
  hi: '2 6657556dd7ce',
  id: '0 937a9efdc25a',
  uk: '1 26ba9b3666de',
  it: '2 eb30c7728e9e',
  nb: '2 f886962bc1aa',
  nl: '2 a58fd91f0322',
  pl: '1 e941abcbc3c0',
  pt: '3 d01232636b87',
  ru: '3 45990a97f8f5',
  sv: '2 ca3f7bec3356',
  tr: '2 36433429428f',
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
