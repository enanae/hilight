// @vitest-environment node
/** The lists fetched from the site while the reader reads (src/downloads/site-lists.ts): word lists, families, tables of forms. */
import { gzipSync, strToU8 } from 'fflate';
import { describe, expect, it, vi } from 'vitest';
import { siteFolder, siteLists, siteText } from '../src/downloads/site-lists';

const gzipped = (text: string) => new Response(gzipSync(strToU8(text)) as BodyInit);

describe('a list of the site', () => {
  it('is fetched once for each language, from its folder, however often it is asked for', async () => {
    const lists = siteLists((language) => `words/${language}.txt.gz`, (text, language) => `${language}: ${text}`);
    const fetchFile = vi.fn(async (_url: string) => gzipped('one two'));
    expect(await Promise.all([lists.load('th', fetchFile), lists.load('th', fetchFile)])).toEqual(['th: one two', 'th: one two']);
    await lists.load('th', fetchFile);
    expect(fetchFile.mock.calls).toEqual([[`${siteFolder('words')}th.txt.gz`]]);
  });

  it('is null when it cannot be fetched or read, and is tried again the next time', async () => {
    const read = vi.fn((text: string) => text).mockImplementationOnce(() => {
      throw new Error('not a list');
    });
    const lists = siteLists(() => 'words/th.txt.gz', read);
    expect(await lists.load('th', () => Promise.reject(new TypeError('Failed to fetch')))).toBeNull();
    expect(await lists.load('th', async () => new Response('', { status: 404 }))).toBeNull();
    expect(await lists.load('th', async () => gzipped('damaged'))).toBeNull();
    expect(await lists.load('th', async () => gzipped('one'))).toBe('one');
  });

  it('is read as it is when the server had it unpacked on the way', async () => {
    expect(await siteText('words/th.txt.gz', async () => new Response('one'))).toBe('one');
  });
});
