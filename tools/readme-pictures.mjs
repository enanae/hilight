#!/usr/bin/env node
/**
 * Refresh the pictures on the project's GitHub page (docs/readme/) from the screen library, so they show the app as it
 * is now. They were made by hand once and went out of date (design check, 17 Dec 2026, I4). Run it after the library's
 * pictures of these screens are retaken (tools/screen-library.mjs).
 *
 *   node tools/readme-pictures.mjs [--library <dir>]
 *
 * Each picture is the library's phone picture, made 480 px wide. marking.gif and social-preview.png are not made here.
 * sort.png is Sort in the Spanish starter book (the screens scene starter-sort), since the library's other phone
 * pictures of Sort are of test books, whose words are made up.
 */
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const at = process.argv.indexOf('--library');
const LIBRARY = at > 0 ? process.argv[at + 1] : process.env.HILIGHT_SCREEN_LIBRARY || '/mnt/project-files/current-screens';
const WIDTH = 480;

/** The README's picture, and the library picture it is made from. */
const PICTURES = [
  ['start.png', 'light/phone/67-start-returning.png'],
  ['practice.png', 'light/phone/55-practice-front.png'],
  ['card.png', 'light/phone/77-panel-low.png'],
  ['dark.png', 'dark/phone/03-reading-mid.png'],
  ['practice-dark.png', 'dark/phone/55-practice-front.png'],
  ['sort.png', 'light/phone/99-starter-sort.png'],
];

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const [name, from] of PICTURES) {
  const source = join(LIBRARY, from);
  if (!existsSync(source)) {
    console.warn(`Skipped ${name}: ${source} is not in the library`);
    continue;
  }
  await page.setContent(`<body style="margin:0"><img src="data:image/png;base64,${readFileSync(source).toString('base64')}" style="display:block;width:${WIDTH}px"></body>`);
  await page.waitForFunction(() => document.images[0]?.complete && document.images[0].naturalWidth > 0);
  await page.locator('img').screenshot({ path: join(ROOT, 'docs/readme', name) });
  console.log(`Wrote docs/readme/${name} from ${from}`);
}
await browser.close();
