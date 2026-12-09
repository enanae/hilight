/** Probe (not a test): large text (the app's largest size, OS large text, 200 % zoom on a laptop) and dark theme at night. */
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { openSettingsAt } from './lib/settings.mjs';

export const onlyWhenNamed = true;
const DIR = '/tmp/probe-shots/big';
mkdirSync(DIR, { recursive: true });
const log = (...a) => console.log('PROBE', ...a);

/** Buttons that cannot be reached: outside the window with nothing to scroll them in, or covered by another element at their centre. */
const PROBLEMS = () => {
  const out = { unreachable: [], covered: [], overlapping: [] };
  const scrollsTo = (el) => {
    for (let e = el.parentElement; e; e = e.parentElement ?? e.getRootNode().host) {
      const s = getComputedStyle(e);
      if (/(auto|scroll)/.test(s.overflowY + s.overflowX) && (e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1)) return true;
    }
    return false;
  };
  const buttons = [...document.querySelectorAll('button, a[href], input, [role="button"], [role="tab"]')].filter((b) => {
    const r = b.getBoundingClientRect();
    const s = getComputedStyle(b);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && !b.closest('[inert]') && !b.closest('.visually-hidden');
  });
  const name = (b) => (b.getAttribute('aria-label') ?? b.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 30);
  for (const b of buttons) {
    const r = b.getBoundingClientRect();
    const off = r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth;
    const partly = r.right > innerWidth + 2 || r.left < -2;
    if ((off || partly) && !scrollsTo(b)) out.unreachable.push(`${name(b)} @${Math.round(r.left)},${Math.round(r.top)}`);
    if (!off) {
      const x = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2));
      const y = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2));
      const hit = document.elementFromPoint(x, y);
      if (hit && !b.contains(hit) && !hit.contains(b) && hit.tagName !== 'HTML' && !hit.closest('.epub-scroller')) {
        // covered by another control or panel
        const cover = hit.closest('button, a, [role="button"], .frame, .hl-popup, dialog, #footline');
        if (cover && !cover.contains(b)) out.covered.push(`${name(b)} under ${cover.tagName.toLowerCase()}.${[...cover.classList].slice(0, 2).join('.')}`);
      }
    }
  }
  return out;
};

async function check(page, where) {
  const p = await page.evaluate(PROBLEMS);
  const any = p.unreachable.length + p.covered.length;
  log(`[${where}] unreachable=${p.unreachable.length} covered=${p.covered.length}`, any ? JSON.stringify({ u: p.unreachable.slice(0, 6), c: p.covered.slice(0, 6) }) : '');
  await page.screenshot(`${DIR}/${where.replace(/[^a-z0-9]+/gi, '-')}.png`);
}

async function tour(page, tag, book) {
  await page.openBook(book);
  await page.settled({ atLeast: 700 });
  await check(page, `${tag} reading`);
  const w = await page.evaluate(() => window.__e2e.words().filter((s) => window.__e2e.inView(s))[3]?.textContent);
  const r = await page.wordRect(w);
  await page.click(r.x, r.y);
  if (!(await page.waitFor(() => window.__e2e.popup(), { message: 'panel', timeout: 2000 }).catch(() => null))) {
    await page.screenshot(`${DIR}/${tag}-no-panel.png`);
    await page.startStepping();
    await page.waitFor(() => window.__e2e.popup(), { message: 'panel by Tab' });
  }
  await page.settled({ atLeast: 500 });
  await check(page, `${tag} panel`);
  await page.wholeSheet().catch(() => {});
  await check(page, `${tag} panel whole`);
  await page.clickButton('Learning', { within: '.hl-popup' }).catch(() => {});
  await page.key('Escape');
  await sleep(400);
  for (const place of ['Contents', 'Vocabulary', 'Practice', 'Sort words', 'Help']) {
    try {
      await page.openPlace(place);
      await page.settled({ atLeast: 700 });
      await check(page, `${tag} ${place}`);
      if (place === 'Practice') {
        const st = await page.evaluate(() => { const b = document.querySelector('.practice-start'); return b ? window.__e2e.rect(b) : null; });
        if (st) { await page.evaluate(() => document.querySelector('.practice-start').scrollIntoView({ block: 'center' })); const s2 = await page.evaluate(() => window.__e2e.rect(document.querySelector('.practice-start'))); await page.click(s2.x, s2.y); await page.settled({ atLeast: 700 }); await check(page, `${tag} Practice card`); }
      }
      if (place === 'Sort words') {
        await page.clickButton('In the next pages', { partial: true }).catch(() => {});
        const sb = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /^Sort \d+ words?/.test(x.textContent.trim())); if (b) b.scrollIntoView({ block: 'center' }); return b ? window.__e2e.rect(b) : null; });
        if (sb) { await page.click(sb.x, sb.y); await page.settled({ atLeast: 700 }); await check(page, `${tag} Sort card`); }
      }
    } catch (e) { log(`[${tag} ${place}] failed`, e.message.slice(0, 120)); await page.screenshot(`${DIR}/${tag}-${place}-failed.png`); }
    await page.escapeOut().catch(() => {});
    if (await page.evaluate(() => document.querySelector('#footline .footline-row')?.getAttribute('aria-label') === 'Close')) await page.clickButton('Close', { within: '#footline' }).catch(() => {});
    await sleep(300);
  }
  try {
    await openSettingsAt(page, 'reading');
    await page.settled({ atLeast: 500 });
    await check(page, `${tag} Settings`);
    await page.escapeOut();
  } catch (e) { log(`[${tag} Settings] failed`, e.message.slice(0, 120)); }
  // Chapter end
  await page.evaluate(() => { const s = window.__e2e.scroller(); s.scrollTop = s.scrollHeight; });
  await page.settled({ atLeast: 900 });
  await check(page, `${tag} chapter end`);
}

const big = (page, rootFont) => page.session.send('Page.addScriptToEvaluateOnNewDocument', {
  source: `try { localStorage.setItem('hilight-text-size', '32'); } catch {}
  ${rootFont ? `document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = 'html { font-size: ${rootFont}% !important; }'; document.head.appendChild(s); });` : ''}`,
});

export async function phoneLargestTextAndOsLargeText(ctx) {
  const page = await ctx.newPage();
  await big(page, 200);
  await page.goto(ctx.appUrl);
  await tour(page, 'phone-32px-root200', ctx.books.chapters);
}

export async function laptopZoom200(ctx) {
  // 1280 x 800 at 200 % zoom lays out as 640 x 400 CSS pixels.
  const page = await ctx.newPage({ width: 640, height: 400, mobile: false });
  await big(page, null);
  await page.goto(ctx.appUrl);
  await tour(page, 'laptop-zoom200-32px', ctx.books.chapters);
}

/** Dark theme: any bright surface on each place, and what shows in the first frames of opening it. */
export async function darkAtNight(ctx) {
  const page = await ctx.newPage();
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('hilight-theme', 'dark'); } catch {}` });
  await page.goto(ctx.appUrl);
  await page.screenshot(`${DIR}/dark-start.png`);
  const bright = (pg = page) => pg.evaluate(() => {
    const lum = (c) => { const m = c.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0, 0]; if ((m[3] ?? 1) < 0.5) return 0; const f = (x) => ((x /= 255) <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4); return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); };
    const out = [];
    const all = [...document.querySelectorAll('body *'), ...(window.__e2e.root()?.querySelectorAll('*') ?? [])];
    for (const el of all) {
      const r = el.getBoundingClientRect();
      if (r.width * r.height < 400 || r.bottom < 0 || r.top > innerHeight) continue;
      const s = getComputedStyle(el);
      if (s.visibility === 'hidden' || s.display === 'none' || parseFloat(s.opacity) < 0.3) continue;
      if (lum(s.backgroundColor) > 0.45) out.push(`${el.tagName.toLowerCase()}.${[...el.classList].slice(0, 2).join('.')} bg=${s.backgroundColor} ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    return [...new Set(out)].slice(0, 8);
  });
  log('[dark start] bright', JSON.stringify(await bright()));
  const page2 = await ctx.newPage();
  await page2.session.send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('hilight-theme', 'dark'); } catch {}` });
  await page2.goto(ctx.appUrl);
  await page2.openBook(ctx.books.messy);
  await page2.settled({ atLeast: 700 });
  await page2.screenshot(`${DIR}/dark-messy.png`);
  const p2bright = await page2.evaluate(() => {
    const out = [];
    for (const el of window.__e2e.root()?.querySelectorAll('*') ?? []) {
      const s = getComputedStyle(el);
      const m = s.backgroundColor.match(/[\d.]+/g)?.map(Number);
      const c = s.color.match(/[\d.]+/g)?.map(Number);
      if (m && (m[3] ?? 1) > 0.5 && m[0] + m[1] + m[2] > 600) out.push(`bg ${el.tagName} ${s.backgroundColor}`);
      if (c && c[0] + c[1] + c[2] < 120 && el.textContent.trim() && !el.children.length) out.push(`dark text ${el.tagName} ${s.color} "${el.textContent.trim().slice(0, 20)}"`);
    }
    return [...new Set(out)].slice(0, 10);
  });
  log('[dark messy book] bright bg / dark text in the book', JSON.stringify(p2bright));
  // Places in dark: sample the first frames after opening each.
  const p = page2;
  for (const place of ['Vocabulary', 'Practice', 'Sort words', 'Contents', 'Help', 'Settings']) {
    await p.openDesk();
    await p.evaluate((n) => window.__e2e.button(n, '#desk')?.scrollIntoView({ block: 'nearest' }), place);
    const rect = await p.buttonCenter(place, { within: '#desk' });
    await p.click(rect.x, rect.y);
    for (const ms of [20, 80, 200]) {
      await sleep(ms === 20 ? 20 : ms - 20);
      const b = await bright(p).catch(() => []);
      if (b.length) log(`[dark ${place} +${ms}ms] bright`, JSON.stringify(b));
    }
    await sleep(400);
    await p.screenshot(`${DIR}/dark-${place}.png`);
    log(`[dark ${place} settled] bright`, JSON.stringify(await p.evaluate(() => {
      const out = [];
      for (const el of document.querySelectorAll('body *')) {
        const r = el.getBoundingClientRect();
        if (r.width * r.height < 400 || r.bottom < 0 || r.top > innerHeight) continue;
        const s = getComputedStyle(el);
        const m = s.backgroundColor.match(/[\d.]+/g)?.map(Number);
        if (m && (m[3] ?? 1) > 0.5 && m[0] + m[1] + m[2] > 560) out.push(`${el.tagName.toLowerCase()}.${[...el.classList].slice(0, 2).join('.')} ${s.backgroundColor}`);
      }
      return [...new Set(out)].slice(0, 6);
    })));
    await p.escapeOut().catch(() => {});
    if (await p.evaluate(() => document.querySelector('#footline .footline-row')?.getAttribute('aria-label') === 'Close')) await p.clickButton('Close', { within: '#footline' }).catch(() => {});
    await sleep(300);
  }
}
