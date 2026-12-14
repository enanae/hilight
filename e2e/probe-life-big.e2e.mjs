/**
 * Probe (situation 2): a reader with many words. Times the main places with the well-used reader (4,000 words) and
 * the same scaled to 20,000 words, with the processor slowed 4x and 6x. Prints PROBE lines; asserts nothing.
 */
export const onlyWhenNamed = true;

import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { makeFullProfile } from './fixtures/full-book.mjs';
import { openPlace, closeAll, settle, READER_CHAPTER } from './lib/full-reader.mjs';

const DAY = 86_400_000;

/** The well-used reader with `extra` made-up words added (Spanish-looking, none in the book), practised as the rest. */
function bigProfile(dir, extra) {
  const { backup } = makeFullProfile();
  const now = Date.now();
  const syll = ['ba', 'ce', 'di', 'fo', 'gu', 'la', 'me', 'ni', 'po', 'ra', 'su', 'te', 'vo', 'za', 'cha', 'llo', 'rre', 'ñu'];
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const seen = new Set(backup.words.map((w) => w.word));
  while (extra > 0) {
    const n = 2 + Math.floor(rnd() * 3);
    let w = '';
    for (let i = 0; i < n; i++) w += syll[Math.floor(rnd() * syll.length)];
    w += ['r', 'do', 'mente', 'ción', 's', ''][Math.floor(rnd() * 6)];
    if (seen.has(w)) continue;
    seen.add(w);
    const level = [2, 2, 2, 1, 1, 3, 4, 5][Math.floor(rnd() * 8)];
    backup.words.push({ language: 'es', word: w, level, changed: now - Math.floor(rnd() * 400 * DAY) });
    if (level !== 2 && rnd() < 0.7) backup.practice.es[w] = { box: Math.floor(rnd() * 4), due: now + Math.floor((rnd() - 0.4) * 30 * DAY) };
    extra--;
  }
  const path = join(dir, `big-${backup.words.length}.json`);
  writeFileSync(path, JSON.stringify(backup));
  return { path, count: backup.words.length };
}

async function restore(ctx, size, profile) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('.start-back .backup-open-input'), { message: 'Restore' });
  await page.setInputFiles('.start-back .backup-open-input', [profile]);
  const t0 = Date.now();
  await page.clickButton('Add from this backup', { reveal: true, timeout: 30_000 });
  await page.waitFor(() => document.querySelector('.data-row-message')?.textContent.includes('Added from the backup') || null, { timeout: 120_000, message: 'added' });
  const restoreMs = Date.now() - t0;
  await page.escapeOut();
  await page.clickButton('Continue reading', { timeout: 20_000 });
  await page.waitForBook({ timeout: 60_000 });
  await page.waitFor((t) => document.querySelector('#footline')?.textContent.includes(t), { timeout: 30_000 }, READER_CHAPTER);
  await settle(page, 800);
  return { page, restoreMs };
}

/** Longest press-to-next-frame (Event Timing) while `action` runs. */
async function pressFrame(page, action) {
  await page.evaluate(() => {
    window.__ev = [];
    window.__evo?.disconnect();
    window.__evo = new PerformanceObserver((l) => window.__ev.push(...l.getEntries().map((e) => ({ name: e.name, d: e.duration }))));
    window.__evo.observe({ type: 'event', durationThreshold: 16 });
  });
  await action();
  await sleep(500);
  const ev = (await page.evaluate(() => window.__ev)).filter((e) => ['pointerdown', 'pointerup', 'click', 'keydown', 'input', 'keyup'].includes(e.name));
  return ev.length ? Math.round(Math.max(...ev.map((e) => e.d))) : 16;
}

async function timed(fn) {
  const t = Date.now();
  await fn();
  return Date.now() - t;
}

async function measure(ctx, label, profile, rate) {
  const { page, restoreMs } = await restore(ctx, { width: 375, height: 812 }, profile);
  const out = { label, rate, restoreMs };
  await page.session.send('Emulation.setCPUThrottlingRate', { rate });
  // A cold start: reload with the book stored.
  out.reloadToBook = await timed(async () => {
    await page.reload({ timeout: 60_000 });
    await page.waitForBook({ timeout: 60_000 });
    await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().some((w) => w.dataset.level), { timeout: 60_000, message: 'marked' });
  });
  await settle(page, 1000);
  // Vocabulary: open, scroll to the end, search.
  out.vocabOpen = await timed(async () => {
    await page.openPlace('Vocabulary');
    await page.waitFor(() => document.querySelector('#vocab-panel.open') && document.querySelectorAll('#vocab-panel [data-word], #vocab-panel .vt-row, #vocab-panel li').length > 5, { timeout: 60_000, message: 'vocab rows' });
  });
  await settle(page, 800);
  out.vocabRows = await page.evaluate(() => document.querySelectorAll('#vocab-panel li').length);
  out.vocabScrollEnd = await page.evaluate(async () => {
    const all = [...document.querySelectorAll('#vocab-panel *')].filter((el) => /(auto|scroll)/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 4);
    const el = all.sort((a, b) => b.scrollHeight - a.scrollHeight)[0];
    if (!el) return 'no scroller';
    const t = performance.now();
    let frames = 0;
    let worst = 0;
    let last = t;
    for (let i = 0; i < 400 && el.scrollTop + el.clientHeight < el.scrollHeight - 2; i++) {
      el.scrollTop += el.clientHeight;
      await new Promise((r) => requestAnimationFrame(r));
      const n = performance.now();
      worst = Math.max(worst, n - last);
      last = n;
      frames++;
    }
    return { ms: Math.round(performance.now() - t), screens: frames, worstFrame: Math.round(worst), height: el.scrollHeight };
  });
  // Search: focus, type three letters one at a time.
  await page.evaluate(() => {
    const el = document.querySelector('#vocab-panel .vocab-search');
    el.scrollIntoView({ block: 'nearest' });
    el.focus();
  });
  out.searchKey = await pressFrame(page, async () => {
    for (const ch of 'cas') {
      await page.session.send('Input.insertText', { text: ch });
      await sleep(150);
    }
  });
  out.searchToResult = await timed(() => page.waitFor(() => [...document.querySelectorAll('#vocab-panel li')].length > 0, { timeout: 30_000, interval: 10 }));
  await closeAll(page);
  // Practice.
  out.practiceOpen = await timed(async () => {
    await page.openPlace('Practice');
    await page.waitFor(() => document.querySelector('.practice-content[open] .practice-sources, .practice-column .practice-sources'), { timeout: 60_000, message: 'practice' });
  });
  out.practiceText = await page.evaluate(() => document.querySelector('.practice-content')?.innerText.replace(/\s+/g, ' ').slice(0, 260));
  await closeAll(page);
  // Sort.
  out.sortOpen = await timed(async () => {
    await page.openPlace('Sort words');
    await page.waitFor(() => document.querySelector('.sort-column[open]'), { timeout: 60_000, message: 'sort' });
  }).catch((e) => `failed: ${e.message}`);
  await closeAll(page);
  // Mark a word: tap a word, then a level in its panel.
  const word = await page.evaluate(() => {
    const s = window.__e2e.words().find((w) => window.__e2e.inView(w) && w.dataset.word && w.getBoundingClientRect().top > 150 && w.getBoundingClientRect().top < 350);
    return s ? { ...window.__e2e.rect(s), word: s.dataset.word } : null;
  });
  if (word) {
    out.tapToPanel = await pressFrame(page, async () => {
      await page.click(word.x, word.y);
      await page.waitFor(() => window.__e2e.popup() !== null, { timeout: 20_000, interval: 10 });
    });
    await sleep(800);
    const level = await page.evaluate(() => {
      const b = [...document.querySelectorAll('.hl-popup .level-band button')].find((x) => x.getAttribute('aria-pressed') !== 'true');
      return b ? window.__e2e.rect(b) : null;
    });
    if (level) {
      const before = await page.evaluate((w) => window.__e2e.levelsOf(w).join(), word.word);
      let wall = 0;
      out.levelPress = await pressFrame(page, async () => {
        wall = await timed(async () => {
          await page.click(level.x, level.y);
          await page.waitFor((w, b) => window.__e2e.levelsOf(w).join() !== b, { timeout: 20_000, interval: 10 }, word.word, before);
        });
      });
      out.levelPressWall = wall;
    }
  }
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  out.heapMB = Math.round((await page.memory()).usedSize / 2 ** 20);
  console.log('PROBE', JSON.stringify(out));
  await page.close?.();
}

export async function big4000Slow4(ctx) {
  await measure(ctx, '4000', ctx.books.fullProfile, 4);
}
export async function big4000Slow6(ctx) {
  await measure(ctx, '4000', ctx.books.fullProfile, 6);
}
export async function big20000Slow4(ctx) {
  const p = bigProfile(ctx.tempDir(), 16_000);
  await measure(ctx, String(p.count), p.path, 4);
}
export async function big20000Slow6(ctx) {
  const p = bigProfile(ctx.tempDir(), 16_000);
  await measure(ctx, String(p.count), p.path, 6);
}

/** In-page: from the next pointerdown to the first frame where `cond` holds. */
async function armTap(page, cond) {
  await page.evaluate((src) => {
    const cond = new Function('return (' + src + ')()');
    window.__tap = { down: null, seen: null };
    addEventListener('pointerdown', (e) => {
      window.__tap.down = performance.now();
      const loop = () => {
        if (cond()) window.__tap.seen = performance.now();
        else requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    }, { capture: true, once: true });
  }, cond.toString());
  return async () => {
    await page.waitFor(() => window.__tap.seen !== null, { timeout: 30_000 });
    return page.evaluate(() => Math.round(window.__tap.seen - window.__tap.down));
  };
}

async function tapTimes(ctx, profile, rate, label) {
  const { page } = await restore(ctx, { width: 375, height: 812 }, profile);
  await sleep(1500);
  await page.session.send('Emulation.setCPUThrottlingRate', { rate });
  const out = { label, rate };
  for (let i = 0; i < 3; i++) {
    const word = await page.evaluate((i) => {
      const s = window.__e2e.words().filter((w) => window.__e2e.inView(w) && w.dataset.word && w.getBoundingClientRect().top > 150 && w.getBoundingClientRect().top < 350)[i * 3];
      return { ...window.__e2e.rect(s), word: s.dataset.word };
    }, i);
    let done = await armTap(page, () => window.__e2e.popup() !== null);
    await page.click(word.x, word.y);
    out[`tapToPanel${i}`] = await done();
    await sleep(800);
    const level = await page.evaluate(() => {
      const b = [...document.querySelectorAll('.hl-popup .level-band button')].find((x) => x.getAttribute('aria-pressed') !== 'true');
      window.__before = b ? null : null;
      return b ? { ...window.__e2e.rect(b), name: b.textContent.trim() } : null;
    });
    await page.evaluate((w) => (window.__w = w, window.__b = window.__e2e.levelsOf(w).join()), word.word);
    done = await armTap(page, () => window.__e2e.levelsOf(window.__w).join() !== window.__b);
    await page.click(level.x, level.y);
    out[`levelToMark${i}`] = await done();
    await sleep(800);
    await page.key('Escape');
    await sleep(600);
  }
  // Vocabulary's Show more at the list's end, and how many presses reach the end.
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { timeout: 30_000 });
  await settle(page, 800);
  out.vocabHead = await page.evaluate(() => document.querySelector('#vocab-panel')?.innerText.replace(/\s+/g, ' ').slice(0, 200));
  out.showMore = await page.evaluate(() => [...document.querySelectorAll('#vocab-panel button')].find((b) => /Show more/.test(b.textContent))?.textContent.trim() ?? null);
  await page.session.send('Emulation.setCPUThrottlingRate', { rate });
  const more = await page.evaluate(() => {
    const b = [...document.querySelectorAll('#vocab-panel button')].find((b) => /Show more/.test(b.textContent));
    if (!b) return null;
    b.scrollIntoView({ block: 'center' });
    return window.__e2e.rect(b);
  });
  if (more) {
    await sleep(500);
    const n = await page.evaluate(() => document.querySelectorAll('#vocab-panel li').length);
    const done = await armTap(page, () => document.querySelectorAll('#vocab-panel li').length > window.__n);
    await page.evaluate((n) => (window.__n = n), n);
    await page.click(more.x, more.y);
    out.showMoreMs = await done();
  }
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  console.log('PROBE', JSON.stringify(out));
}

export async function tapsEmpty1(ctx) {
  // A new reader with the full book and no words, for comparison.
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.fullBook, { timeout: 60_000 });
  await sleep(2000);
  const out = {};
  for (const rate of [1, 4]) {
    await page.session.send('Emulation.setCPUThrottlingRate', { rate });
    const word = await page.evaluate(() => {
      const s = window.__e2e.words().find((w) => window.__e2e.inView(w) && w.dataset.word && w.getBoundingClientRect().top > 150 && w.getBoundingClientRect().top < 350);
      return { ...window.__e2e.rect(s), word: s.dataset.word };
    });
    const done = await armTap(page, () => window.__e2e.popup() !== null);
    await page.click(word.x, word.y);
    out[`tapToPanel@${rate}`] = await done();
    await sleep(800);
    await page.key('Escape');
    await sleep(800);
  }
  console.log('PROBE', JSON.stringify(out));
}
export async function taps4000x1(ctx) { await tapTimes(ctx, ctx.books.fullProfile, 1, '4000'); }
export async function taps4000x4(ctx) { await tapTimes(ctx, ctx.books.fullProfile, 4, '4000'); }
export async function taps20000x4(ctx) { const p = bigProfile(ctx.tempDir(), 16_000); await tapTimes(ctx, p.path, 4, String(p.count)); }

/** Press a desk place, in-page time from the press to the place drawn; then the first tap on a word after closing it. */
async function placeTimes(ctx, profile, rate, label) {
  const { page } = await restore(ctx, { width: 375, height: 812 }, profile);
  await sleep(1500);
  const out = { label, rate };
  const places = [
    ['Vocabulary', () => document.querySelectorAll('#vocab-panel.open li').length > 5],
    ['Practice', () => !!document.querySelector('.practice-content[open] .practice-sources')],
    // Named "Sort words" since R21 C (PR 511).
    ['Sort words', () => !!document.querySelector('.sort-column[open] button')],
    ['Contents', () => !!document.querySelector('#toc-panel.open .toc-name')],
    ['Reading log', () => !!document.querySelector('.diary-content[open]') && document.querySelector('.diary-content[open]').innerText.length > 50],
  ];
  for (const [name, cond] of places) {
    await page.openDesk();
    await page.evaluate((n) => window.__e2e.button(n, '#desk')?.scrollIntoView({ block: 'nearest' }), name);
    const b = await page.buttonCenter(name, { within: '#desk' });
    await page.session.send('Emulation.setCPUThrottlingRate', { rate });
    const done = await armTap(page, cond);
    await page.click(b.x, b.y);
    out[name] = await done().catch((e) => 'never: ' + e.message.slice(0, 60));
    await sleep(1000);
    await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await closeAll(page);
    await sleep(500);
    await page.session.send('Emulation.setCPUThrottlingRate', { rate });
    const word = await page.evaluate(() => {
      const s = window.__e2e.words().find((w) => window.__e2e.inView(w) && w.dataset.word && w.getBoundingClientRect().top > 150 && w.getBoundingClientRect().top < 350);
      return s ? { ...window.__e2e.rect(s) } : null;
    });
    if (word) {
      const d2 = await armTap(page, () => window.__e2e.popup() !== null);
      await page.click(word.x, word.y);
      out[`tapAfter${name}`] = await d2().catch(() => 'never');
      await sleep(600);
      await page.key('Escape');
      await sleep(400);
    }
    await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  }
  console.log('PROBE', JSON.stringify(out));
}
export async function places4000x4(ctx) { await placeTimes(ctx, ctx.books.fullProfile, 4, '4000'); }
export async function places20000x6(ctx) { const p = bigProfile(ctx.tempDir(), 16_000); await placeTimes(ctx, p.path, 6, String(p.count)); }

export async function vocabTwiceProfile(ctx) {
  const { page } = await restore(ctx, { width: 375, height: 812 }, ctx.books.fullProfile);
  await sleep(1500);
  const out = {};
  await page.session.send('Profiler.enable');
  await page.session.send('Profiler.setSamplingInterval', { interval: 200 });
  for (let i = 0; i < 2; i++) {
    await page.openDesk();
    const b = await page.buttonCenter('Vocabulary', { within: '#desk' });
    await page.session.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    if (i === 0) await page.session.send('Profiler.start');
    const done = await armTap(page, () => document.querySelectorAll('#vocab-panel.open li').length > 5);
    await page.evaluate(() => {
      window.__early = [];
      for (const ms of [100, 300, 600]) setTimeout(() => window.__early.push([ms, !!document.querySelector('#vocab-panel.open'), document.querySelector('#desk') !== null]), ms);
    });
    await page.click(b.x, b.y);
    out[`open${i}`] = await done();
    out[`early${i}`] = await page.evaluate(() => window.__early);
    if (i === 0) {
      const { profile } = await page.session.send('Profiler.stop');
      const self = new Map();
      const byId = new Map(profile.nodes.map((n) => [n.id, n]));
      const dt = profile.timeDeltas;
      profile.samples.forEach((id, k) => {
        const n = byId.get(id);
        const key = `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber}`;
        self.set(key, (self.get(key) ?? 0) + (dt[k] ?? 0) / 1000);
      });
      out.top = [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `${Math.round(v)}ms ${k}`);
    }
    await sleep(800);
    await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await closeAll(page);
    await sleep(800);
  }
  console.log('PROBE', JSON.stringify(out, null, 1));
}
