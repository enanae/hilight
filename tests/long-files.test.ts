import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { openEpub } from '../src/epub/epub';
import { cutIntoParts, cutLongParagraphs, cutOffset, LONGEST_PARAGRAPH_CHARS, PART_CHARS } from '../src/epub/long-files';

const XHTML = 'http://www.w3.org/1999/xhtml';

/** A sentence of about 60 characters, numbered so that each is told apart. */
const sentence = (n: number) => `Marta vivía en una casa pequeña junto al río, día ${n}. `;
/** About `chars` characters of sentences, from sentence `from` on. */
function text(chars: number, from = 0): string {
  let out = '';
  for (let n = from; out.length < chars; n++) out += sentence(n);
  return out.trim();
}

function bodyOf(markup: string): Element {
  const doc = new DOMParser().parseFromString(`<html xmlns="${XHTML}"><head/><body>${markup}</body></html>`, 'application/xhtml+xml');
  return doc.getElementsByTagName('body')[0]!;
}


describe('cutOffset', () => {
  it('cuts after the first sentence end from the wanted place on', () => {
    const t = 'Uno dos tres. Cuatro cinco seis. Siete.';
    expect(t.slice(0, cutOffset(t, 5, 20))).toBe('Uno dos tres. ');
  });

  it('cuts after a Chinese full stop, which has no space after it', () => {
    const t = '他走了很久。她来了。';
    expect(t.slice(0, cutOffset(t, 2, 10))).toBe('他走了很久。');
  });

  it('falls back to the last space, then to the place itself, never inside a character', () => {
    expect(cutOffset('aaaa bbbb cccc', 7, 5)).toBe(5);
    const emoji = 'ab😀cd';
    expect(cutOffset(emoji, 3, 1)).toBe(4);
  });
});

describe('cutLongParagraphs', () => {
  it('leaves paragraphs of ordinary length as they are', () => {
    const body = bodyOf(`<p>${text(3000)}</p><p>${text(500)}</p>`);
    const before = body.innerHTML;
    cutLongParagraphs(body);
    expect(body.innerHTML).toBe(before);
  });

  it('cuts a very long paragraph at sentence ends into copies of it, keeping every character and the id on the first', () => {
    const long = text(LONGEST_PARAGRAPH_CHARS * 3);
    const body = bodyOf(`<p id="p1" class="x" lang="es">${long}</p><p>Fin.</p>`);
    cutLongParagraphs(body);
    const pieces = Array.from(body.children);
    expect(pieces.length).toBeGreaterThan(3);
    expect(pieces.at(-1)!.textContent).toBe('Fin.');
    expect(pieces.slice(0, -1).map((p) => p.textContent).join('')).toBe(long);
    for (const piece of pieces.slice(0, -1)) {
      expect(piece.localName).toBe('p');
      expect(piece.getAttribute('class')).toBe('x');
      expect(piece.getAttribute('lang')).toBe('es');
      expect(piece.textContent!.length).toBeLessThan(LONGEST_PARAGRAPH_CHARS);
      // Each piece ends a sentence.
      expect(piece.textContent!.trim()).toMatch(/\.$/u);
    }
    expect(pieces.filter((p) => p.hasAttribute('id')).map((p) => p.getAttribute('id'))).toEqual(['p1']);
  });

  it('keeps words in italics whole, as copies around each piece of them', () => {
    const body = bodyOf(`<p>${text(6000)} <em>${text(12000, 500)}</em></p>`);
    const all = body.textContent;
    cutLongParagraphs(body);
    expect(body.textContent).toBe(all);
    expect(body.getElementsByTagName('em').length).toBeGreaterThan(1);
  });

  it('cuts text that sits straight in the body into blocks', () => {
    const long = text(LONGEST_PARAGRAPH_CHARS * 2);
    const body = bodyOf(long);
    cutLongParagraphs(body);
    expect(body.children.length).toBeGreaterThan(1);
    expect(body.textContent).toBe(long);
  });
});

describe('cutIntoParts', () => {
  it('keeps a section of ordinary length whole', () => {
    const body = bodyOf(`<p>${text(5000)}</p>`);
    expect(cutIntoParts(body).bodies).toEqual([body]);
  });

  it('cuts a very long section before paragraphs into parts of about equal length, losing no text', () => {
    const paragraphs = Array.from({ length: 1200 }, (_, i) => `<p id="p${i}">${text(500, i * 10)}</p>`);
    const body = bodyOf(`<div class="book">${paragraphs.join('')}</div>`);
    const blocks = Array.from(body.getElementsByTagName('p')).map((p) => p.textContent);
    const { bodies, partById } = cutIntoParts(body);
    const total = blocks.join('').length;
    expect(bodies.length).toBe(Math.ceil(total / PART_CHARS));
    // Every part keeps the wrapper (its class styles the text) and whole paragraphs only.
    const parts = bodies.map((part) => Array.from(part.getElementsByTagName('p')).map((p) => p.textContent));
    expect(parts.flat()).toEqual(blocks);
    for (const part of bodies) {
      expect(part.children[0]!.getAttribute('class')).toBe('book');
      expect(part.textContent!.length).toBeLessThanOrEqual(PART_CHARS + 1000);
    }
    // Each paragraph's id says which part holds it.
    const second = bodies[1]!.getElementsByTagName('p')[0]!.getAttribute('id')!;
    expect(partById.get(second)).toBe(1);
    expect(partById.get('p0')).toBe(0);
  });
});

describe('a book kept in one file', () => {
  const CONTAINER = `<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`;
  const chapters = Array.from({ length: 6 }, (_, c) =>
    `<h2 id="c${c}">Capítulo ${c + 1}</h2>${Array.from({ length: 300 }, (_, i) => `<p>${text(400, c * 10_000 + i * 10)}</p>`).join('')}`);
  function book(body: string): Uint8Array {
    const nav = `<?xml version="1.0"?><html xmlns="${XHTML}" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>n</title></head><body><nav epub:type="toc"><ol>${chapters
      .map((_, c) => `<li><a href="book.xhtml#c${c}">Capítulo ${c + 1}</a></li>`)
      .join('')}</ol></nav></body></html>`;
    const opf = `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Uno</dc:title><dc:language>es</dc:language></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="b" href="book.xhtml" media-type="application/xhtml+xml"/><item id="e" href="end.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="b"/><itemref idref="e"/></spine></package>`;
    return zipSync({
      mimetype: strToU8('application/epub+zip'),
      'META-INF/container.xml': strToU8(CONTAINER),
      'OEBPS/content.opf': strToU8(opf),
      'OEBPS/nav.xhtml': strToU8(nav),
      'OEBPS/book.xhtml': strToU8(`<?xml version="1.0" encoding="UTF-8"?><html xmlns="${XHTML}"><head><title>b</title><style>p { margin: 0 }</style></head><body>${body}</body></html>`),
      'OEBPS/end.xhtml': strToU8(`<?xml version="1.0" encoding="UTF-8"?><html xmlns="${XHTML}"><head><title>e</title></head><body><p>Fin del libro.</p></body></html>`),
    });
  }

  it('is shown in parts, each a section, with its chapters found in the part that holds them', async () => {
    const opened = await openEpub(book(chapters.join('')));
    expect(opened.sectionCount).toBeGreaterThan(3);
    const parts = opened.sectionCount - 1;
    expect(opened.partOf?.(0)).toEqual({ number: 1, of: parts });
    expect(opened.partOf?.(parts - 1)).toEqual({ number: parts, of: parts });
    expect(opened.partOf?.(parts)).toBeNull();
    // The file after it comes after its last part.
    expect(await opened.textBlocks(parts)).toEqual(['Fin del libro.']);
    // Each chapter of the contents leads to the part whose text holds its heading.
    for (const [c, item] of opened.toc.entries()) {
      const at = item.location!;
      const section = await opened.section(at.sectionIndex);
      expect(section.html).toContain(`id="c${c}"`);
    }
    // No text is lost or doubled across the parts, and each part keeps the file's stylesheet.
    const all: string[] = [];
    for (let i = 0; i < parts; i++) {
      all.push(...(await opened.textBlocks(i)));
      expect((await opened.section(i)).css).toContain('margin');
    }
    expect(all.filter((b) => b.startsWith('Capítulo')).length).toBe(6);
    expect(all.length).toBe(6 * 301);
  });

  it('shows a book kept in one paragraph in parts of ordinary paragraphs', async () => {
    const opened = await openEpub(book(`<p>${text(PART_CHARS * 2.5)}</p>`));
    expect(opened.sectionCount).toBe(4);
    const blocks = await opened.textBlocks(0);
    expect(blocks.length).toBeGreaterThan(10);
    expect(Math.max(...blocks.map((b) => b.length))).toBeLessThan(LONGEST_PARAGRAPH_CHARS);
  });

  it('cuts a chapter-long paragraph in a file of ordinary length too (a PDF set without gaps or indents)', async () => {
    const opened = await openEpub(book(`<h2 id="c0">Capítulo 1</h2><p>${text(PART_CHARS / 2)}</p>`));
    expect(opened.sectionCount).toBe(2);
    const blocks = await opened.textBlocks(0);
    expect(blocks.length).toBeGreaterThan(10);
    expect(Math.max(...blocks.map((b) => b.length))).toBeLessThan(LONGEST_PARAGRAPH_CHARS);
    expect(blocks.slice(1).join(' ')).toBe(text(PART_CHARS / 2));
  });

  it('keeps a file of ordinary length as one section', async () => {
    const opened = await openEpub(book(chapters[0]!));
    expect(opened.sectionCount).toBe(2);
    expect(opened.partOf?.(0)).toBeNull();
  });
});
