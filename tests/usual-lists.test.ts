// @vitest-environment node
// A list of usual words decides whose level a spelling shows. Changing one without saying what it was before takes
// readers' marks off the page after the update (src/forms/usual-lists.ts says what to do when this test fails).
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { usualListNumber } from '../src/forms/usual-lists';

const FOLDER = new URL('../src/forms/usual/', import.meta.url);
/** The words that share a level (best and good, niño and niña) decide it too, and count as part of the language's list (src/forms/word-pairs.ts). */
const PAIRS = new URL('../src/forms/pairs/', import.meta.url);

/** Per language, the number of its list and the fingerprint of its lines. */
const LISTS = {
  ar: '6 fe99386c200c',
  da: '4 a1e30e5f30ef',
  de: '3 691ac70b1c1b',
  en: '1 d0891c738c11',
  es: '3 4c2d1aedde89',
  fi: '2 5f29676fbf52',
  fr: '3 7ebf97ab431c',
  hi: '3 62aa04c7fb29',
  id: '1 975c82fb9e7b',
  uk: '2 8378b5b9bee3',
  it: '3 133f36907128',
  nb: '3 5519f8febb4e',
  nl: '3 dd3061cc7c3c',
  pl: '2 a64b235266dc',
  pt: '4 08a6fbf7b109',
  ru: '4 ad187181f56a',
  sv: '3 cea5eef5a43a',
  tr: '3 402d7d6e46a9',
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
