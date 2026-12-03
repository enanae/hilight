import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { openZip, TEXTS_KEPT } from '../src/epub/zip';

const NAMES = Array.from({ length: TEXTS_KEPT + 4 }, (_, i) => `OEBPS/s${i}.xhtml`);

async function book() {
  return openZip(zipSync(Object.fromEntries(NAMES.map((name) => [name, strToU8(`<p>${name}</p>`)]))));
}

describe('the texts a zip keeps (safety epic, S13)', () => {
  it('gives the same text again while it is kept', async () => {
    const zip = await book();
    const first = zip.text(NAMES[0]!);
    expect(zip.text(NAMES[0]!)).toBe(first);
    expect(await first).toBe(`<p>${NAMES[0]}</p>`);
  });

  it(`keeps only the ${TEXTS_KEPT} used most lately, so a long book is not held twice`, async () => {
    const zip = await book();
    const first = zip.text(NAMES[0]!);
    const shared = zip.text(NAMES[1]!);
    for (const name of NAMES.slice(2)) {
      await zip.text(name);
      // A stylesheet every section uses stays kept.
      expect(zip.text(NAMES[1]!)).toBe(shared);
    }
    const again = zip.text(NAMES[0]!);
    expect(again).not.toBe(first);
    expect(await again).toBe(`<p>${NAMES[0]}</p>`);
  });
});
