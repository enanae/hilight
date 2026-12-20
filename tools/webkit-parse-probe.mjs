#!/usr/bin/env node
// TEMPORARY experiment (not to merge): does WebKit keep the memory of a DOMParser document per chapter?
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { setTimeout as sleep } from 'node:timers/promises';
import { longChapters } from '../e2e/fixtures/long-books.mjs';

const mb = () => {
  const lines = execFileSync('ps', ['-eo', 'rss=,args='], { encoding: 'utf8' }).split('\n').filter((l) => /WebProcess/.test(l));
  return Math.round(Math.max(0, ...lines.map((l) => Number(l.trim().split(/\s+/)[0]) / 1024)));
};
const chapters = longChapters('es').map((ps, i) => `<?xml version="1.0" encoding="utf-8"?>\n<html xmlns="http://www.w3.org/1999/xhtml"><head><title>${i}</title></head><body><h2>${i}</h2>\n${ps.map((p) => `<p>${p.replace(/[<>&]/g, ' ')}</p>`).join('\n')}</body></html>`);
console.log('chapters', chapters.length, 'characters', chapters.reduce((n, c) => n + c.length, 0));
const playwright = createRequire(import.meta.url)('playwright');
const browser = await playwright.webkit.launch();
const variants = {
  nothing: () => 0,
  domparserXhtml: (list, passes) => {
    let n = 0;
    for (let pass = 0; pass < passes; pass++) for (const c of list) { const d = new DOMParser().parseFromString(c, 'application/xhtml+xml'); n += d.getElementsByTagName('p').length; }
    return n;
  },
  domparserHtml: (list, passes) => {
    let n = 0;
    for (let pass = 0; pass < passes; pass++) for (const c of list) { const d = new DOMParser().parseFromString(c, 'text/html'); n += d.getElementsByTagName('p').length; }
    return n;
  },
  oneDocument: (list, passes) => {
    let n = 0;
    const doc = document.implementation.createHTMLDocument('');
    for (let pass = 0; pass < passes; pass++) for (const c of list) { doc.body.innerHTML = c.slice(c.indexOf('<body>') + 6, c.lastIndexOf('</body>')); n += doc.body.getElementsByTagName('p').length; doc.body.textContent = ''; }
    return n;
  },
  oneTemplate: (list, passes) => {
    let n = 0;
    const t = document.createElement('template');
    for (let pass = 0; pass < passes; pass++) for (const c of list) { t.innerHTML = c.slice(c.indexOf('<body>') + 6, c.lastIndexOf('</body>')); n += t.content.querySelectorAll('p').length; t.innerHTML = ''; }
    return n;
  },
};
for (const [name, fn] of Object.entries(variants)) {
  for (const passes of [1, 3]) {
    if (name === 'nothing' && passes === 3) continue;
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.setContent('<p>probe</p>');
    await sleep(2000);
    const before = mb();
    const t0 = Date.now();
    // Each chapter in its own task, as the app reads them (await between).
    const count = await page.evaluate(async ({ src, list, passes }) => {
      const f = eval(`(${src})`);
      let n = 0;
      for (const c of list) { n += f([c], passes); await new Promise((r) => setTimeout(r, 0)); }
      return n;
    }, { src: fn.toString(), list: chapters, passes });
    const ms = Date.now() - t0;
    const after = mb();
    await sleep(20000);
    const later = mb();
    console.log(`RESULT ${name.padEnd(16)} passes ${passes}: page ${before} -> ${after} MB (+${after - before}), 20 s later ${later} MB (+${later - before}); ${count} paragraphs, ${ms} ms`);
    await context.close();
    await sleep(2000);
  }
}
await browser.close();
