/** Books that open on a cover, a dedication or pictures: Contents marks the right entry, and the text keeps its column. */
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { zipStored } from './fixtures/zip.mjs';
import { open, shot } from './lib/open-counting-lookups.mjs';

export const knownDefects = {};

/** A 1 × 1 PNG. */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

/** A book shaped like the test readers' novel: a cover file (an image), a blurb, a title page, two chapters. `blurbEntry`: the blurb has an entry of its own. */
function coverBook(dir, blurbEntry) {
  const page = (title, body) =>
    `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="es" lang="es"><head><meta charset="UTF-8"/><title>${title}</title></head><body>${body}</body></html>`;
  const text = 'El niño vivía con sus tíos en una casa de la calle. Nadie sabía que era especial, y él tampoco lo sabía todavía.';
  const sections = [
    ['cover.xhtml', page('Cubierta', '<div><img src="cover.png" alt=""/></div>')],
    ['blurb.xhtml', page('Sinopsis', `<p>${text}</p><p>${text}</p>`)],
    ['title.xhtml', page('Título', '<h1>El libro de prueba</h1>')],
    ['c1.xhtml', page('Uno', `<h2>1 El niño</h2><p>${text}</p><p>${text}</p>`)],
    ['c2.xhtml', page('Dos', `<h2>2 La carta</h2><p>${text}</p>`)],
  ];
  const toc = [['Cubierta', 'cover.xhtml'], ...(blurbEntry ? [['Sinopsis', 'blurb.xhtml']] : []), ['El libro de prueba', 'title.xhtml'], ['1 El niño', 'c1.xhtml'], ['2 La carta', 'c2.xhtml']];
  const opf = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid" xml:lang="es">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">urn:uuid:e2e-cover-${blurbEntry ? 2 : 1}</dc:identifier><dc:title>Libro con cubierta ${blurbEntry ? 2 : 1}</dc:title><dc:language>es</dc:language><meta property="dcterms:modified">2026-11-30T00:00:00Z</meta></metadata>
  <manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="img" href="cover.png" media-type="image/png"/>${sections.map(([f], i) => `<item id="s${i}" href="${f}" media-type="application/xhtml+xml"/>`).join('')}</manifest>
  <spine>${sections.map((_, i) => `<itemref idref="s${i}"/>`).join('')}</spine>
</package>`;
  const nav = page('Contents', `<nav xmlns:epub="http://www.idpf.org/2007/ops" epub:type="toc"><ol>${toc.map(([l, h]) => `<li><a href="${h}">${l}</a></li>`).join('')}</ol></nav>`);
  const bytes = zipStored([
    ['mimetype', 'application/epub+zip'],
    ['META-INF/container.xml', '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'],
    ['OEBPS/content.opf', opf],
    ['OEBPS/nav.xhtml', nav],
    ['OEBPS/cover.png', PNG],
    ...sections.map(([f, html]) => [`OEBPS/${f}`, html]),
  ]);
  const file = join(dir, `cover-${blurbEntry ? 'blurb-entry' : 'no-blurb-entry'}.epub`);
  writeFileSync(file, bytes);
  return file;
}

export async function contentsMarksTheEntryAfterACover(ctx) {
  for (const blurbEntry of [false, true]) {
    const book = coverBook(ctx.tempDir('books'), blurbEntry);
    const page = await open(ctx, { book: null });
    await page.setInputFiles('input[type="file"][accept*=".epub"]', [book]);
    await page.waitFor(() => document.querySelector('.reader-area.open') && !window.__e2e.busy() && document.querySelector('#footline .footline-place'), { message: 'the book open', timeout: 15000 });
    await page.settled({ atLeast: 500 });
    const current = async () => {
      await page.openPlace('Contents');
      await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'Contents' });
      await page.settled({ atLeast: 400 });
      const result = await page.evaluate(() => ({
        current: [...document.querySelectorAll('#toc-panel [aria-current="true"] .toc-name')].map((e) => e.textContent.trim()),
      }));
      return result;
    };
    const first = await current();
    // The reader opens on the first file with words (the blurb) or on the cover; either way the cover's entry is only current on the cover.
    if (first.current.includes('Cubierta')) assert.deepEqual(first.current, ['Cubierta']);
    else {
      assert.deepEqual(first.current, blurbEntry ? ['Sinopsis'] : [], `the blurb (${blurbEntry ? 'its own entry' : 'no entry'}): ${JSON.stringify(first)}`);
    }
    await shot(page, `phone-12-contents-after-cover-${blurbEntry ? 'blurb-entry' : 'no-blurb-entry'}`);
    // To chapter 1 and back to Contents: its entry is current.
    await page.clickButton('1 El niño', { within: '#toc-panel' });
    await page.waitFor(() => !document.querySelector('#toc-panel.open') && !window.__e2e.busy(), { message: 'chapter 1' });
    assert.deepEqual((await current()).current, ['1 El niño']);
    await page.close();
  }
}

/** The Spanish starter book until December 2026 (Gutenberg's Ratón Pérez). */
const STARTER_ES = new URL('../tests/fixtures/raton-perez.epub', import.meta.url).pathname;

/**
 * On a phone, the Spanish starter book's dedication (set 30% from the left) and its pictures (floated left and
 * right) leave the text its whole column, and in dark and sepia its black-on-white drawings take the page's colour
 * instead of standing as white boxes (live walk-through, 3 Dec).
 */
export async function picturesAndDedicationLeaveTheTextItsColumn(ctx) {
  for (const theme of ['dark', 'sepia']) {
    const page = await open(ctx, { book: STARTER_ES, settings: { 'hilight-theme': theme } });
    const found = await page.waitFor(
      () => {
        const root = window.__e2e.root();
        const book = root.querySelector('#hilight-book');
        const dedication = [...root.querySelectorAll('div, p')].find((el) => el.textContent.trim().startsWith('Hace cerca de'));
        const pictures = [...root.querySelectorAll('#hilight-book img')];
        if (!book || !dedication || pictures.length < 2 || pictures.some((img) => !img.complete)) return null;
        const column = book.getBoundingClientRect().width;
        const beside = pictures.filter((img) => {
          for (let el = img; el && el !== book; el = el.parentElement) if (getComputedStyle(el).float !== 'none') return true;
          return false;
        });
        return {
          dedicationShare: dedication.getBoundingClientRect().width / column,
          beside: beside.length,
          lineArt: pictures.filter((img) => img.hasAttribute('data-hl-line-art')).length,
          pictures: pictures.length,
        };
      },
      { message: 'the first story with its dedication and pictures', timeout: 15000 },
    );
    assert.ok(found.dedicationShare > 0.7, `the dedication takes most of the column, not ${Math.round(found.dedicationShare * 100)}%`);
    assert.equal(found.beside, 0, 'no picture floats beside the text on a phone');
    assert.ok(found.lineArt >= 2, `the drawings are taken for line art (${found.lineArt} of ${found.pictures})`);
    await page.evaluate(() => {
      const root = window.__e2e.root();
      [...root.querySelectorAll('.hl-word')].find((w) => w.textContent === 'advenimiento')?.scrollIntoView({ block: 'center' });
    });
    await shot(page, `phone-pictures-${theme}`);
    await page.close();
  }
}
