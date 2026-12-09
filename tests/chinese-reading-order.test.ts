import { describe, expect, it } from 'vitest';
// @ts-expect-error: Node's modules have no type declarations in this project (no @types/node); the test runs in Node.
import { readFileSync } from 'node:fs';
import { sectionsFromPageHtml } from '../src/dictionary/wiktionary-page';
import { entryFrom } from '../src/dictionary/wiktionary';
import { chineseInCommonReadingOrder, inCommonReadingOrder } from '../src/dictionary/chinese-reading-order';
import { fittingSense } from '../src/app/sense-fit';

/** The Chinese section of Wiktionary's 地 page, trimmed to its headings, Mandarin readings and definition lists. */
const page = JSON.parse(readFileSync('tests/fixtures/wiktionary-zh-di-page.json', 'utf8')) as unknown;
/** The same of 還: one etymology read two ways ("Pronunciation 1" huán, "Pronunciation 2" hái), its simplified form 还. */
const huan = JSON.parse(readFileSync('tests/fixtures/wiktionary-zh-huan-page.json', 'utf8')) as unknown;

describe("a Chinese character's definitions, its commonest reading first", () => {
  it('reads the Mandarin reading of each entry on the page', () => {
    const sections = sectionsFromPageHtml(page);
    expect(sections[0]?.readings).toEqual(['dì']);
    expect(sections[1]?.readings).toEqual(['de', 'di']);
    // Etymology 3 is Cantonese only: no Mandarin reading.
    expect(sections[2]?.readings).toBeUndefined();
  });

  it('reads the readings of each pronunciation under one etymology, for a character whose simplified form differs', async () => {
    const sections = sectionsFromPageHtml(huan);
    expect(sections[0]?.readings).toEqual(['huán']);
    expect(sections[1]?.readings).toEqual(['hái', 'huán']);
    const entry = entryFrom(sections, '還', undefined, 'zh')!;
    expect(entry.definitions[0]?.text).toMatch(/^to return/);
    // Alone in running text 還 is mostly hái, "still".
    expect((await chineseInCommonReadingOrder('zh', entry)).definitions[0]?.text).toMatch(/^still/);
  });

  it('keeps a description in place of a gloss as one that says what the word does', () => {
    const entry = entryFrom(sectionsFromPageHtml(page), '地', undefined, 'zh')!;
    const particle = entry.definitions.find((d) => d.readings?.includes('de'));
    expect(particle?.text).toMatch(/^Particle indicating the preceding word is used as an adverb/);
    expect(particle?.describes).toBe(true);
    expect(entry.definitions[0]?.describes).toBeUndefined();
  });

  it('puts 地 de, the adverb particle of 慢慢地, before dì "earth"', () => {
    const entry = entryFrom(sectionsFromPageHtml(page), '地', undefined, 'zh')!;
    expect(entry.definitions[0]?.text).toBe('earth');
    const ordered = inCommonReadingOrder(entry, ['de', 'dì']);
    expect(ordered.definitions[0]?.text).toMatch(/^Particle indicating/);
    expect(ordered.definitions[1]?.text).toBe('earth');
    expect(ordered.definitions).toHaveLength(entry.definitions.length);
  });

  it("takes the commonest reading from the app's own character table", async () => {
    const entry = entryFrom(sectionsFromPageHtml(page), '地', undefined, 'zh')!;
    const ordered = await chineseInCommonReadingOrder('zh', entry);
    expect(ordered.definitions[0]?.text).toMatch(/^Particle indicating/);
  });

  it('leaves an entry alone when it has no readings, one reading, or is not Chinese', async () => {
    const plain = { word: '地', phonetic: '', definitions: [{ partOfSpeech: '', text: 'earth' }] };
    expect(inCommonReadingOrder(plain, ['de', 'dì'])).toBe(plain);
    const entry = entryFrom(sectionsFromPageHtml(page), '地', undefined, 'zh')!;
    expect(inCommonReadingOrder(entry, ['dì'])).toBe(entry);
    expect(await chineseInCommonReadingOrder('ja', entry)).toBe(entry);
  });

  it('lets the translation still choose: 地 that turns into "ground" is dì', () => {
    const entry = inCommonReadingOrder(entryFrom(sectionsFromPageHtml(page), '地', undefined, 'zh')!, ['de', 'dì']);
    const fit = fittingSense(entry.definitions, { whole: 'The horse fell to the ground.', own: ['ground'], to: 'en' });
    expect(entry.definitions[fit]?.text).toMatch(/ground/);
  });

  it('takes the described use when 地 turns into no word of its own', () => {
    const entry = entryFrom(sectionsFromPageHtml(page), '地', undefined, 'zh')!;
    const fit = fittingSense(entry.definitions, { whole: 'He slowly and quietly went to find something to eat.', own: [], to: 'en' });
    expect(entry.definitions[fit]?.text).toMatch(/^Particle indicating/);
  });
});
