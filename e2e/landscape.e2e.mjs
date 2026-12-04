/**
 * Story M3: a phone held sideways (852 × 393, an iPhone 15 on its side) can use every screen: the word panel shows
 * its level buttons and Close, every control of Settings › Try on › Page can be reached, and practice's answers are
 * on screen without scrolling.
 *
 * E2E_SHOTS=<dir> also writes screenshots of each screen there.
 */
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { openSettingsAt } from './lib/settings.mjs';

export const knownDefects = {};

const SIDEWAYS = { width: 814, height: 380 };
/** The sizes held sideways: a Pro Max as a tester had it, and an iPhone 15 in Safari, whose bars take some of the height. */
const SIDEWAYS_SIZES = [SIDEWAYS, { width: 852, height: 330 }];
const shotsDir = process.env.E2E_SHOTS ?? null;
const shot = (page, name) => (shotsDir ? page.screenshot(join(shotsDir, `${name}.png`)) : Promise.resolve());
/** E2E_THEME=light|sepia|dark: the colour scheme stored before the book opens, for screenshots in each theme. */
const theme = process.env.E2E_THEME ?? null;

/** A page held sideways at `size`, in E2E_THEME when given, with the Spanish book open. */
async function sidewaysBook(ctx, size) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  if (theme) {
    await page.evaluate((t) => localStorage.setItem('hilight-theme', t), theme);
    await page.reload();
  }
  await page.openBook(ctx.books.spanish);
  return page;
}

/** The names of the elements matching `selector` inside `within` whose middle is covered by something else, or off screen. */
function covered(page, within, selector) {
  return page.evaluate(
    (w, s) => {
      const scope = typeof w === 'string' ? document.querySelector(w) : w;
      return [...scope.querySelectorAll(s)]
        .filter((el) => el.getClientRects().length > 0)
        .filter((el) => {
          const r = el.getBoundingClientRect();
          const x = r.left + r.width / 2;
          const y = r.top + r.height / 2;
          if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return true;
          const hit = document.elementFromPoint(x, y);
          return !el.contains(hit);
        })
        .map((el) => el.getAttribute('aria-label') ?? el.textContent.trim());
    },
    within,
    selector,
  );
}

async function tapToLearning(page, words) {
  for (const word of words) {
    const rect = await page.wordRect(word, 0, { scroll: true });
    await page.click(rect.x, rect.y);
    await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', { message: `"${word}" set to learning` }, word);
  }
}

export async function wordPanelShowsItsLevelsAndCloseSideways(ctx) {
  for (const size of SIDEWAYS_SIZES) {
    const where = `${size.width}×${size.height}`;
    const page = await sidewaysBook(ctx, size);
    // Words high and low on the screen: the panel has least room beside one near an edge.
    for (const at of [0.25, 0.5, 0.75]) {
      const rect = await page.evaluate((f) => {
        const y = innerHeight * f;
        const word = window.__e2e.words().find((w) => {
          const r = w.getBoundingClientRect();
          return r.top < y && r.bottom > y && r.left > innerWidth * 0.2;
        });
        return word ? window.__e2e.rect(word) : null;
      }, at);
      if (!rect) continue;
      await page.longPress(rect.x, rect.y);
      await page.waitFor(() => window.__e2e.popup(), { message: `${where}: the word panel` });
      await new Promise((resolve) => setTimeout(resolve, 400));
      await shot(page, `sideways-01-word-panel-${size.height}-${Math.round(at * 100)}`);
      const hidden = await covered(page, '.hl-popup[role="dialog"]', '.hl-popup-controls button, .panel-nav-close');
      assert.deepEqual(hidden, [], `${where}, word at ${at * 100}% down: every level button and Close is on screen`);
      await page.clickButton('Close');
      await page.waitFor(() => !window.__e2e.popup(), { message: 'panel closed' });
    }
  }
}

export async function tryOnPageControlsCanBeReachedSideways(ctx) {
  const page = await sidewaysBook(ctx, SIDEWAYS);
  await openSettingsAt(page, 'try', 'page');
  await shot(page, 'sideways-02-try-on-page');
  const controls = await page.evaluate(() => document.querySelectorAll('#try-panel button, #try-panel input').length);
  assert.ok(controls > 0, `the Page tab has controls (${controls})`);
  const unreachable = await page.evaluate(() => {
    const panel = document.querySelector("#try-panel");
    const out = [];
    for (const el of panel.querySelectorAll('button, input')) {
      if (el.getClientRects().length === 0 || el.type === 'hidden') continue;
      el.scrollIntoView({ block: 'center' });
      const r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (!el.contains(hit) && !(el.labels?.[0]?.contains(hit))) out.push(el.getAttribute('aria-label') ?? el.textContent.trim() ?? el.value);
    }
    return out;
  });
  await shot(page, 'sideways-03-try-on-page-scrolled');
  assert.deepEqual(unreachable, [], 'every control of the Page tab can be scrolled to and pressed');
}

export async function practiceAnswersAreOnScreenSideways(ctx) {
  const page = await sidewaysBook(ctx, SIDEWAYS);
  await tapToLearning(page, ['casa', 'hablaba', 'río']);
  await page.tapOutsidePopup().catch(() => {});
  await page.openDesk();
  await page.waitFor(() => document.querySelector('#desk'), { message: 'the desk open' });
  await page.clickButton('Practice', { within: '#desk', partial: true });
  await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column) .practice-sources'), { message: 'practice' });
  await shot(page, 'sideways-04-practice-start');
  assert.deepEqual(await covered(page, '.practice-content', '.practice-start'), [], 'Start is on screen');
  await page.clickButton('Any of my Spanish words', { within: '.practice', partial: true });
  await page.clickButton('Start with 3 words', { within: '.practice' });
  await page.waitFor(() => document.querySelector('.practice-dots'), { message: 'a card' });
  await new Promise((resolve) => setTimeout(resolve, 400));
  await shot(page, 'sideways-05-practice-card');
  assert.deepEqual(await covered(page, '.practice-content', '.practice-actions button, .practice-choice'), [], 'every answer is on screen');
}
