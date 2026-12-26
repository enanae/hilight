/**
 * A contents page written as plain lines, as many Project Gutenberg books have, becomes the book's entries (red team
 * 21 Dec, F8: the Finnish starter's only entry was "SISÄLTÖ:" for all 73 pages).
 */
import { describe, expect, it, vi } from 'vitest';
import { entriesFromContentsPage, namesContents } from '../src/epub/contents-in-text';
import { openEpub } from '../src/epub/epub';

const { readFileSync } = await vi.importActual<{ readFileSync(path: string): Uint8Array }>('node:fs');

const page = (body: string) => new DOMParser().parseFromString(`<html><body>${body}</body></html>`, 'text/html');

describe('a contents page written as text', () => {
  it('names contents in several languages, with or without a colon', () => {
    for (const label of ['SISÄLTÖ:', 'Contents', 'Inhalt.', 'Índice', 'Содержание', '目次']) expect(namesContents(label)).toBe(true);
    for (const label of ['Kultalintu.', 'Chapter 1', 'Contents of the box']) expect(namesContents(label)).toBe(false);
  });

  it('lists each line found again further on as a heading of its own, leading to that heading', () => {
    const doc = page(`
      <h2 id="c">SISÄLTÖ:</h2>
      <p>Pässi ja porsas.<br/>Kultalintu.<br/>Kettu paimenena.</p>
      <p id="a" style="margin-top: 4em">Pässi ja porsas.</p><p id="t1">Olipa kerran pässi.</p>
      <p id="b" style="margin-top: 4em">Kultalintu.</p><p id="t2">Kultalintu lensi.</p>
      <p id="k">Kettu paimenena.</p>`);
    expect(entriesFromContentsPage(doc, 'c')).toEqual([
      { label: 'Pässi ja porsas', id: 'a' },
      { label: 'Kultalintu', id: 'b' },
      { label: 'Kettu paimenena', id: 'k' },
    ]);
  });

  it('lists nothing when the lines are not found again, or there are too few of them', () => {
    const lost = page('<h2 id="c">Contents</h2><p>One<br/>Two<br/>Three</p><p id="x">Something else</p>');
    expect(entriesFromContentsPage(lost, 'c')).toEqual([]);
    const short = page('<h2 id="c">Contents</h2><p>One<br/>Two</p><p id="a">One</p><p id="b">Two</p>');
    expect(entriesFromContentsPage(short, 'c')).toEqual([]);
  });

  it('gives an old Finnish book of tales (Gutenberg) its stories as entries, each leading into the text', async () => {
    const book = await openEpub(new Uint8Array(readFileSync('tests/fixtures/satukirja.epub')).buffer);
    const labels = book.toc.map((item) => item.label);
    expect(labels).not.toContain('SISÄLTÖ:');
    expect(labels.slice(1, 4)).toEqual(['Pässi ja porsas, jotka menivät metsään asumaan', 'Kultalintu', 'Kettu paimenena']);
    expect(labels.length).toBeGreaterThan(15);
    expect(book.toc.every((item) => item.location !== null)).toBe(true);
  });
});
