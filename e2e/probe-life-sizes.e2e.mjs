/**
 * Probe (situation 1): sizes rarely tested. The well-used reader at a phone on its side, tablets and a 320 px phone,
 * every place opened: what is off screen, whether the page itself scrolls under a place (two scrollbars), whether a
 * place can be closed, and (with safe-area insets emulated) what lies under the notch or the home bar.
 * Prints PROBE lines; asserts nothing. PROBE_SHOTS=1 writes /tmp/probe-shots/<size>-<place>.png.
 */
export const onlyWhenNamed = true;

import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { openFullReader, openPlace, closeAll, settle, PLACES } from './lib/full-reader.mjs';

const SHOTS = '/tmp/probe-shots';
mkdirSync(SHOTS, { recursive: true });

/** What is wrong on screen now: controls past the window's edges, the document scrolling, insets overlapped. */
const look = (page, insets) =>
  page.evaluate((ins) => {
    const out = {};
    const se = document.scrollingElement;
    out.docScrolls = se.scrollHeight > innerHeight + 2 || se.scrollWidth > innerWidth + 2 ? `${se.scrollWidth}x${se.scrollHeight} in ${innerWidth}x${innerHeight}` : null;
    const off = [];
    const underInset = [];
    for (const el of document.querySelectorAll('button, a[href], input, select, [role="tab"], [role="button"]')) {
      if (el.closest('[hidden], [inert]') || el.getClientRects().length === 0) continue;
      const st = getComputedStyle(el);
      if (st.visibility === 'hidden' || st.opacity === '0') continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      // Inside a scroller that can bring it into view: fine.
      let p = el.parentElement;
      let scrolls = false;
      while (p && p !== document.body) {
        const s = getComputedStyle(p);
        if ((/(auto|scroll)/.test(s.overflowY) && p.scrollHeight > p.clientHeight + 2) || (/(auto|scroll)/.test(s.overflowX) && p.scrollWidth > p.clientWidth + 2)) {
          scrolls = true;
          break;
        }
        p = p.parentElement;
      }
      const name = (el.getAttribute('aria-label') || el.textContent || el.className || '').toString().trim().replace(/\s+/g, ' ').slice(0, 30);
      if (!scrolls && (r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.left < -1 || r.top < -1)) off.push(`${name} @${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}`);
      if (ins && (r.left < ins.left - 1 || r.right > innerWidth - ins.right + 1 || r.bottom > innerHeight - ins.bottom + 1) && r.top < innerHeight && r.bottom > 0 && r.right > 0 && r.left < innerWidth) {
        // Only what is actually seen at that point (not covered).
        const x = Math.min(Math.max(r.left + r.width / 2, 0), innerWidth - 1);
        const y = Math.min(Math.max(r.top + r.height / 2, 0), innerHeight - 1);
        const hit = document.elementFromPoint(x, y);
        if (hit && (el.contains(hit) || hit.contains(el))) underInset.push(`${name} @${Math.round(r.left)}-${Math.round(r.right)},${Math.round(r.top)}-${Math.round(r.bottom)}`);
      }
    }
    out.offScreen = off.slice(0, 8);
    out.underInset = underInset.slice(0, 10);
    // Nested scrollers that both scroll and are both visible (two scrollbars side by side or one in another).
    const scrollers = [...document.querySelectorAll('body *')].filter((el) => {
      const s = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return /(auto|scroll)/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 4 && r.height > 60 && r.width > 60 && r.bottom > 0 && r.top < innerHeight && !el.closest('[hidden], [inert]') && s.visibility !== 'hidden';
    });
    out.nested = scrollers.filter((a) => scrollers.some((b) => b !== a && b.contains(a))).map((el) => `${el.id || el.className.toString().split(' ')[0]} in ${scrollers.find((b) => b !== el && b.contains(el)).className.toString().split(' ')[0]}`).slice(0, 4);
    out.scrollers = scrollers.map((el) => el.id || el.className.toString().split(' ')[0]).slice(0, 6);
    const close = [...document.querySelectorAll('button')].find((b) => /^Close$|^Done$/.test((b.getAttribute('aria-label') || b.textContent || '').trim()) && b.getClientRects().length && !b.closest('[hidden],[inert]'));
    out.close = close ? (() => { const r = close.getBoundingClientRect(); return `${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}`; })() : 'none';
    return out;
  }, insets);

async function walk(ctx, label, size, insets) {
  const page = await openFullReader(ctx, size);
  if (insets) {
    try {
      await page.session.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: insets.top, left: insets.left, right: insets.right, bottom: insets.bottom } });
      await sleep(300);
    } catch (e) {
      console.log('PROBE no safe-area override', e.message);
      insets = null;
    }
  }
  const result = { label, size: `${size.width}x${size.height}`, mobile: size.mobile ?? size.width < 600 };
  result.layout = await page.evaluate(() => ({
    footline: !!document.querySelector('#footline'),
    coarse: matchMedia('(pointer: coarse)').matches,
    hover: matchMedia('(hover: hover)').matches,
  }));
  result.reading = await look(page, insets);
  if (process.env.PROBE_SHOTS) await page.screenshot(`${SHOTS}/${label}-reading.png`);
  for (const [name, sel] of PLACES) {
    try {
      await openPlace(page, name, sel);
      const box = await page.evaluate((s) => {
        const r = document.querySelector(s).getBoundingClientRect();
        return `${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}`;
      }, sel);
      result[name] = { box, ...(await look(page, insets)) };
      if (process.env.PROBE_SHOTS) await page.screenshot(`${SHOTS}/${label}-${name}.png`);
    } catch (e) {
      result[name] = `FAILED to open: ${e.message.slice(0, 100)}`;
      if (process.env.PROBE_SHOTS) await page.screenshot(`${SHOTS}/${label}-${name}-failed.png`);
    }
    await closeAll(page);
    const stillOpen = await page.evaluate((s) => !!document.querySelector(s), sel);
    if (stillOpen) result[`${name}-stuck`] = 'still open after Escape x3 and Close';
  }
  // A word's panel.
  const word = await page.evaluate(() => {
    const s = window.__e2e.words().find((w) => window.__e2e.inView(w) && w.dataset.word && w.getBoundingClientRect().top > innerHeight * 0.55);
    return s ? window.__e2e.rect(s) : null;
  });
  if (word) {
    await page.click(word.x, word.y);
    await page.waitFor(() => window.__e2e.popup() !== null, { timeout: 5000 }).catch(() => {});
    await settle(page, 500);
    result.wordPanel = await page.evaluate(() => {
      const p = window.__e2e.popup();
      if (!p) return 'no panel';
      const r = p.getBoundingClientRect();
      const levels = [...p.querySelectorAll('.level-band button')].map((b) => {
        const q = b.getBoundingClientRect();
        return q.bottom <= innerHeight && q.top >= 0 && q.right <= innerWidth ? 1 : 0;
      });
      return `${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}; level buttons on screen ${levels.reduce((a, b) => a + b, 0)}/${levels.length}`;
    });
    result.wordPanelLook = await look(page, insets);
    if (process.env.PROBE_SHOTS) await page.screenshot(`${SHOTS}/${label}-word.png`);
    await page.key('Escape');
  }
  console.log('PROBE', JSON.stringify(result));
}

const NOTCH_SIDE = { top: 0, left: 47, right: 47, bottom: 21 };
const HOME_BAR = { top: 0, left: 0, right: 0, bottom: 20 };

export async function sidewaysPhone812(ctx) { await walk(ctx, 'side812', { width: 812, height: 375, mobile: true }, NOTCH_SIDE); }
export async function sidewaysPhone667(ctx) { await walk(ctx, 'side667', { width: 667, height: 375, mobile: true }, null); }
export async function iPadUpright(ctx) { await walk(ctx, 'ipad768', { width: 768, height: 1024, mobile: true }, HOME_BAR); }
export async function iPadSideways(ctx) { await walk(ctx, 'ipad1024', { width: 1024, height: 768, mobile: true }, HOME_BAR); }
export async function iPadAir1180(ctx) { await walk(ctx, 'ipad1180', { width: 1180, height: 820, mobile: true }, HOME_BAR); }
export async function phone320(ctx) { await walk(ctx, 'phone320', { width: 320, height: 568, mobile: true }, null); }
