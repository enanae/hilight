import { strToU8, Zip as StreamingZip, ZipDeflate, zipSync } from 'fflate';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LOCKED_BOOK, openEpub } from '../src/epub/epub';
import { MAX_ENTRY_BYTES, openZip, UnsafeArchiveError } from '../src/epub/zip';
import type { Book } from '../src/types';

/** How many bytes each inflater made, in the order they were made; tests read it to see which files were unpacked. */
const { unpacked } = vi.hoisted(() => ({ unpacked: [] as number[] }));
vi.mock('fflate', async (importOriginal) => {
  const actual = await importOriginal<typeof import('fflate')>();
  class RecordingInflate extends actual.Inflate {
    constructor(ondata: (chunk: Uint8Array, final: boolean) => void) {
      const index = unpacked.push(0) - 1;
      super((chunk, final) => {
        unpacked[index] = (unpacked[index] ?? 0) + chunk.length;
        ondata(chunk, final);
      });
    }
  }
  return { ...actual, Inflate: RecordingInflate };
});

// Typed by hand: the project has no @types/node.
const { readFileSync } = await vi.importActual<{ readFileSync(path: string): Uint8Array }>('node:fs');
const fixture = () => new Uint8Array(readFileSync('public/test-multilingual.epub'));

const CONTAINER = `<?xml version="1.0"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>`;

/** A zip with a mimetype entry, a container.xml pointing at OEBPS/content.opf, and `files`. */
function zip(files: Record<string, string | Uint8Array>, container: string | null = CONTAINER): Uint8Array {
  const entries: Record<string, Uint8Array> = { mimetype: strToU8('application/epub+zip') };
  if (container !== null) entries['META-INF/container.xml'] = strToU8(container);
  for (const [path, content] of Object.entries(files)) {
    entries[path] = typeof content === 'string' ? strToU8(content) : content;
  }
  return zipSync(entries);
}

/** An OPF with the given metadata, manifest items and spine itemrefs. */
function opf({ metadata = '<dc:title>Test</dc:title>', manifest = '', spine = '', spineAttrs = '' }) {
  return `<?xml version="1.0"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">${metadata}</metadata>
  <manifest>${manifest}</manifest>
  <spine ${spineAttrs}>${spine}</spine>
</package>`;
}

function xhtml(body: string, head = ''): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>t</title>${head}</head><body>${body}</body></html>`;
}

/** A one-section book whose section is `OEBPS/c.xhtml`, plus any extra files. */
function oneSection(content: string, extra: Record<string, string | Uint8Array> = {}): Uint8Array {
  return zip({
    'OEBPS/content.opf': opf({
      manifest: '<item id="c" href="c.xhtml" media-type="application/xhtml+xml"/>',
      spine: '<itemref idref="c"/>',
    }),
    'OEBPS/c.xhtml': content,
    ...extra,
  });
}

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);

let created: Blob[];
beforeEach(() => {
  created = [];
  URL.createObjectURL = vi.fn((blob: Blob) => {
    created.push(blob);
    return `blob:test/${created.length}`;
  });
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => vi.restoreAllMocks());

describe('the fixture', () => {
  it('reads metadata and the spine', async () => {
    const book = await openEpub(fixture());
    expect(book.title).toBe('Hilight Test — Multilingual Samples');
    expect(book.author).toBe('hilight');
    expect(book.language).toBe('en');
    expect(book.sectionCount).toBe(8);
  });

  it('accepts a Blob and an ArrayBuffer', async () => {
    const bytes = fixture();
    expect((await openEpub(new Blob([bytes]))).sectionCount).toBe(8);
    expect((await openEpub(bytes.slice().buffer)).sectionCount).toBe(8);
  });

  it('reads the nav document as the table of contents', async () => {
    const book = await openEpub(fixture());
    expect(book.toc.map((item) => item.label)).toEqual([
      'English', 'Spanish (Español)', 'Korean (한국어)', 'Arabic (العربية)', 'Chinese (中文)',
      'French (Français)', 'Japanese (日本語)', 'Plate',
    ]);
    expect(book.toc[2]).toEqual({ label: 'Korean (한국어)', location: { sectionIndex: 2, fragment: null }, children: [] });
  });

  it('returns body HTML, the head stylesheet, and an image as a blob URL', async () => {
    const book = await openEpub(fixture());
    const section = await book.section(0);
    expect(section.index).toBe(0);
    expect(section.html).toContain('<h2>The Garden</h2>');
    expect(section.html).toContain('<img src="blob:test/1" alt="A small dot" loading="lazy" decoding="async">');
    expect(section.html).not.toContain('<style');
    expect(section.css).toContain('line-height: 1.8');
    expect(created[0]?.type).toBe('image/png');
  });

  it('makes each blob URL once and revokes them all on close', async () => {
    const book = await openEpub(fixture());
    await book.section(0);
    await book.section(0);
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    book.close();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:test/1');
  });

  it('leaves links as written and resolves them', async () => {
    const book = await openEpub(fixture());
    expect((await book.section(0)).html).toContain('<a href="spanish.xhtml#market">');
    expect(book.resolve('spanish.xhtml#market', 0)).toEqual({ sectionIndex: 1, fragment: 'market' });
  });

  it('splits text into blocks', async () => {
    const book = await openEpub(fixture());
    const blocks = await book.textBlocks(1);
    expect(blocks).toHaveLength(4);
    expect(blocks[0]).toBe('El Mercado');
    expect(blocks[1]).toMatch(/^Cada domingo por la mañana, María/);
    expect(await book.textBlocks(0)).toContain('Next: the market.');
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });

  it('rejects an index outside the spine', async () => {
    const book = await openEpub(fixture());
    await expect(book.section(8)).rejects.toThrow(RangeError);
    await expect(book.textBlocks(-1)).rejects.toThrow(RangeError);
  });
});

describe('sections read before', () => {
  it('reads a section once while it is among the last few read, and again once it is not', async () => {
    const book = await openEpub(fixture());
    const first = book.section(0);
    expect(book.section(0)).toBe(first);
    await first;
    await Promise.all([book.section(1), book.section(2)]);
    expect(book.section(0)).toBe(first);
    await book.section(3);
    await book.section(4);
    await book.section(5);
    const again = book.section(0);
    expect(again).not.toBe(first);
    expect((await again).html).toBe((await first).html);
  });
});

describe('metadata and spine', () => {
  it('reduces the language to its primary subtag and falls back to defaults', async () => {
    const withLanguage = zip({
      'OEBPS/content.opf': opf({
        metadata: '<dc:language>ES-mx</dc:language>',
        manifest: '<item id="c" href="c.xhtml" media-type="application/xhtml+xml"/>',
        spine: '<itemref idref="c"/>',
      }),
      'OEBPS/c.xhtml': xhtml('<p>x</p>'),
    });
    const book = await openEpub(withLanguage);
    expect([book.title, book.author, book.language]).toEqual(['Untitled', '', 'es']);
    expect((await openEpub(oneSection(xhtml('<p>x</p>')))).language).toBeNull();
  });

  it('reads a language field that names no language as none: "undefined", "und", empty', async () => {
    for (const field of ['undefined', 'und', 'null', '', 'x']) {
      const book = await openEpub(
        zip({
          'OEBPS/content.opf': opf({ metadata: `<dc:language>${field}</dc:language>`, manifest: '<item id="c" href="c.xhtml" media-type="application/xhtml+xml"/>', spine: '<itemref idref="c"/>' }),
          'OEBPS/c.xhtml': xhtml('<p>x</p>'),
        }),
      );
      expect(book.language, field).toBeNull();
    }
  });

  it('keeps linear="no" items and skips non-HTML spine items', async () => {
    const book = await openEpub(zip({
      'OEBPS/content.opf': opf({
        manifest: `<item id="a" href="a.xhtml" media-type="application/xhtml+xml"/>
          <item id="pic" href="pic.png" media-type="image/png"/>
          <item id="b" href="b.xhtml" media-type="application/xhtml+xml"/>`,
        spine: '<itemref idref="a"/><itemref idref="pic"/><itemref idref="b" linear="no"/>',
      }),
      'OEBPS/a.xhtml': xhtml('<p>A</p>'),
      'OEBPS/pic.png': PNG,
      'OEBPS/b.xhtml': xhtml('<p>B</p>'),
    }));
    expect(book.sectionCount).toBe(2);
    expect(await book.textBlocks(1)).toEqual(['B']);
  });
});

describe('text of the fixture', () => {
  it('leaves furigana out of the text', async () => {
    const book = await openEpub(fixture());
    expect((await book.textBlocks(6))[0]).toBe('学校の朝');
  });

  it('has no text in the picture-only section, and an image in its HTML', async () => {
    const book = await openEpub(fixture());
    expect(await book.textBlocks(7)).toEqual([]);
    expect((await book.section(7)).html).toContain('<img');
  });
});

describe('table of contents', () => {
  it('reads a nested EPUB 2 NCX, with fragments and entries outside the spine', async () => {
    const ncx = `<?xml version="1.0"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><navMap>
  <navPoint id="p1"><navLabel><text>Part One</text></navLabel><content src="Text/a.xhtml"/>
    <navPoint id="p2"><navLabel><text> Chapter
      Two </text></navLabel><content src="Text/a.xhtml#ch2"/></navPoint>
  </navPoint>
  <navPoint id="p3"><navLabel><text>Notes</text></navLabel><content src="Text/notes.xhtml"/></navPoint>
</navMap></ncx>`;
    const book = await openEpub(zip({
      'OEBPS/content.opf': opf({
        manifest: `<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
          <item id="a" href="Text/a.xhtml" media-type="application/xhtml+xml"/>`,
        spine: '<itemref idref="a"/>',
        spineAttrs: 'toc="ncx"',
      }),
      'OEBPS/toc.ncx': ncx,
      'OEBPS/Text/a.xhtml': xhtml('<p id="ch2">A</p>'),
    }));
    expect(book.toc).toEqual([
      {
        label: 'Part One',
        location: { sectionIndex: 0, fragment: null },
        children: [{ label: 'Chapter Two', location: { sectionIndex: 0, fragment: 'ch2' }, children: [] }],
      },
      { label: 'Notes', location: null, children: [] },
    ]);
  });

  it('reads nested lists in the nav document, relative to the nav file', async () => {
    const nav = xhtml(`<nav epub:type="landmarks"><ol><li><a href="../Text/a.xhtml">Wrong</a></li></ol></nav>
      <nav epub:type="toc"><ol>
        <li><span>Part</span><ol><li><a href="../Text/a.xhtml#s">Section</a></li></ol></li>
      </ol></nav>`);
    const book = await openEpub(zip({
      'OEBPS/content.opf': opf({
        manifest: `<item id="nav" href="Nav/nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
          <item id="a" href="Text/a.xhtml" media-type="application/xhtml+xml"/>`,
        spine: '<itemref idref="a"/>',
      }),
      'OEBPS/Nav/nav.xhtml': nav,
      'OEBPS/Text/a.xhtml': xhtml('<p>A</p>'),
    }));
    expect(book.toc).toEqual([{
      label: 'Part',
      location: null,
      children: [{ label: 'Section', location: { sectionIndex: 0, fragment: 's' }, children: [] }],
    }]);
  });

  it('is empty without a nav document or NCX', async () => {
    expect((await openEpub(oneSection(xhtml('<p>x</p>')))).toc).toEqual([]);
  });
});

describe('a contents entry that points at a title page', () => {
  const STORY = '<p>The Dursleys of number four, Privet Drive, were proud to say that they were perfectly normal, thank you very much.</p>';

  /**
   * Like a calibre split of a Kindle book: chapter 1's entry points at a page
   * with only its title, then come pages each holding one contents link, then
   * one file with chapters 1 and 2, the second marked by an id.
   */
  function splitBook({ title = '<div>Chapter 1</div><div>The Boy Who Lived</div>', between = '<nav><a href="text.xhtml#c2">Chapter 2</a></nav>', ch2 = 'text.xhtml#c2' } = {}) {
    const ncx = `<?xml version="1.0"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><navMap>
  <navPoint id="n1"><navLabel><text>Chapter 1</text></navLabel><content src="title.xhtml"/></navPoint>
  <navPoint id="n2"><navLabel><text>Chapter 2</text></navLabel><content src="${ch2}"/></navPoint>
</navMap></ncx>`;
    return openEpub(zip({
      'OEBPS/content.opf': opf({
        manifest: `<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
          <item id="t" href="title.xhtml" media-type="application/xhtml+xml"/>
          <item id="m1" href="m1.xhtml" media-type="application/xhtml+xml"/>
          <item id="m2" href="m2.xhtml" media-type="application/xhtml+xml"/>
          <item id="x" href="text.xhtml" media-type="application/xhtml+xml"/>
          <item id="y" href="more.xhtml" media-type="application/xhtml+xml"/>`,
        spine: '<itemref idref="t"/><itemref idref="m1"/><itemref idref="m2"/><itemref idref="x"/><itemref idref="y"/>',
        spineAttrs: 'toc="ncx"',
      }),
      'OEBPS/toc.ncx': ncx,
      'OEBPS/title.xhtml': xhtml(title),
      'OEBPS/m1.xhtml': xhtml(between),
      'OEBPS/m2.xhtml': xhtml('<h1>Contents</h1>'),
      'OEBPS/text.xhtml': xhtml(`${STORY}${STORY}<p id="c2">Chapter 2</p>${STORY}`),
      'OEBPS/more.xhtml': xhtml(`<p id="c3">Chapter 3</p>${STORY}`),
    }));
  }

  const chapters = async (book: Promise<Book>) => (await book).toc.map((item) => item.location);

  it('leads to the top of the section where the next entry points with a fragment', async () => {
    expect(await chapters(splitBook())).toEqual([
      { sectionIndex: 3, fragment: null },
      { sectionIndex: 3, fragment: 'c2' },
    ]);
  });

  it('stays when the title page has a picture', async () => {
    const [first] = await chapters(splitBook({ title: '<img src="ch1.png" alt=""/>' }));
    expect(first).toEqual({ sectionIndex: 0, fragment: null });
  });

  it('stays when a page between holds more than a title', async () => {
    const [first] = await chapters(splitBook({ between: `<p>An epigraph.</p>${STORY}` }));
    expect(first).toEqual({ sectionIndex: 0, fragment: null });
  });

  it('stays when the next entry has no fragment, so its section starts with its own chapter', async () => {
    const [first] = await chapters(splitBook({ ch2: 'text.xhtml' }));
    expect(first).toEqual({ sectionIndex: 0, fragment: null });
  });

  it('stays when a section with text lies between the title page and the next entry', async () => {
    const [first] = await chapters(splitBook({ ch2: 'more.xhtml#c3' }));
    expect(first).toEqual({ sectionIndex: 0, fragment: null });
  });

  it('stays on a part title when the next entry is on the heading at the top of its file', async () => {
    const ncx = `<?xml version="1.0"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><navMap>
  <navPoint id="p1"><navLabel><text>Part One</text></navLabel><content src="part1.xhtml"/></navPoint>
  <navPoint id="c1"><navLabel><text>Chapter 1</text></navLabel><content src="ch01.xhtml#ch01"/></navPoint>
</navMap></ncx>`;
    const book = await openEpub(zip({
      'OEBPS/content.opf': opf({
        manifest: `<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
          <item id="p" href="part1.xhtml" media-type="application/xhtml+xml"/>
          <item id="c" href="ch01.xhtml" media-type="application/xhtml+xml"/>`,
        spine: '<itemref idref="p"/><itemref idref="c"/>',
        spineAttrs: 'toc="ncx"',
      }),
      'OEBPS/toc.ncx': ncx,
      'OEBPS/part1.xhtml': xhtml('<h1>Part One</h1><p>The Philosopher</p>'),
      'OEBPS/ch01.xhtml': xhtml(`<div class="head"><h1 id="ch01">Chapter 1</h1><p class="sub">The Boy Who Lived</p></div>${STORY}${STORY}`),
    }));
    expect(book.toc.map((item) => item.location)).toEqual([
      { sectionIndex: 0, fragment: null },
      { sectionIndex: 1, fragment: 'ch01' },
    ]);
  });
});

describe('sections', () => {
  it('falls back to the HTML parser for malformed XHTML', async () => {
    const book = await openEpub(oneSection('<html><head><title>t</title></head><body><p>One<br>two&nbsp;<p>Three</body></html>'));
    expect(await book.textBlocks(0)).toEqual(['One two', 'Three']);
    expect((await book.section(0)).html).toContain('<p>Three</p>');
  });

  it('keeps the text direction set on the body', async () => {
    const book = await openEpub(oneSection('<html><head><title>t</title></head><body dir="rtl"><p>نص</p></body></html>'));
    expect((await book.section(0)).html).toBe('<div dir="rtl"><p>نص</p></div>');
  });

  it('removes scripts, handlers, javascript: URLs, embedded content and inline styles', async () => {
    const body = `<p class="c" id="i" lang="es" dir="ltr" title="t" style="color: red" onclick="alert(1)">Hi</p>
      <script>alert(2)</script><style>p {}</style>
      <a href="javascript:alert(3)">x</a><iframe src="x.html"></iframe>
      <object data="x.swf"></object><embed src="x.swf"/><form><input/></form>`;
    const { html } = await (await openEpub(oneSection(xhtml(body)))).section(0);
    expect(html).toContain('<p class="c" id="i" lang="es" dir="ltr" title="t">Hi</p>');
    for (const banned of ['script', 'onclick', 'javascript:', 'iframe', 'object', 'embed', 'form', 'style']) {
      expect(html).not.toContain(banned);
    }
  });

  it('loads nothing from outside the book: no sound, video, posters, backgrounds or outside SVG', async () => {
    const body = `<video src="https://tracker.example/v.mp4" poster="https://tracker.example/p.png"><source src="https://tracker.example/s.mp4"/></video>
      <audio src="https://tracker.example/a.mp3"></audio>
      <table background="https://tracker.example/bg.png"><tr><td>cell</td></tr></table>
      <svg xmlns="http://www.w3.org/2000/svg"><use href="https://tracker.example/u.svg#x"/><a href="#here"><text>in the picture</text></a></svg>
      <p><a href="https://example.com/page">a link</a> <a href="c.xhtml#note">a note</a></p>`;
    const { html } = await (await openEpub(oneSection(xhtml(body)))).section(0);
    expect(html).not.toContain('tracker.example');
    expect(html).not.toMatch(/<(video|audio|source)\b/);
    expect(html).toContain('<td>cell</td>');
    expect(html).toContain('<a href="#here"><text>in the picture</text></a>');
    expect(html).toContain('<a href="https://example.com/page">a link</a>');
    expect(html).toContain('<a href="c.xhtml#note">a note</a>');
  });

  it('keeps no declaration that names an address with image-set()', async () => {
    const book = await openEpub(oneSection(xhtml('<p>A</p>', `<style>p { color: red; background-image: image-set("https://tracker.example/x.png" 1x); }</style>`)));
    const { css } = await book.section(0);
    expect(css).not.toContain('tracker.example');
    expect(css).toContain('color: red;');
  });

  it('keeps no rule for the element that holds the book (:host), so a book cannot undo its containment', async () => {
    const style = `<style>:host { contain: none !important; } p { color: red; } @media (min-width: 1px) { :host-context(body) { position: fixed; } }</style>`;
    const book = await openEpub(oneSection(xhtml('<p>A</p>', style)));
    const { css } = await book.section(0);
    expect(css).not.toContain(':host');
    expect(css).not.toContain('contain');
    expect(css).toContain('p { color: red; }');
  });

  it('collects linked and inline stylesheets without @import, @font-face or url()', async () => {
    const head = `<link rel="stylesheet" href="../Styles/main.css"/><style>h1 { color: blue; }</style>`;
    const css = `@import url("other.css");
@font-face { font-family: X; src: url(x.ttf); }
body { margin: 0; background: url(bg.png) no-repeat; color: black; }`;
    const book = await openEpub(zip({
      'OEBPS/content.opf': opf({
        manifest: '<item id="c" href="Text/c.xhtml" media-type="application/xhtml+xml"/>',
        spine: '<itemref idref="c"/>',
      }),
      'OEBPS/Text/c.xhtml': xhtml('<h1>T</h1>', head),
      'OEBPS/Styles/main.css': css,
    }));
    const result = (await book.section(0)).css;
    expect(result).not.toMatch(/@import|@font-face|url\(/);
    expect(result).toContain('margin: 0;');
    expect(result).toContain('color: black;');
    expect(result.indexOf('margin')).toBeLessThan(result.indexOf('color: blue'));
  });

  it('resolves image paths with ../, percent-encoding and different case', async () => {
    const book = await openEpub(zip({
      'OEBPS/content.opf': opf({
        manifest: `<item id="c" href="Text/c.xhtml" media-type="application/xhtml+xml"/>
          <item id="img" href="Images/My%20Pic.png" media-type="image/png"/>`,
        spine: '<itemref idref="c"/>',
      }),
      'OEBPS/Text/c.xhtml': xhtml(`<img src="../Images/My%20Pic.png" srcset="a.png 2x" alt="a"/>
        <img src="../images/my%20pic.PNG" alt="b"/><img src="../Images/missing.png" alt="c"/>
        <img src="https://example.com/x.png" alt="d"/>`),
      'OEBPS/Images/My Pic.png': PNG,
    }));
    const { html } = await book.section(0);
    expect(html).toContain('<img src="blob:test/1" alt="a" loading="lazy" decoding="async">');
    expect(html).toContain('<img src="blob:test/1" alt="b" loading="lazy" decoding="async">');
    expect(html).toContain('<img alt="c">');
    expect(html).toContain('<img alt="d">');
    expect(html).not.toContain('srcset');
    expect(created).toHaveLength(1);
  });

  it('rewrites SVG image references', async () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 10 10">
      <image width="10" height="10" xlink:href="cover.jpg"/></svg>`;
    const book = await openEpub(oneSection(xhtml(svg), { 'OEBPS/cover.jpg': PNG }));
    const { html } = await book.section(0);
    expect(html).toMatch(/<svg[^>]*>\s*<image[^>]*href="blob:test\/1"/);
    expect(created[0]?.type).toBe('image/jpeg');
  });

  it('skips script and style text and splits nested blocks', async () => {
    const book = await openEpub(oneSection(xhtml(
      `<div>Intro <em>text</em><p>Para<script>var x;</script></p>tail</div><ul><li>One</li><li>  </li></ul>`,
    )));
    expect(await book.textBlocks(0)).toEqual(['Intro text', 'Para', 'tail', 'One']);
  });
});

describe('resolve', () => {
  it('handles fragments, percent-encoding, external and dead links', async () => {
    const book = await openEpub(zip({
      'OEBPS/content.opf': opf({
        manifest: `<item id="a" href="Text/a.xhtml" media-type="application/xhtml+xml"/>
          <item id="b" href="Text/Chapter%202.xhtml" media-type="application/xhtml+xml"/>`,
        spine: '<itemref idref="a"/><itemref idref="b"/>',
      }),
      'OEBPS/Text/a.xhtml': xhtml('<p>A</p>'),
      'OEBPS/Text/Chapter 2.xhtml': xhtml('<p>B</p>'),
    }));
    expect(book.resolve('#top', 1)).toEqual({ sectionIndex: 1, fragment: 'top' });
    expect(book.resolve('../Text/Chapter%202.xhtml#n%C3%B6te', 0)).toEqual({ sectionIndex: 1, fragment: 'nöte' });
    expect(book.resolve('./a.xhtml', 1)).toEqual({ sectionIndex: 0, fragment: null });
    expect(book.resolve('http://example.com/a.xhtml', 0)).toBeNull();
    expect(book.resolve('mailto:a@example.com', 0)).toBeNull();
    expect(book.resolve('missing.xhtml', 0)).toBeNull();
    expect(book.resolve('#x', 9)).toBeNull();
  });

  it('drops a fragment that names the section body or html element', async () => {
    const nav = xhtml(`<nav epub:type="toc"><ol>
      <li><a href="../Text/a.xhtml#start">Start</a></li><li><a href="../Text/a.xhtml#p">Paragraph</a></li>
    </ol></nav>`);
    const book = await openEpub(zip({
      'OEBPS/content.opf': opf({
        manifest: `<item id="nav" href="Nav/nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
          <item id="a" href="Text/a.xhtml" media-type="application/xhtml+xml"/>`,
        spine: '<itemref idref="a"/>',
      }),
      'OEBPS/Nav/nav.xhtml': nav,
      'OEBPS/Text/a.xhtml': `<?xml version="1.0"?>
<html xmlns="http://www.w3.org/1999/xhtml" id='doc'><head><title>t</title></head><body class="x" id="start"><p id="p">A</p></body></html>`,
    }));
    expect(book.toc.map((item) => item.location)).toEqual([
      { sectionIndex: 0, fragment: null },
      { sectionIndex: 0, fragment: 'p' },
    ]);
    expect(book.resolve('#doc', 0)).toEqual({ sectionIndex: 0, fragment: null });
    expect(book.resolve('#start', 0)).toEqual({ sectionIndex: 0, fragment: null });
  });
});

describe('errors', () => {
  it('rejects data that is not a zip', async () => {
    await expect(openEpub(strToU8('hello'))).rejects.toThrow(/not a zip/);
  });

  it('rejects a zip without container.xml', async () => {
    await expect(openEpub(zip({ 'a.txt': 'x' }, null))).rejects.toThrow(/container\.xml is missing/);
  });

  it('rejects a container that points at a missing OPF', async () => {
    await expect(openEpub(zip({}))).rejects.toThrow(/OPF/);
  });

  it('rejects an empty spine', async () => {
    await expect(openEpub(zip({ 'OEBPS/content.opf': opf({}) }))).rejects.toThrow(/spine/);
  });
});

/** Offsets of the central directory record and the local header of the entry `name`. */
function headersOf(bytes: Uint8Array, name: string): { central: number; local: number } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let at = 0; at + 46 <= bytes.length; at++) {
    if (view.getUint32(at, true) !== 0x02014b50) continue;
    const length = view.getUint16(at + 28, true);
    if (new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + length)) === name) {
      return { central: at, local: view.getUint32(at + 42, true) };
    }
  }
  throw new Error(`no entry ${name}`);
}

/** Set the compression method of the entry `name` in both of its headers. */
function setMethod(bytes: Uint8Array, name: string, method: number): Uint8Array {
  const copy = bytes.slice();
  const view = new DataView(copy.buffer);
  const { central, local } = headersOf(copy, name);
  view.setUint16(central + 10, method, true);
  view.setUint16(local + 8, method, true);
  return copy;
}

/** Text that deflate cannot shrink much: pseudo-random words. */
function noise(words: number): string {
  let seed = 1;
  return Array.from({ length: words }, () => {
    seed = (seed * 16807) % 2147483647;
    return seed.toString(36);
  }).join(' ');
}

describe('a locked book (story O4)', () => {
  const content = opf({ manifest: '<item id="c" href="c.xhtml" media-type="application/xhtml+xml"/>', spine: '<itemref idref="c"/>' });
  const encryption = (algorithm: string) => `<?xml version="1.0"?>
<encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:enc="http://www.w3.org/2001/04/xmlenc#">
  <enc:EncryptedData><enc:EncryptionMethod Algorithm="${algorithm}"/></enc:EncryptedData>
</encryption>`;
  const book = (extra: Record<string, string>) => zip({ 'OEBPS/content.opf': content, 'OEBPS/c.xhtml': '<html><body><p>Hola.</p></body></html>', ...extra });

  it('is named as locked by its rights file', async () => {
    await expect(openEpub(book({ 'META-INF/rights.xml': '<rights xmlns="http://ns.adobe.com/adept"/>' }))).rejects.toMatchObject({ name: LOCKED_BOOK });
  });

  it('is named as locked when its text is encrypted', async () => {
    await expect(openEpub(book({ 'META-INF/encryption.xml': encryption('http://www.w3.org/2001/04/xmlenc#aes128-cbc') }))).rejects.toMatchObject({ name: LOCKED_BOOK });
  });

  it('opens when only its fonts are hidden', async () => {
    const opened = await openEpub(book({ 'META-INF/encryption.xml': encryption('http://www.idpf.org/2008/embedding') }));
    expect(opened.sectionCount).toBe(1);
    opened.close();
  });
});

describe('the zip reader', () => {
  it('reads a stored and a deflated entry', async () => {
    const text = 'hello '.repeat(100);
    const bytes = zipSync({ stored: [strToU8(text), { level: 0 }], deflated: [strToU8(text), { level: 9 }] });
    const view = new DataView(bytes.buffer);
    expect(view.getUint16(headersOf(bytes, 'stored').central + 10, true)).toBe(0);
    expect(view.getUint16(headersOf(bytes, 'deflated').central + 10, true)).toBe(8);
    const zip = await openZip(bytes);
    expect(await zip.text('stored')).toBe(text);
    expect(await zip.text('deflated')).toBe(text);
    expect(await zip.text('missing')).toBeUndefined();
    expect(zip.key('DEFLATED')).toBe('deflated');
  });

  it('finds the end record behind an archive comment', async () => {
    const bytes = zipSync({ 'a.txt': strToU8('A') });
    const comment = strToU8('a comment with PK\x05\x06 in it');
    const withComment = new Uint8Array(bytes.length + comment.length);
    withComment.set(bytes);
    withComment.set(comment, bytes.length);
    new DataView(withComment.buffer).setUint16(bytes.length - 2, comment.length, true);
    expect(await (await openZip(withComment)).text('a.txt')).toBe('A');
  });

  it('reads entries written with data descriptors', async () => {
    const chunks: Uint8Array[] = [];
    const archive = new StreamingZip((error, chunk) => {
      if (error) throw error;
      chunks.push(chunk);
    });
    const file = new ZipDeflate('a.txt');
    archive.add(file);
    file.push(strToU8('streamed '.repeat(50)), true);
    archive.end();
    const bytes = new Uint8Array(chunks.reduce((sum, chunk) => sum + chunk.length, 0));
    let at = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, at);
      at += chunk.length;
    }
    // Bit 3 of the flags: sizes follow the data instead of being in the local header.
    expect(new DataView(bytes.buffer).getUint16(6, true) & 8).toBe(8);
    expect(await (await openZip(bytes)).text('a.txt')).toBe('streamed '.repeat(50));
  });

  it('fails for an unsupported compression method only when that file is read', async () => {
    const bytes = setMethod(zipSync({ good: strToU8('ok'), bad: strToU8('no') }), 'bad', 12);
    const zip = await openZip(bytes);
    expect(await zip.text('good')).toBe('ok');
    await expect(zip.bytes('bad')).rejects.toThrow(/bad uses compression method 12/);
  });

  it('gives the same book for a Blob and a Uint8Array', async () => {
    const bytes = fixture();
    const [fromBytes, fromBlob] = await Promise.all([openEpub(bytes), openEpub(new Blob([bytes]))]);
    expect(fromBlob.toc).toEqual(fromBytes.toc);
    expect([fromBlob.title, fromBlob.language, fromBlob.sectionCount])
      .toEqual([fromBytes.title, fromBytes.language, fromBytes.sectionCount]);
    // Each book numbers its own blob URLs; the pictures behind them must match.
    const withoutUrls = async (book: typeof fromBlob) => (await book.section(0)).html.replace(/blob:test\/\d+/g, 'blob');
    expect(await withoutUrls(fromBlob)).toEqual(await withoutUrls(fromBytes));
    expect(created).toHaveLength(2);
    const [first, second] = await Promise.all(created.map(async (blob) => new Uint8Array(await blob.arrayBuffer())));
    expect(first).toEqual(second);
    expect(await fromBlob.textBlocks(4)).toEqual(await fromBytes.textBlocks(4));
  });

  it('does not unpack images when the book is opened', async () => {
    const picture = strToU8(noise(500));
    const book = oneSection(xhtml('<img src="pic.png" alt=""/>'), { 'OEBPS/pic.png': picture });
    unpacked.length = 0;
    const opened = await openEpub(book);
    expect(unpacked).not.toContain(picture.length);
    await opened.section(0);
    expect(unpacked).toContain(picture.length);
  });

  it('opens a book whose section uses an unsupported method and fails only that section', async () => {
    const bytes = setMethod(zip({
      'OEBPS/content.opf': opf({
        manifest: `<item id="a" href="a.xhtml" media-type="application/xhtml+xml"/>
          <item id="b" href="b.xhtml" media-type="application/xhtml+xml"/>`,
        spine: '<itemref idref="a"/><itemref idref="b"/>',
      }),
      'OEBPS/a.xhtml': xhtml('<p>A</p>'),
      'OEBPS/b.xhtml': xhtml('<p>B</p>'),
    }), 'OEBPS/b.xhtml', 14);
    const book = await openEpub(bytes);
    expect(await book.textBlocks(0)).toEqual(['A']);
    await expect(book.textBlocks(1)).rejects.toThrow(/compression method 14/);
  });
});

/** Set the unpacked size that the entry `name` states in its central directory record. */
function setStatedSize(bytes: Uint8Array, name: string, size: number): Uint8Array {
  const copy = bytes.slice();
  new DataView(copy.buffer).setUint32(headersOf(copy, name).central + 24, size, true);
  return copy;
}

describe('an archive that would unpack to too much (a zip bomb)', () => {
  it('is refused when an entry grows more than a hundredfold to over a megabyte', async () => {
    const bomb = zipSync({ 'a.txt': new Uint8Array(8 * 2 ** 20) });
    expect(bomb.length).toBeLessThan(2 ** 16);
    await expect(openZip(bomb)).rejects.toThrow(UnsafeArchiveError);
    await expect(openEpub(oneSection(xhtml('<p>A</p>'), { 'OEBPS/bomb.png': new Uint8Array(8 * 2 ** 20) })))
      .rejects.toThrow(UnsafeArchiveError);
  });

  it('is refused when an entry says it unpacks to more than the limit', async () => {
    const bytes = setStatedSize(zipSync({ 'a.txt': strToU8(noise(200)) }), 'a.txt', MAX_ENTRY_BYTES + 1);
    await expect(openZip(bytes)).rejects.toThrow(UnsafeArchiveError);
  });

  it('unpacks no more than an entry says it holds, however much it really holds', async () => {
    const bytes = setStatedSize(zipSync({ 'a.txt': strToU8('lie '.repeat(200_000)) }), 'a.txt', 1000);
    expect(await (await openZip(bytes)).text('a.txt')).toBe('lie '.repeat(250));
  });

  it('still opens text that packs very well, up to a megabyte', async () => {
    const text = 'the same line again\n'.repeat(40_000);
    expect(await (await openZip(zipSync({ 'a.txt': strToU8(text) }))).text('a.txt')).toBe(text);
  });
});

describe('a damaged NCX', () => {
  const NCX_POINTS = `<navPoint id="p1"><navLabel><text>One LABEL</text></navLabel><content src="a.xhtml"/>
      <navPoint id="p2"><navLabel><text>Two</text></navLabel><content src="a.xhtml#two"/></navPoint>
      <navPoint id="p3"><navLabel><text>Three</text></navLabel><content src="a.xhtml#three"/></navPoint>
    </navPoint>
    <navPoint id="p4"><navLabel><text>Four</text></navLabel><content src="b.xhtml"/></navPoint>`;
  const EXPECTED = (one: string) => [
    {
      label: one,
      location: { sectionIndex: 0, fragment: null },
      children: [
        { label: 'Two', location: { sectionIndex: 0, fragment: 'two' }, children: [] },
        { label: 'Three', location: { sectionIndex: 0, fragment: 'three' }, children: [] },
      ],
    },
    { label: 'Four', location: { sectionIndex: 1, fragment: null }, children: [] },
  ];

  const bookWithNcx = (ncx: string) => openEpub(zip({
    'OEBPS/content.opf': opf({
      manifest: `<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
        <item id="a" href="a.xhtml" media-type="application/xhtml+xml"/>
        <item id="b" href="b.xhtml" media-type="application/xhtml+xml"/>`,
      spine: '<itemref idref="a"/><itemref idref="b"/>',
      spineAttrs: 'toc="ncx"',
    }),
    'OEBPS/toc.ncx': ncx,
    'OEBPS/a.xhtml': xhtml('<p id="two">A</p><p id="three">A</p>'),
    'OEBPS/b.xhtml': xhtml('<p>B</p>'),
  }));

  it('is read when stray text and a byte-order mark come before the XML declaration', async () => {
    const ncx = `﻿This book is about categories.

It has 110 sections & a long description.
<?xml version="1.0" encoding="utf-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><navMap>${NCX_POINTS}</navMap></ncx>`;
    expect((await bookWithNcx(ncx)).toc).toEqual(EXPECTED('One LABEL'));
  });

  it('is read when a label holds an unescaped "&"', async () => {
    const ncx = `<?xml version="1.0"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/"><navMap>${NCX_POINTS.replace('One LABEL', 'Cats & Dogs')}</navMap></ncx>`;
    expect((await bookWithNcx(ncx)).toc).toEqual(EXPECTED('Cats & Dogs'));
  });

  it('is read, without lost or doubled entries, when it only parses as HTML', async () => {
    const ncx = `<?xml version="1.0"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/"><head><meta name="dtb:uid" content="x"/></head>
<docTitle><text>Book</text></docTitle><navMap>${NCX_POINTS.replace('One LABEL', 'One&nbsp;<br>LABEL')}</navMap></ncx>`;
    expect((await bookWithNcx(ncx)).toc).toEqual(EXPECTED('One LABEL'));
  });
});

describe('fragments on a section root', () => {
  it('are found at the start of a long section without unpacking all of it', async () => {
    const section = `<?xml version="1.0"?>
<html xmlns="http://www.w3.org/1999/xhtml"><head><title>t</title></head><body id="top"><p id="p">${noise(20000)}</p></body></html>`;
    const book = await openEpub(zip({
      'OEBPS/content.opf': opf({
        manifest: `<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
          <item id="a" href="a.xhtml" media-type="application/xhtml+xml"/>`,
        spine: '<itemref idref="a"/>',
      }),
      'OEBPS/nav.xhtml': xhtml('<nav epub:type="toc"><ol><li><a href="a.xhtml#top">Top</a></li><li><a href="a.xhtml#p">P</a></li></ol></nav>'),
      'OEBPS/a.xhtml': section,
    }));
    expect(book.toc.map((item) => item.location)).toEqual([
      { sectionIndex: 0, fragment: null },
      { sectionIndex: 0, fragment: 'p' },
    ]);
    expect(unpacked).not.toContain(strToU8(section).length);
  });
});

describe('vertical text', () => {
  /** A one-section book with the given spine attributes, metadata and stylesheet. */
  const book = ({ spineAttrs = '', metadata = '<dc:title>Test</dc:title>', css = '' }) =>
    openEpub(zip({
      'OEBPS/content.opf': opf({
        metadata,
        spineAttrs,
        manifest: `<item id="c" href="c.xhtml" media-type="application/xhtml+xml"/>
          <item id="css" href="style.css" media-type="text/css"/>`,
        spine: '<itemref idref="c"/>',
      }),
      'OEBPS/c.xhtml': xhtml('<p>縦書き</p>', '<link rel="stylesheet" href="style.css"/>'),
      'OEBPS/style.css': css,
    }));
  const RTL = 'page-progression-direction="rtl"';

  it('a right-to-left spine with a vertical-rl stylesheet is vertical, in any of the property names', async () => {
    expect((await book({ spineAttrs: RTL, css: '.v { writing-mode: vertical-rl }' })).vertical).toBe(true);
    expect((await book({ spineAttrs: RTL, css: 'body{-epub-writing-mode:vertical-rl;}' })).vertical).toBe(true);
    expect((await book({ spineAttrs: RTL, css: '.v { -webkit-writing-mode: Vertical-RL }' })).vertical).toBe(true);
  });

  it('the primary-writing-mode metadata alone is enough', async () => {
    expect((await book({ metadata: '<dc:title>T</dc:title><meta name="primary-writing-mode" content="vertical-rl"/>' })).vertical).toBe(true);
    expect((await book({ metadata: '<dc:title>T</dc:title><meta property="primary-writing-mode">vertical-rl</meta>' })).vertical).toBe(true);
  });

  it('is not vertical without both signals, or when the declaration is commented out', async () => {
    expect((await book({ css: '.v { writing-mode: vertical-rl }' })).vertical).toBe(false);
    expect((await book({ spineAttrs: RTL, css: '.h { writing-mode: horizontal-tb }' })).vertical).toBe(false);
    expect((await book({ spineAttrs: RTL, css: '/* writing-mode: vertical-rl */' })).vertical).toBe(false);
    expect((await openEpub(fixture())).vertical).toBe(false);
  });

  it('reads no stylesheet for a left-to-right spine', async () => {
    const css = `.v { writing-mode: vertical-rl } ${'x'.repeat(5000)}`;
    const cssUnpacked = () => unpacked.includes(strToU8(css).length);
    unpacked.length = 0;
    await book({ css });
    expect(cssUnpacked()).toBe(false);
    await book({ spineAttrs: RTL, css });
    expect(cssUnpacked()).toBe(true);
  });
});
