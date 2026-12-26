#!/usr/bin/env node
/** Draws the dev site's icons (tools/dev-site/icons/) from public/icon.svg, in blue. Run again if that icon changes; needs Playwright. */
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, 'icons');
const { chromium } = createRequire(import.meta.url)('playwright');
/** The live icon's paper, highlighter and letters, and what each is here. */
const COLOURS = { '#fbfaf6': '#2450a4', '#fde3a0': '#5d8ff0', '#1c1b18': '#ffffff' };
const PNGS = { 'favicon-16.png': 16, 'favicon-32.png': 32, 'icon-180.png': 180, 'icon-192.png': 192, 'icon-512.png': 512 };

/** An .ico file that holds these PNG pictures. */
function ico(pictures) {
  const HEADER = 6;
  const ENTRY = 16;
  const head = Buffer.alloc(HEADER + ENTRY * pictures.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(pictures.length, 4);
  let offset = head.length;
  pictures.forEach(({ size, png }, i) => {
    const at = HEADER + ENTRY * i;
    head.writeUInt8(size, at);
    head.writeUInt8(size, at + 1);
    head.writeUInt16LE(1, at + 4);
    head.writeUInt16LE(32, at + 6);
    head.writeUInt32LE(png.length, at + 8);
    head.writeUInt32LE(offset, at + 12);
    offset += png.length;
  });
  return Buffer.concat([head, ...pictures.map(({ png }) => png)]);
}

const live = readFileSync(join(HERE, '..', '..', 'public', 'icon.svg'), 'utf8');
const svg = Object.entries(COLOURS).reduce((drawing, [from, to]) => drawing.replaceAll(from, to), live);
writeFileSync(join(OUT, 'icon.svg'), svg);

const browser = await chromium.launch();
const page = await browser.newPage();
const drawn = {};
for (const [name, size] of Object.entries(PNGS)) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
  drawn[name] = await page.screenshot({ path: join(OUT, name) });
}
await browser.close();
writeFileSync(join(OUT, 'favicon.ico'), ico([{ size: 16, png: drawn['favicon-16.png'] }, { size: 32, png: drawn['favicon-32.png'] }]));
