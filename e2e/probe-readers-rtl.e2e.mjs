/** Probe (not a test): an Arabic reader's main jobs on a phone and a laptop. Logs what it finds and takes pictures. */
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { openSettingsAt } from './lib/settings.mjs';

export const onlyWhenNamed = true;

const DIR = '/tmp/probe-shots/rtl';
mkdirSync(DIR, { recursive: true });
const log = (...a) => console.log('PROBE', ...a);
const shot = (page, name) => page.screenshot(`${DIR}/${name}.png`);

async function fingerDrag(page, from, dx, dy) {
  await page.touch('touchStart', [from]);
  for (let i = 1; i <= 8; i++) {
    await page.touch('touchMove', [{ x: from.x + (dx * i) / 8, y: from.y + (dy * i) / 8 }]);
    await sleep(16);
  }
  await page.touch('touchEnd', []);
}

const popupWord = (page) => page.evaluate(() => window.__e2e.popup()?.querySelector('.hl-popup-word, .word-panel-low-word')?.textContent ?? null);
const pressedIndex = (page) => page.evaluate(() => {
  const f = window.__e2e.root().querySelector('.hl-pressed');
  return f ? window.__e2e.words().indexOf(f) : -1;
});

export async function phoneArabicTour(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.arabicPlain);
  await page.settled({ atLeast: 500 });
  await shot(page, 'p01-open');
  log('html dir', await page.evaluate(() => document.documentElement.dir), 'footline dir', await page.evaluate(() => document.querySelector('#footline .footline-row')?.getAttribute('dir') ?? document.querySelector('#footline [dir]')?.getAttribute('dir')));

  // Tap a word.
  const words = await page.evaluate(() => window.__e2e.words().filter((s) => window.__e2e.inView(s)).slice(4, 8).map((s) => s.textContent));
  const r = await page.wordRect(words[0]);
  await page.click(r.x, r.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'panel' });
  await page.settled({ atLeast: 400 });
  await shot(page, 'p02-panel');
  const nav = await page.evaluate(() => {
    const p = window.__e2e.popup();
    const prev = p.querySelector('[aria-label="Previous word"]');
    const next = p.querySelector('[aria-label="Next word"]');
    return {
      prev: prev && window.__e2e.rect(prev), next: next && window.__e2e.rect(next),
      nextIcon: next?.querySelector('svg')?.outerHTML.slice(0, 120),
      popupDir: getComputedStyle(p).direction,
      title: p.querySelector('.hl-popup-word, .word-panel-low-word')?.textContent,
    };
  });
  log('panel nav', JSON.stringify(nav));
  const i0 = await pressedIndex(page);
  // Press Next
  if (nav.next) {
    await page.click(nav.next.x, nav.next.y);
    await page.settled({ atLeast: 400 });
    const i1 = await pressedIndex(page);
    const rects = await page.evaluate((a, b) => [window.__e2e.rect(window.__e2e.words()[a]), window.__e2e.rect(window.__e2e.words()[b])], i0, i1);
    log('Next button moved from word', i0, 'to', i1, 'x', rects[0].x.toFixed(0), '->', rects[1].x.toFixed(0), '(RTL forward means x goes down on the same line)');
  }
  // Swipe on the handle leftwards and rightwards.
  for (const dx of [-120, 120]) {
    const handle = await page.evaluate(() => {
      const h = window.__e2e.popup()?.querySelector('.hl-popup-handle');
      return h ? window.__e2e.rect(h) : null;
    });
    if (!handle) { log('no handle'); break; }
    const before = await pressedIndex(page);
    await fingerDrag(page, { x: handle.x - dx / 2, y: handle.y }, dx, 0);
    await page.settled({ atLeast: 400 });
    log(`swipe dx=${dx} on handle: word ${before} -> ${await pressedIndex(page)}`);
  }
  // Mark the word: level buttons
  const levels = await page.evaluate(() => [...window.__e2e.popup().querySelectorAll('button')].filter((b) => /Learning|Known|Unknown/.test(b.textContent)).map((b) => ({ t: b.textContent.trim(), pressed: b.getAttribute('aria-pressed'), checked: b.getAttribute('aria-checked'), role: b.getAttribute('role'), x: window.__e2e.rect(b).x })));
  log('level buttons', JSON.stringify(levels));
  await page.clickButton('Learning', { within: '.hl-popup', partial: true }).catch((e) => log('no Learning', e.message));
  await page.settled({ atLeast: 400 });
  await shot(page, 'p03-marked');
  await shot(page, 'p04-whole');
  await page.key('Escape');
  await page.settled({ atLeast: 300 });

  // Mark three more words with long press -> Learning
  for (const w of words.slice(1, 4)) {
    const rr = await page.wordRect(w);
    await page.click(rr.x, rr.y);
    await page.waitFor(() => window.__e2e.popup() !== null, { message: 'panel' });
    await page.settled({ atLeast: 300 });
    await page.clickButton('Learning', { within: '.hl-popup', partial: true }).catch(() => {});
    await page.settled({ atLeast: 300 });
    await page.key('Escape');
    await page.settled({ atLeast: 300 });
  }

  // Phrase: long press and drag? Use selection on two words via long-press then drag handles is complex; skip.

  // Contents
  await page.openPlace('Contents');
  await page.settled({ atLeast: 500 });
  await shot(page, 'p05-contents');
  log('contents', JSON.stringify(await page.evaluate(() => { const t = document.querySelector('#toc-panel'); return { dir: t.getAttribute('dir'), rect: window.__e2e.rect(t), text: t.innerText.slice(0, 200) }; })));
  await page.clickButton('Close', { within: '#footline' }).catch(() => page.key('Escape'));
  await page.settled({ atLeast: 400 });

  // Vocabulary
  await page.openPlace('Vocabulary');
  await page.settled({ atLeast: 600 });
  await shot(page, 'p06-vocab');
  const vrows = await page.evaluate(() => [...document.querySelectorAll('#vocab-panel .vocab-list button, #vocab-panel .vocab-list [role="button"], #vocab-panel .vocab-list li')].slice(0, 3).map((b) => ({ t: b.innerText.slice(0, 60), dir: getComputedStyle(b).direction, r: window.__e2e.rect(b) })));
  log('vocab rows', JSON.stringify(vrows));
  if (vrows[0]) {
    await page.click(vrows[0].r.x, vrows[0].r.y);
    await page.settled({ atLeast: 600 });
    await shot(page, 'p07-vocab-word');
    // Swipe on the word page to the next word
    const pg = await page.evaluate(() => { const p = window.__e2e.popup() ?? document.querySelector('#vocab-panel'); return { r: window.__e2e.rect(p), word: (window.__e2e.popup()?.querySelector('.vt-word-word, .hl-popup-word')?.textContent) ?? null }; });
    log('vocab word page', JSON.stringify(pg));
    const navs = await page.evaluate(() => [...document.querySelectorAll('[aria-label="Next word"], [aria-label="Previous word"]')].filter(window.__e2e.visible).map((b) => ({ l: b.getAttribute('aria-label'), x: window.__e2e.rect(b).x, icon: b.querySelector('svg use')?.getAttribute('href') ?? b.querySelector('svg')?.getAttribute('class') })));
    log('vocab word page arrows', JSON.stringify(navs));
    await page.key('Escape');
    await page.settled({ atLeast: 400 });
  }
  await page.clickButton('Close vocabulary');
  await page.waitFor(() => !document.querySelector('#vocab-panel.open'), { message: 'Vocabulary closed' });
  await page.settled({ atLeast: 400 });

  // Practice
  await page.openPlace('Practice');
  await page.settled({ atLeast: 800 });
  await shot(page, 'p08-practice');
  log('practice text', JSON.stringify(await page.evaluate(() => document.querySelector('.practice-content')?.innerText.slice(0, 300))));
  const start = await page.evaluate(() => { const b = [...document.querySelectorAll('.practice-content button')].find((x) => /Start|Begin|Practise/.test(x.textContent)); return b ? window.__e2e.rect(b) : null; });
  if (start) { await page.click(start.x, start.y); await page.settled({ atLeast: 800 }); await shot(page, 'p09-practice-card'); }
  log('practice sentences', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('.practice-sentence, .practice-word')].map((p) => ({ t: p.textContent.slice(0, 80), dir: getComputedStyle(p).direction, align: getComputedStyle(p).textAlign })))));
  await page.escapeOut();
  await page.settled({ atLeast: 400 });

  // Sort
  await page.openPlace('Sort words');
  await page.settled({ atLeast: 800 });
  await shot(page, 'p10-sort');
  log('sort text', JSON.stringify(await page.evaluate(() => document.querySelector('.sort-column, .sort')?.innerText.slice(0, 300))));
  await page.clickButton('In the next pages', { partial: true }).catch((e) => log('sort: no next pages', e.message));
  const sortBtn = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /^Sort \d+ words?/.test(x.textContent.trim())); return b ? window.__e2e.rect(b) : null; });
  if (sortBtn) {
    await page.click(sortBtn.x, sortBtn.y);
    await page.waitFor(() => document.querySelector('.sort-card:not(.under) .sort-word'), { message: 'card' }).catch(() => {});
    await page.settled({ atLeast: 500 });
    await shot(page, 'p11-sort-card');
    const sortInfo = await page.evaluate(() => {
      const c = document.querySelector('.sort-card:not(.under)');
      return { text: c?.innerText.slice(0, 200), hints: [...document.querySelectorAll('.sort-column button, .sort button')].filter(window.__e2e.visible).map((b) => `${b.getAttribute('aria-label') ?? b.textContent.trim()}@${Math.round(window.__e2e.rect(b).x)}`) };
    });
    log('sort card', JSON.stringify(sortInfo));
    const card = await page.evaluate(() => window.__e2e.rect(document.querySelector('.sort-card:not(.under)')));
    const word = await page.evaluate(() => document.querySelector('.sort-card:not(.under) .sort-word').textContent);
    await fingerDrag(page, { x: card.x - 60, y: card.y }, 200, 0);
    await page.settled({ atLeast: 500 });
    log('sort swipe right on', word, '->', await page.evaluate(() => document.querySelector('.sort-undo')?.title ?? null));
    await shot(page, 'p12-sort-after');
  }
  await page.escapeOut();
  await page.settled({ atLeast: 400 });

  // Settings, swipe between tabs
  await openSettingsAt(page, 'reading');
  await page.settled({ atLeast: 400 });
  await shot(page, 'p13-settings');
  const sp = await page.evaluate(() => window.__e2e.rect(document.querySelector('.book-page')));
  await fingerDrag(page, { x: sp.x + 100, y: sp.y }, -200, 0);
  await page.settled({ atLeast: 500 });
  log('settings after swipe left', await page.evaluate(() => document.querySelector('.book-page')?.dataset.page));
  await page.escapeOut();

  // Chapter end: scroll to the end of the chapter
  await page.evaluate(() => { const s = window.__e2e.scroller(); s.scrollTop = s.scrollHeight; });
  await page.settled({ atLeast: 800 });
  await shot(page, 'p14-chapter-end');
  log('chapter end', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('.chapter-end, .hl-chapter-end, [class*="chapter-end"]')].map((e) => ({ c: e.className, dir: getComputedStyle(e).direction, t: e.innerText?.slice(0, 160) })))));
  log('errors', JSON.stringify(page.errors));
}
