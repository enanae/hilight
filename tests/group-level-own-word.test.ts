// A Vocabulary row's level and date are its own word's: German "meinen" (to mean) is also a printed form of "mein" (my),
// and the verb's row took a saved "mein"'s Learning and showed as a second word marked today (walk of 21 Dec 2026).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync, strFromU8 } from 'fflate';
import { afterEach, describe, expect, it } from 'vitest';
import { groupLevel } from '../src/app/components/vocab/use-shown-rows';
import { setFormTable } from '../src/forms/registry';
import { parseFormTable } from '../src/forms/table';
import { vocabulary } from '../src/vocab/vocabulary';

const GERMAN = parseFormTable(strFromU8(gunzipSync(new Uint8Array(readFileSync(join(process.cwd(), 'public/forms/forms.de.txt.gz'))))));

describe("a Vocabulary row's level", () => {
  afterEach(() => setFormTable('de', null));

  it('is never taken from another word that a printed form spells the same', async () => {
    setFormTable('de', GERMAN);
    await vocabulary.load('de');
    await vocabulary.set('de', [{ word: 'mein', level: 1 }]);
    expect(vocabulary.levelWord('de', 'meinen')).toBe('mein');
    expect(groupLevel('de', { key: 'meinen', words: [{ word: 'meinte', level: 0 }] })).toBe(0);
    expect(groupLevel('de', { key: 'mein', words: [{ word: 'meine', level: 1 }] })).toBe(1);
  });
});
