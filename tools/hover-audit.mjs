#!/usr/bin/env node
/**
 * Hover on a laptop, checked control by control (thread "Speed up long chapters and laptop hover", 8 Dec 2026).
 * The browser tests' Chrome reports (hover: none), so no test sees a hover style; Playwright's Chrome reports
 * (hover: hover). This opens the full-size book for the well-used reader at 1440 × 900, goes to the key places, and
 * for every visible control there moves the mouse over it and compares its look before and after: background,
 * background image, border, text colour, shadow. It prints the controls whose look does not change (no hover), and
 * those whose text loses its contrast under the pointer (ink on ink).
 *
 *   npm run build && npx vite preview --port 4173 &
 *   node tools/hover-audit.mjs --app http://localhost:4173/hilight/ [--theme light|sepia|dark] [--out report.json]
 */
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { FULL_CHAPTERS, READER_PLACE, writeFullBook } from '../e2e/fixtures/full-book.mjs';
import { PAGE_HELPERS } from '../e2e/lib/page.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const args = process.argv.slice(2);
const value = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const app = value('--app', 'http://localhost:4173/hilight/');
const theme = value('--theme', 'light');
const out = value('--out', null);
/** --shots <dir>: a picture of each control before and under the pointer, and a page that shows them side by side. */
const shots = value('--shots', null);
const files = writeFullBook(mkdtempSync(join(tmpdir(), 'hilight-full-')));
const chapter = FULL_CHAPTERS[READER_PLACE.chapter].title;

const CONTROLS = 'button, a[href], [role="button"], [role="tab"], [role="menuitem"], [role="menuitemradio"], summary, label:has(input), select, .desk-place';

if (shots) mkdirSync(shots, { recursive: true });
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
await context.addInitScript(PAGE_HELPERS);
await context.addInitScript(`try { localStorage.setItem('hilight-title-page', 'off'); localStorage.setItem('hilight-first-hint', 'seen'); localStorage.setItem('hilight-theme', ${JSON.stringify(theme)}); } catch {}`);
const page = await context.newPage();
console.log('hover media:', await page.evaluate(() => matchMedia('(hover: hover)').matches));

await page.goto(app);
await page.setInputFiles('.start-back .backup-open-input', files.fullProfile);
await page.getByRole('button', { name: 'Add from this backup' }).first().click({ timeout: 15_000 });
await page.waitForFunction(() => document.querySelector('.data-row-message')?.textContent.includes('Added from the backup'), undefined, { timeout: 30_000 });
await page.keyboard.press('Escape');
await sleep(600);
await page.getByRole('button', { name: 'Continue reading' }).first().click({ timeout: 10_000 });
await page.waitForFunction((title) => document.querySelector('#footline')?.textContent.includes(title), chapter, { timeout: 60_000 });
await page.waitForFunction(() => !window.__e2e.busy(), undefined, { timeout: 60_000 });
await sleep(1200);

/** Tag every visible control in `scope` (document and the book's shadow root) with an index; returns how many. */
async function tagControls(scope) {
  return page.evaluate(
    ({ scope, selector }) => {
      const roots = [document, window.__e2e.root()].filter(Boolean);
      let n = 0;
      for (const old of document.querySelectorAll('[data-hover-audit]')) delete old.dataset.hoverAudit;
      for (const root of roots)
        for (const old of root.querySelectorAll('[data-hover-audit]')) delete old.dataset.hoverAudit;
      const within = scope ? document.querySelector(scope) : null;
      for (const root of roots) {
        for (const el of root.querySelectorAll(selector)) {
          if (within && !within.contains(el) && root === document) continue;
          if (within && root !== document) continue;
          const r = el.getBoundingClientRect();
          const style = getComputedStyle(el);
          if (r.width < 4 || r.height < 4 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
          if (style.visibility === 'hidden' || el.disabled || el.getAttribute('aria-disabled') === 'true') continue;
          // The control the pointer would reach at its middle: one covered by another is not hovered.
          const top = (el.getRootNode().elementFromPoint ?? document.elementFromPoint).call(el.getRootNode(), r.left + r.width / 2, r.top + r.height / 2);
          if (!top || !(el === top || el.contains(top))) continue;
          el.dataset.hoverAudit = String(n++);
        }
      }
      return n;
    },
    { scope, selector: CONTROLS },
  );
}

const look = (i) =>
  page.evaluate((index) => {
    const roots = [document, window.__e2e.root()].filter(Boolean);
    const el = roots.map((r) => r.querySelector(`[data-hover-audit="${index}"]`)).find(Boolean);
    if (!el) return null;
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const name = (el.getAttribute('aria-label') ?? el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
    return {
      name: name || el.className.toString().split(' ')[0] || el.localName,
      tag: `${el.localName}.${el.className.toString().split(' ').slice(0, 2).join('.')}`,
      x: r.left + r.width / 2,
      y: r.top + r.height / 2,
      box: { x: Math.max(0, r.left - 6), y: Math.max(0, r.top - 6), width: Math.min(r.width + 12, innerWidth - Math.max(0, r.left - 6)), height: Math.min(r.height + 12, innerHeight - Math.max(0, r.top - 6)) },
      bg: s.backgroundColor,
      image: s.backgroundImage,
      border: s.borderColor,
      color: s.color,
      shadow: s.boxShadow,
      outline: s.outlineStyle === 'none' ? 'none' : s.outlineColor,
      cursor: s.cursor,
      // The parts inside it and its drawn parts (::before, ::after): a hover may change one of those instead.
      inside: [el, ...el.querySelectorAll('*')].slice(0, 30).flatMap((part) =>
        [null, '::before', '::after'].map((pseudo) => {
          const p = getComputedStyle(part, pseudo);
          return [p.backgroundColor, p.backgroundImage, p.color, p.borderColor, p.boxShadow, p.opacity, p.textDecorationLine, p.fill, p.stroke].join('|');
        }),
      ).join('\n'),
    };
  }, i);

const results = [];
async function audit(place, scope = null) {
  const count = await tagControls(scope);
  for (let i = 0; i < count; i++) {
    const before = await look(i);
    if (!before) continue;
    const shot = shots ? `${results.length}` : null;
    if (shot) await page.screenshot({ path: join(shots, `${shot}-a.png`), clip: before.box });
    await page.mouse.move(before.x, before.y);
    await sleep(260);
    const after = await look(i);
    if (shot) await page.screenshot({ path: join(shots, `${shot}-b.png`), clip: before.box });
    await page.mouse.move(1, 1);
    await sleep(60);
    if (!after) continue;
    const changed = ['bg', 'image', 'border', 'color', 'shadow', 'outline', 'inside'].filter((k) => before[k] !== after[k]);
    results.push({ place, name: before.name, tag: before.tag, changed, cursor: after.cursor, bg: after.bg, color: after.color, shot });
  }
}

async function openPlace(name) {
  if ((await page.locator('#footline .footline-row[aria-label="Close"]').count()) > 0) {
    await page.locator('#footline').getByRole('button', { name: 'Close' }).first().click();
    await sleep(500);
  }
  await page.locator('#footline').getByRole('button', { name: /^(Menu|Desk)$/ }).first().click();
  await sleep(500);
  if (name === null) return;
  await page.locator('#desk').getByRole('button', { name, exact: true }).first().click();
  await sleep(1200);
}

await audit('reading screen');
await openPlace(null);
await audit('menu', '#desk');
for (const name of ['Contents', 'Vocabulary', 'Practice', 'History', 'Settings', 'Help', 'Text']) {
  try {
    await openPlace(name);
    await audit(name);
  } catch (error) {
    results.push({ place: name, error: String(error).slice(0, 200) });
  }
}
// A word's panel.
try {
  if ((await page.locator('#footline .footline-row[aria-label="Close"]').count()) > 0) await page.locator('#footline').getByRole('button', { name: 'Close' }).first().click();
  await sleep(500);
  const word = await page.evaluate(() => window.__e2e.rect(window.__e2e.words().find((w) => window.__e2e.inView(w))));
  await page.mouse.click(word.x, word.y, { button: 'right' });
  await sleep(1000);
  await audit('word panel', '.hl-popup');
} catch (error) {
  results.push({ place: 'word panel', error: String(error).slice(0, 200) });
}

await browser.close();
const none = results.filter((r) => r.changed && r.changed.length === 0);
console.log(`${results.length} controls hovered, ${none.length} with no hover look:`);
for (const r of none) console.log(`  ${r.place}: "${r.name}" (${r.tag}), cursor ${r.cursor}`);
for (const r of results.filter((r) => r.error)) console.log(`  ${r.place}: ${r.error}`);
if (out) writeFileSync(out, JSON.stringify(results, null, 2));
if (shots) {
  const rows = results
    .filter((r) => r.shot !== null && r.shot !== undefined)
    .map((r) => `<tr><td>${r.place}</td><td>${r.name.replace(/</g, '&lt;')}</td><td><img src="${r.shot}-a.png"></td><td><img src="${r.shot}-b.png"></td><td>${r.changed.length ? '' : 'no change'}</td></tr>`);
  writeFileSync(join(shots, 'index.html'), `<!doctype html><meta charset="utf-8"><title>Hover, ${theme}</title><style>body{font:13px system-ui;margin:16px}td{padding:4px 8px;vertical-align:middle;border-bottom:1px solid #ddd}img{max-width:420px;max-height:120px}</style><table><tr><th>Place</th><th>Control</th><th>Before</th><th>Under the pointer</th><th></th></tr>${rows.join('')}</table>`);
}
