/**
 * Sub-chapters in Contents wear the same card look as chapters (8 Dec): before, an expanded chapter's entries kept the
 * old look, a rule line across the card and the reader's place shaded past the card's edge with an ink edge.
 */
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { zipStored } from './fixtures/zip.mjs';

const S = ['Marta vivía en una casa pequeña junto al río.', 'Cada mañana abría la ventana y miraba el agua.', 'Tomás hablaba poco y arreglaba relojes antiguos.'];
function book() {
  const names = ['Primera parte', 'El río', 'La casa', 'Los relojes', 'Segunda parte', 'La carta', 'El otoño'];
  const page = (t, body) => `<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE html><html xmlns="http://www.w3.org/1999/xhtml" xml:lang="es" lang="es"><head><meta charset="UTF-8"/><title>${t}</title></head><body>${body}</body></html>`;
  const body = (t) => `<h2>${t}</h2>${Array.from({ length: 8 }, () => S.map((s) => `<p>${s}</p>`).join('')).join('')}`;
  const li = (i) => `<li><a href="s${i}.xhtml">${names[i]}</a>`;
  const nav = page('Contents', `<nav xmlns:epub="http://www.idpf.org/2007/ops" epub:type="toc" id="toc"><ol>${li(0)}<ol>${li(1)}</li>${li(2)}</li>${li(3)}</li></ol></li>${li(4)}<ol>${li(5)}</li>${li(6)}</li></ol></li></ol></nav>`);
  const opf = `<?xml version="1.0" encoding="UTF-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid" xml:lang="es"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">urn:uuid:nested-shot</dc:identifier><dc:title>Partes</dc:title><dc:language>es</dc:language><meta property="dcterms:modified">2026-11-25T00:00:00Z</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>${names.map((_, i) => `<item id="s${i}" href="s${i}.xhtml" media-type="application/xhtml+xml"/>`).join('')}</manifest><spine>${names.map((_, i) => `<itemref idref="s${i}"/>`).join('')}</spine></package>`;
  return zipStored([
    ['mimetype', 'application/epub+zip'],
    ['META-INF/container.xml', `<?xml version="1.0" encoding="UTF-8"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`],
    ['OEBPS/content.opf', opf],
    ['OEBPS/nav.xhtml', nav],
    ...names.map((n, i) => [`OEBPS/s${i}.xhtml`, page(n, body(n))]),
  ]);
}

export async function subChaptersWearTheCardLookOfChapters(ctx) {
  const file = join(ctx.tmp ?? '/tmp', 'sub-chapters.epub');
  writeFileSync(file, book());
  const page = await ctx.newPage({ width: 390, height: 844 });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(file);
  await page.openPlace('Contents');
  await page.waitFor(() => document.querySelector('#toc-panel.open .toc-link'), { message: 'Contents open' });
  await page.evaluate(() => [...document.querySelectorAll('#toc-panel .toc-link')].find((b) => b.textContent.includes('La casa'))?.click());
  await page.settled();
  if (!(await page.evaluate(() => document.querySelector('#toc-panel.open')))) await page.openPlace('Contents');
  await page.waitFor(() => document.querySelector('#toc-panel.open .toc-link'), { message: 'Contents open again' });
  await page.evaluate(() => document.querySelectorAll('#toc-panel .toc-toggle[aria-expanded="false"]').forEach((b) => b.click()));
  await page.waitFor(() => document.querySelectorAll('#toc-panel .toc-entry > ul > .toc-entry').length === 5, { message: 'every chapter open' });
  const rows = await page.evaluate(() =>
    [...document.querySelectorAll('#toc-panel .toc-row')].map((row) => {
      const style = getComputedStyle(row);
      return {
        name: row.querySelector('.toc-name')?.textContent.trim(),
        note: row.querySelector('.toc-note')?.textContent.trim(),
        border: style.borderTopStyle,
        margin: style.marginInlineStart,
        shadow: style.boxShadow,
        // The place's shading is the row's rounded mark (row-mark.css), drawn as its ::after.
        background: getComputedStyle(row, '::after').opacity === '1' ? getComputedStyle(row, '::after').backgroundColor : style.backgroundColor,
        hairline: getComputedStyle(row, '::before').content !== 'none',
      };
    }),
  );
  assert.equal(rows.length, 7, JSON.stringify(rows));
  for (const row of rows) {
    // No rule line of the old look, no ink edge, no shading spilling past the card.
    assert.equal(row.border, 'none', `no rule line above ${row.name}`);
    assert.equal(row.margin, '0px', `${row.name} stays inside the card`);
    assert.equal(row.shadow, 'none', `no ink edge on ${row.name}`);
    // A hairline above every row but the first, sub-chapters included.
    assert.equal(row.hairline, row !== rows[0], `hairline above ${row.name}`);
  }
  // After a jump the sub-chapter gone to is "Viewing"; the place left keeps the shading until the reader reads on.
  assert.equal(rows.find((row) => row.note === 'Viewing')?.name, 'La casa', 'the sub-chapter gone to is "Viewing"');
  const place = rows.find((row) => row.note === 'Your place');
  assert.ok(place, `the place left is named (${JSON.stringify(rows)})`);
  assert.notEqual(place.background, 'rgba(0, 0, 0, 0)', 'the place is shaded');
  await page.close();
}
