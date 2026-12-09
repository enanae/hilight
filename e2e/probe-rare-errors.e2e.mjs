/** Probe (rare paths): a Japanese analyser whose files fail to load; an app update while a word panel is open. Prints PROBE lines. */
export const onlyWhenNamed = true;
export const startsWithOldSettings = true;
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { openApp, PHONE, define } from './edge-lib.mjs';

const log = (...a) => console.log('PROBE', ...a);
const STARTER = new URL('../public/starters/ja.epub', import.meta.url).pathname;
const seen = (page) =>
  page.evaluate(() => ({
    msgs: [...document.querySelectorAll('.error-toast, .app > .toast-area > *, [role="alert"], .language-pack-progress, .open-failure')].map((e) => e.innerText.replace(/\s+/g, ' ').trim()).filter(Boolean),
    words: window.__e2e.words().length,
    busy: window.__e2e.busy(),
    sample: window.__e2e.words().slice(0, 8).map((s) => s.textContent).join('|'),
  }));

async function openJa(ctx, answers) {
  const page = await ctx.newPage(PHONE);
  for (const [path, body] of answers) page.answerWith(path, body);
  await page.goto(ctx.appUrl);
  await page.evaluate(() => { localStorage.setItem('hilight-analysers', JSON.stringify({ ja: 'yes' })); localStorage.setItem('hilight-japanese-word-data', 'ipadic'); });
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'start' });
  await page.setInputFiles('input[type="file"][accept*=".epub"]', [STARTER]);
  return page;
}

export async function japaneseAnalyserFilesFail(ctx) {
  const ok = await openJa(ctx, []);
  await ok.waitFor(() => window.__e2e.words().length > 0 && document.querySelector('.language-pack-progress') === null, { timeout: 60_000, message: 'pack ready' }).catch(() => {});
  const own = [...new Set(ok.requests.filter((u) => u.startsWith(ctx.appUrl)).map((u) => new URL(u).pathname))].filter((p) => !/\/assets\/index|\.css$|\.woff2?$|favicon|icon/.test(p));
  log('requests of the analyser', JSON.stringify(own.slice(0, 40)));
  log('good open', JSON.stringify(await seen(ok)));
  const dict = own.filter((p) => /dict|ipadic|\.dat|\.gz|kuromoji|wasm/i.test(p));
  log('dict files', JSON.stringify(dict));
  if (dict.length === 0) return;
  const bad = await openJa(ctx, dict.map((p) => [p, '{"broken":true}']));
  for (let i = 0; i < 6; i++) {
    await sleep(2500);
    log('broken analyser t=' + (i + 1) * 2.5 + 's', JSON.stringify(await seen(bad)));
  }
  log('errors', JSON.stringify(bad.errors.slice(0, 5)));
}

export async function updateWhileAWordPanelIsOpen(ctx) {
  const page = await openApp(ctx, PHONE);
  await page.waitFor(() => navigator.serviceWorker?.controller != null, { timeout: 15_000, message: 'worker controls the page' });
  await define(page, 'casa');
  await page.wholeSheet();
  await page.clickButton('Note', { within: '.hl-popup' });
  const f = await page.waitFor(() => { const el = window.__e2e.popup()?.querySelector('.note-tab-field'); return el && window.__e2e.rect(el); }, { message: 'note field' });
  await page.click(f.x, f.y);
  await page.session.send('Input.insertText', { text: 'nota antes de actualizar' });
  const worker = join(ctx.buildDir, 'sw.js');
  const versionA = readFileSync(worker, 'utf8');
  const cacheA = versionA.match(/hilight-app-[0-9a-f]+/)[0];
  try {
    writeFileSync(worker, versionA.replaceAll(cacheA, `${cacheA.slice(0, -4)}c0c0`));
    await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
    await page.waitFor(() => navigator.serviceWorker.getRegistration().then((r) => r.waiting !== null), { timeout: 20_000, message: 'new worker waiting' });
  } finally {
    writeFileSync(worker, versionA);
  }
  await sleep(500);
  const toast = await page.evaluate(() => {
    const b = window.__e2e.button('Reload to update');
    if (!b) return { shown: false, all: [...document.querySelectorAll('button')].filter((x) => /update/i.test(x.textContent)).map((x) => x.outerHTML.slice(0, 120)) };
    const r = b.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { shown: true, rect: [r.left, r.top, r.width, r.height].map(Math.round), covered: !b.contains(hit) ? (hit?.className || hit?.tagName) : null, popup: window.__e2e.popup() !== null, focus: document.activeElement?.className };
  });
  log('update offered with the panel open', JSON.stringify(toast));
  // Does the toast stay while the reader goes on reading? Close the panel and wait.
  await page.key('Escape');
  await sleep(6000);
  log('toast after 6 s', await page.evaluate(() => !!window.__e2e.button('Reload to update')));
  if (await page.evaluate(() => !!window.__e2e.button('Reload to update'))) {
    await page.clickButton('Reload to update');
    await page.waitFor(() => document.readyState === 'complete' && window.__e2e?.words().length > 0 && !window.__e2e.busy(), { timeout: 20_000, message: 'reloaded' });
    await sleep(800);
    await define(page, 'casa');
    await page.wholeSheet();
    await page.clickButton('Note', { within: '.hl-popup' });
    log('note after update', JSON.stringify(await page.waitFor(() => window.__e2e.popup()?.querySelector('.note-tab-field')?.value ?? null).catch(() => null)));
  }
}
