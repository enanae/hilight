/**
 * Settings, Levels and how they look, on a phone: a level's card follows the finger that drags it and settles in the
 * list when the finger lifts, wherever it lifts (Ane, 27 Dec 2026: a card stayed lifted, half over the next one). The
 * example page above the cards is drawn whole on a phone with a home indicator.
 */
import assert from 'node:assert/strict';
import { openSettingsAt } from './lib/settings.mjs';

export const knownDefects = {};

const HOME_INDICATOR = { top: 0, right: 0, bottom: 34, left: 0 };

async function openLevels(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.evaluate(() => {
    const level = (id, name, style, color) => ({ id, name, style, color });
    const levels = [level(0, 'Unknown', 'underline', 'violet'), level(1, 'Hard', 'highlight', 'red'), level(3, 'Learning', 'highlight', 'amber'), level(4, 'Almost', 'highlight', 'green'), level(2, 'Known', 'none', 'grey')];
    localStorage.setItem('hilight-levels', JSON.stringify(levels));
  });
  await page.reload();
  await page.openBook(ctx.books.spanish);
  return page;
}

const cardsOf = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('.level-card')].map((card) => ({ name: card.getAttribute('aria-label'), lifted: card.classList.contains('level-card-dragging') || card.style.transform !== '' })),
  );

const handleOf = (page, name) =>
  page.evaluate((level) => {
    const card = document.querySelector(`.level-card[aria-label="${level}"]`);
    const box = card.querySelector('.level-handle').getBoundingClientRect();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2, step: card.getBoundingClientRect().height + 8 };
  }, name);

/** Drag `name` past `places` cards (down, or up when negative), and lift the finger beside the handle, over the card's middle. */
async function dragAndLiftBeside(page, name, places) {
  const from = await handleOf(page, name);
  const to = { x: from.x + 120, y: from.y + places * from.step + 10 };
  const between = Array.from({ length: 12 }, (_, i) => ({ x: from.x + (120 * (i + 1)) / 12, y: from.y + ((to.y - from.y) * (i + 1)) / 12 }));
  await page.dragFinger([from, ...between]);
  await page.settled({ atLeast: 100 });
}

export async function phoneLevelCardSettlesWhereverTheFingerLifts(ctx) {
  const page = await openLevels(ctx);
  await openSettingsAt(page, 'try', 'marks');
  await page.evaluate(() => document.querySelector('.level-card[aria-label="Learning"]').scrollIntoView({ block: 'center' }));
  await page.settled({ atLeast: 300 });
  const settled = (names) => names.map((name) => ({ name, lifted: false }));

  await dragAndLiftBeside(page, 'Hard', 1);
  assert.deepEqual(await cardsOf(page), settled(['Unknown', 'Learning', 'Hard', 'Almost', 'Known']), 'dragged down past one card');
  // Safari on an iPhone forgets a finger whose card is moved in the document: no card may be, until the finger lifts.
  const from = await handleOf(page, 'Almost');
  await page.evaluate(() => {
    window.movedWhileHeld = 0;
    window.watching = new MutationObserver((changes) => (window.movedWhileHeld += changes.length));
    window.watching.observe(document.querySelector('.level-cards'), { childList: true });
  });
  await page.touch('touchStart', [{ x: from.x, y: from.y }]);
  await page.moveFinger([1, 2].map((places) => ({ x: from.x, y: from.y - places * from.step })));
  await page.settled({ atLeast: 60 });
  const shown = await page.evaluate(() => [...document.querySelectorAll('.level-card')].sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top).map((card) => card.getAttribute('aria-label')));
  assert.deepEqual(shown, ['Unknown', 'Almost', 'Learning', 'Hard', 'Known'], 'the cards make room under the finger');
  assert.equal(await page.evaluate(() => window.watching.takeRecords().length + window.movedWhileHeld), 0, 'no card is moved in the document while one is held');
  await page.touch('touchEnd', []);
  await page.settled({ atLeast: 100 });
  assert.deepEqual(await cardsOf(page), settled(['Unknown', 'Almost', 'Learning', 'Hard', 'Known']), 'dragged up past two cards');
  await page.close();
}

export async function phoneExamplePageIsWholeAboveAHomeIndicator(ctx) {
  const page = await openLevels(ctx);
  await page.session.send('Emulation.setSafeAreaInsetsOverride', { insets: HOME_INDICATOR });
  await openSettingsAt(page, 'try', 'marks');
  await page.settled({ atLeast: 300 });
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/levels-example-page.png`);
  const { bar, name, place, dots } = await page.evaluate(() => {
    const boxOf = (selector) => {
      const { top, bottom } = document.querySelector(`.book-card ${selector}`).getBoundingClientRect();
      return { top, bottom, middle: (top + bottom) / 2 };
    };
    return { bar: boxOf('.footline'), name: boxOf('.footline-name'), place: boxOf('.footline-under-name'), dots: boxOf('.footline-end svg') };
  });
  assert.ok(name.top >= bar.top, `the book's name starts inside the bottom bar (${name.top} from ${bar.top})`);
  assert.ok(place.bottom <= bar.bottom, `the reader's place ends inside the bottom bar (${place.bottom} to ${bar.bottom})`);
  assert.ok(Math.abs(dots.middle - bar.middle) <= 2, `⋯ stands in the middle of the bar (${dots.middle}, ${bar.middle})`);
  await page.close();
}
