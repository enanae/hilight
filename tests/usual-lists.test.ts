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
  ar: '1 b66e0c79ea1e',
  da: '0 3a0a62018313',
  de: '0 67fb813f9540',
  es: '0 5bf617fcb45d',
  fi: '0 dbd4daf986a4',
  fr: '0 0cb9a72fe974',
  id: '0 937a9efdc25a',
  uk: '0 8762946f6a72',
  it: '0 d12835afa374',
  nb: '0 2495fb755da1',
  nl: '0 cf3978a6b236',
  pl: '0 23d232e2ccd2',
  pt: '0 799a824ae70a',
  ru: '1 f8ed16e15a87',
  sv: '0 254ece6c7e5d',
  tr: '0 7ff8e0a91ab3',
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
