#!/usr/bin/env node
/**
 * Fails when a drawing uses a size or an icon that the app does not have. The guide is docs/drawing-check.md.
 *
 *   node tools/drawing-check.mjs drawing.html                       a drawing of the phone
 *   node tools/drawing-check.mjs drawing.html --screen=laptop       a drawing of the laptop
 *   node tools/drawing-check.mjs page.html --inside=.phone          only what is inside these, on a page with text around the drawings
 *   node tools/drawing-check.mjs page.html --skip=".text,.sample"   leave these out, such as the book's own text
 *   node tools/drawing-check.mjs page.html --press=".more,.done"    press these in turn, and measure after each
 *   node tools/drawing-check.mjs page.html --times=1.3              the reader has made the letters this much larger
 */
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { appIconLines, appSizes } from './drawing/app-sizes.mjs';
import { offTheAppsSizes } from './drawing/measure.mjs';
import { optionsFrom } from './strain/command-line.mjs';
import { printTable } from './strain/table.mjs';

const WINDOW = { phone: { width: 393, height: 659 }, laptop: { width: 1280, height: 800 } };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' };

/** A drawing made of several files needs a server: a browser does not load modules from a plain file. */
async function serve(folder) {
  const server = createServer(async (request, response) => {
    const path = decodeURIComponent(new URL(request.url, 'http://drawing').pathname);
    try {
      const content = await readFile(join(folder, path));
      response.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' }).end(content);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((ready) => server.listen(0, '127.0.0.1', ready));
  return server;
}

/** Everything on a page that is open in Playwright and is not the app's. For scripts that take a drawing through many states. */
export async function faultsOn(page, { screen = 'phone', inside, skip, times = [] } = {}) {
  return page.evaluate(offTheAppsSizes, { sizes: appSizes(screen, { times }), iconLines: appIconLines(), inside, skip, largerLetters: times.some((scale) => scale > 1) });
}

async function faultsInFile(file, { screen = 'phone', inside, skip, press = '', times }) {
  const { chromium } = createRequire(import.meta.url)('playwright');
  const server = await serve(dirname(resolve(file)));
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: WINDOW[screen] });
    await page.goto(`http://127.0.0.1:${server.address().port}/${basename(file)}`, { waitUntil: 'networkidle' });
    const measure = () => faultsOn(page, { screen, inside, skip, times: listIn(times).map(Number) });
    const faults = await measure();
    for (const button of listIn(press)) {
      await page.locator(button).first().click();
      faults.push(...(await measure()));
    }
    return eachOnce(faults);
  } finally {
    await browser.close();
    server.close();
  }
}

const listIn = (words = '') => words.split(',').filter(Boolean);
const eachOnce = (faults) => [...new Map(faults.map((fault) => [`${fault.kind} ${fault.size}`, fault])).values()];

async function main() {
  const { options, files } = optionsFrom(process.argv.slice(2));
  if (files.length !== 1) throw new Error('Name one drawing: node tools/drawing-check.mjs drawing.html');
  const faults = await faultsInFile(files[0], options);
  if (!faults.length) return console.log("Every size and icon in the drawing is the app's own.");
  printTable(['What', 'In the drawing', 'Times', 'Where'], faults.map((f) => [f.kind, f.size, f.count, f.where.join(', ')]));
  const { letters, between, inside, corners, buttons } = appSizes(options.screen ?? 'phone');
  console.log(`\nThe app has: letters ${letters.join(', ')}; between things ${between.join(', ')}; inside a thing ${inside.join(', ')}; corners ${corners.join(', ')}; buttons ${buttons.join(', ')} px.`);
  process.exitCode = 1;
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
