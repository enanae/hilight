import { strToU8, zipSync } from 'fflate';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openEpub } from '../src/epub/epub';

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
    expect(book.sectionCount).toBe(5);
  });

  it('accepts a Blob and an ArrayBuffer', async () => {
    const bytes = fixture();
    expect((await openEpub(new Blob([bytes]))).sectionCount).toBe(5);
    expect((await openEpub(bytes.slice().buffer)).sectionCount).toBe(5);
  });

  it('reads the nav document as the table of contents', async () => {
    const book = await openEpub(fixture());
    expect(book.toc.map((item) => item.label)).toEqual([
      'English', 'Spanish (Español)', 'Korean (한국어)', 'Arabic (العربية)', 'Chinese (中文)',
    ]);
    expect(book.toc[2]).toEqual({ label: 'Korean (한국어)', location: { sectionIndex: 2, fragment: null }, children: [] });
  });

  it('returns body HTML, the head stylesheet, and an image as a blob URL', async () => {
    const book = await openEpub(fixture());
    const section = await book.section(0);
    expect(section.index).toBe(0);
    expect(section.html).toContain('<h2>The Garden</h2>');
    expect(section.html).toContain('<img src="blob:test/1" alt="A small dot">');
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
    await expect(book.section(5)).rejects.toThrow(RangeError);
    await expect(book.textBlocks(-1)).rejects.toThrow(RangeError);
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
    expect(html).toContain('<img src="blob:test/1" alt="a">');
    expect(html).toContain('<img src="blob:test/1" alt="b">');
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
