/**
 * The reading place is never lost (six-week plan, step C2): in the full-size book, deep in a chapter, each event that
 * can move the page is done, and the first word the reader saw must stay where it was, within a quarter of a line. On a phone, a
 * tablet and a laptop. Run as a probe it prints a table of how far each event moved the place (PLACE_REPORT=1).
 */
import assert from 'node:assert/strict';
import { openFullReader, settle } from './lib/full-reader.mjs';

export const knownDefects = {};

/** Eighteen events, two of them reloads of the full-size book. */
export const timeouts = { phoneKeepsThePlaceThroughEveryEvent: 240_000, tabletKeepsThePlaceThroughEveryEvent: 240_000, laptopKeepsThePlaceThroughEveryEvent: 240_000 };

const SIZES = {
  phone: { width: 375, height: 812, mobile: true },
  tablet: { width: 820, height: 1180, mobile: true },
  laptop: { width: 1440, height: 900, mobile: false },
};

/** The first word at least half on screen: its index among the section's words, its text and its distance from the top, in lines. */
const firstWord = (page) =>
  page.evaluate(() => {
    const words = window.__e2e.words();
    const box = window.__e2e.scroller().getBoundingClientRect();
    const word = words.find((s) => {
      const r = s.getBoundingClientRect();
      return r.height > 0 && r.top + r.height / 2 > box.top && r.top < box.bottom;
    });
    const line = parseFloat(getComputedStyle(word).lineHeight) || word.getBoundingClientRect().height;
    return { index: words.indexOf(word), text: word.textContent, lines: (word.getBoundingClientRect().top - box.top) / line, section: window.__e2e.root()?.querySelector('[id]')?.id ?? null };
  });

/** Where the word at `index` is now, in lines from the top of the page; null when it is no longer in the book shown. */
const linesOf = (page, index, text) =>
  page.evaluate(
    (i, t) => {
      const word = window.__e2e.words()[i];
      if (!word || word.textContent !== t) return null;
      const box = window.__e2e.scroller().getBoundingClientRect();
      const line = parseFloat(getComputedStyle(word).lineHeight) || word.getBoundingClientRect().height;
      return (word.getBoundingClientRect().top - box.top) / line;
    },
    index,
    text,
  );

const metrics = (page, { width, height, mobile }) => page.session.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile });

async function openAndClose(page, name, selector) {
  await page.openPlace(name);
  await page.waitFor((s) => document.querySelector(s), { message: `${name} open`, timeout: 15_000 }, selector);
  await settle(page, 500);
  await page.key('Escape');
  await page.waitFor((s) => !document.querySelector(s), { message: `${name} closed`, timeout: 5000 }, selector).catch(() => page.key('Escape'));
  await settle(page, 500);
}

async function inTextSheet(page, change) {
  await page.openPlace('Text');
  await page.waitFor(() => document.querySelector('#text-sheet.open'), { message: 'the Text sheet' });
  await settle(page, 300);
  await change();
  await settle(page, 600);
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('#text-sheet.open'), { message: 'the Text sheet closed' });
  await settle(page, 500);
}

const pick = (page, selector) => page.evaluate((s) => document.querySelector(s)?.click(), selector);

/** The events, each a step that should leave the place where it was. */
function events(size) {
  const turned = { ...size, width: size.height, height: size.width };
  return [
    [size.mobile ? 'turned sideways' : 'window made narrower', async (page) => {
      await metrics(page, size.mobile ? turned : { ...size, width: 900 });
      await settle(page, 1000);
    }],
    [size.mobile ? 'turned back upright' : 'window made wide again', async (page) => {
      await metrics(page, size);
      await settle(page, 1000);
    }],
    ['scrolled a little, then the app closed at once and reopened', async (page) => {
      await page.evaluate(() => window.__e2e.scroller().scrollBy(0, 37));
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r())));
      await page.reload({ timeout: 30_000 });
      await page.waitForBook({ timeout: 30_000 });
      await settle(page, 1500);
    }, 37],
    ['the app sent to the background and back', async (page) => {
      // As a phone does when another app comes up: the page is hidden, then shown again.
      const visibility = (state) =>
        page.evaluate((v) => {
          Object.defineProperty(document, 'visibilityState', { value: v, configurable: true });
          Object.defineProperty(document, 'hidden', { value: v === 'hidden', configurable: true });
          if (v === 'hidden') window.dispatchEvent(new Event('pagehide'));
          document.dispatchEvent(new Event('visibilitychange'));
          if (v === 'visible') window.dispatchEvent(new Event('pageshow'));
        }, state);
      await visibility('hidden');
      await settle(page, 300);
      await visibility('visible');
      await settle(page, 800);
    }],
    ['a word opened and the panel closed', async (page) => {
      const at = await page.evaluate(() => {
        const box = window.__e2e.scroller().getBoundingClientRect();
        const word = window.__e2e.words().find((w) => { const r = w.getBoundingClientRect(); return r.top > box.top + box.height * 0.3 && r.top < box.top + box.height * 0.45 && !w.dataset.name; });
        return window.__e2e.rect(word);
      });
      if (size.mobile) await page.longPress(at.x, at.y);
      else await page.rightClick(at.x, at.y);
      await page.waitFor(() => window.__e2e.popup(), { message: 'the word panel' });
      await settle(page, 800);
      await page.key('Escape');
      await page.waitFor(() => !window.__e2e.popup(), { message: 'the panel closed' });
      await settle(page, 800);
    }],
    ['Sort looked at', (page) => openAndClose(page, 'Sort words', '.sort-column[open], .practice-content[open]')],
    ['larger text', (page) => inTextSheet(page, () => page.clickButton('Larger text', { within: '#text-sheet' }))],
    ['smaller text', (page) => inTextSheet(page, () => page.clickButton('Smaller text', { within: '#text-sheet' }))],
    ['dark theme', (page) => inTextSheet(page, () => pick(page, '#text-sheet input[type=radio][value=dark]'))],
    ['light theme', (page) => inTextSheet(page, () => pick(page, '#text-sheet input[type=radio][value=light]'))],
    ['loose line spacing', (page) => inTextSheet(page, () => pick(page, '#text-sheet .spacing-choice input[aria-label="Loose"]'))],
    ['normal line spacing', (page) => inTextSheet(page, () => pick(page, '#text-sheet .spacing-choice input[aria-label="Normal"]'))],
    ['Contents looked at', (page) => openAndClose(page, 'Contents', '#toc-panel.open')],
    ['Vocabulary looked at', (page) => openAndClose(page, 'Vocabulary', '#vocab-panel.open')],
    ['Settings looked at', (page) => openAndClose(page, 'Settings', '.settings-book[open]')],
    ['Practice looked at', (page) => openAndClose(page, 'Practice', '.practice-content[open]')],
    ['the app reloaded (an update, or reopened weeks later)', async (page) => {
      await page.reload({ timeout: 30_000 });
      await page.waitForBook({ timeout: 30_000 });
      await settle(page, 1500);
    }],
  ];
}

async function placeHolds(ctx, sizeName) {
  const size = SIZES[sizeName];
  const page = await openFullReader(ctx, size);
  // Deep in the chapter, mid-way down a page: the place is a word, not a chapter start.
  await page.evaluate(() => {
    const s = window.__e2e.scroller();
    s.scrollTop = Math.round(0.45 * (s.scrollHeight - s.clientHeight));
  });
  await settle(page, 1000);
  const rows = [];
  for (const [what, step, expectedPx = 0] of events(size)) {
    const before = await firstWord(page);
    try {
      await step(page);
    } catch (error) {
      rows.push({ what, word: before.text, moved: `step failed: ${error.message.split('\n')[0]}` });
      await page.key('Escape').catch(() => {});
      continue;
    }
    const at = await linesOf(page, before.index, before.text);
    // A step that scrolls on purpose (by `expectedPx`) should leave the word that far up, no more, no less.
    const shift = expectedPx ? await page.evaluate((px, i) => px / (parseFloat(getComputedStyle(window.__e2e.words()[i]).lineHeight) || 30), expectedPx, before.index) : 0;
    const moved = at === null ? Infinity : at - (before.lines - shift);
    rows.push({ what, word: before.text, from: before.lines.toFixed(2), to: at?.toFixed(2), moved: Number.isFinite(moved) ? Math.round(moved * 10) / 10 : 'gone' });
  }
  if (process.env.PLACE_REPORT) console.log(`\n${sizeName}:\n${rows.map((r) => `  ${String(r.moved).padStart(6)} lines  ${r.from}->${r.to} ${r.what} ("${r.word}")`).join('\n')}`);
  const lost = rows.filter((r) => typeof r.moved !== 'number' || Math.abs(r.moved) > 0.25);
  assert.deepEqual(lost, [], `${sizeName}: every event keeps the first word within a quarter of a line of where it was`);
  await page.close();
}

export async function phoneKeepsThePlaceThroughEveryEvent(ctx) {
  await placeHolds(ctx, 'phone');
}
export async function tabletKeepsThePlaceThroughEveryEvent(ctx) {
  await placeHolds(ctx, 'tablet');
}
export async function laptopKeepsThePlaceThroughEveryEvent(ctx) {
  await placeHolds(ctx, 'laptop');
}
