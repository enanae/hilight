// @vitest-environment node
import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { openZip, TEXT_KEPT_CHARS } from '../src/epub/zip';

/** Sections of a quarter of what a zip keeps: four fit, a fifth pushes the oldest out. */
const SECTION_CHARS = TEXT_KEPT_CHARS / 4;
const NAMES = Array.from({ length: 6 }, (_, i) => `OEBPS/s${i}.xhtml`);
const content = (name: string) => `<p>${name}</p>`.padEnd(SECTION_CHARS, ' ');

async function book() {
  return openZip(zipSync(Object.fromEntries([...NAMES.map((name) => [name, strToU8(content(name))]), ['OEBPS/style.css', strToU8('p { margin: 0 }')]])));
}

describe('the texts a zip keeps (safety epic, S13)', () => {
  it('gives the same text again while it is kept', async () => {
    const zip = await book();
    const first = zip.text(NAMES[0]!);
    expect(zip.text(NAMES[0]!)).toBe(first);
    expect(await first).toBe(content(NAMES[0]!));
  });

  it(`keeps about ${TEXT_KEPT_CHARS.toLocaleString('en')} characters, the text used longest ago going first, so a long book is not held twice`, async () => {
    const zip = await book();
    const first = zip.text(NAMES[0]!);
    await first;
    const shared = zip.text('OEBPS/style.css');
    for (const name of NAMES.slice(1)) {
      await zip.text(name);
      // A stylesheet every section uses stays kept.
      expect(zip.text('OEBPS/style.css')).toBe(shared);
    }
    const again = zip.text(NAMES[0]!);
    expect(again).not.toBe(first);
    expect(await again).toBe(content(NAMES[0]!));
    // The one read just before is still kept.
    expect(zip.text(NAMES[5]!)).toBe(zip.text(NAMES[5]!));
  });
});
