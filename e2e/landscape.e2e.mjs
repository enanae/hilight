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
import { openFullReader, openPlace, scrollBy, settle } from './lib/full-reader.mjs';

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
      await page.settled();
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
  const controls = await page.evaluate(() => document.querySelectorAll('.try-panel button, .try-panel input').length);
  assert.ok(controls > 0, `the Page tab has controls (${controls})`);
  const unreachable = await page.evaluate(() => {
    const panel = document.querySelector(".try-panel");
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
  // The choices below the first are under the bar with Start: a finger scrolls them clear. Then the first is tapped.
  const body = await page.evaluate(() => window.__e2e.rect(document.querySelector('.practice-content .modal-body')));
  // Far enough to bring the last choice above the bar, not a fixed 400 px: since PR 516 the size row and Practice
  // settings follow the choices, and 400 px took the choices off the top of the page.
  const dy = await page.evaluate(() => {
    const last = [...document.querySelectorAll('.practice-sources .practice-source')].at(-1).getBoundingClientRect();
    const bar = document.querySelector('.practice-content .practice-actions').getBoundingClientRect();
    // Since 17 Dec the bar stands beside the choices on a wide enough screen (practice-band.css): nothing to scroll clear of.
    if (bar.left >= last.right || bar.right <= last.left) return 0;
    return Math.max(0, Math.ceil(last.bottom - bar.top + 16));
  });
  await scrollBy(page, { x: body.x, y: body.y }, dy);
  assert.deepEqual(await covered(page, '.practice-content', '.practice-sources .practice-source:not(:first-child)'), [], 'scrolled down, the other choices are clear of the bar');
  // Since PR 516, with a book open the warm-up is chosen first: its button starts the session ("Warm up with 3 words").
  await page.clickButton('with 3 words', { within: '.practice', partial: true });
  await page.waitFor(() => document.querySelector('.practice-dots'), { message: 'a card' });
  await page.settled();
  await shot(page, 'sideways-05-practice-card');
  assert.deepEqual(await covered(page, '.practice-content', '.practice-actions button, .practice-choice'), [], 'every answer is on screen');
}

/** Brought into view as the keyboard's focus does, from the top of the list, a choice under the bar with Start comes clear of it. */
export async function aChoiceScrolledIntoViewIsClearOfTheStartBar(ctx) {
  const page = await sidewaysBook(ctx, SIDEWAYS);
  await tapToLearning(page, ['casa', 'hablaba', 'río']);
  await page.tapOutsidePopup().catch(() => {});
  await page.openPlace('Practice');
  await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column) .practice-sources'), { message: 'practice' });
  await page.evaluate(() => {
    document.querySelector('.practice-content .modal-body').scrollTop = 0;
    const last = [...document.querySelectorAll('.practice-source')].at(-1);
    last.dataset.e2eLast = '';
    last.scrollIntoView({ block: 'nearest' });
  });
  await settle(page, 200);
  assert.deepEqual(await covered(page, '.practice-content', '[data-e2e-last]'), [], 'the last choice is clear of the bar');
}

/**
 * Bug check (8 Dec): a reader with many words opened Vocabulary on a phone held sideways. The left column (title,
 * search, the share of the book marked Known, order, the level row and Close) was taller than the screen and did not
 * scroll: the title was cut at the top, and the level row and Close were off the bottom, so the panel could not be
 * closed by touch. Close and the level row are now on screen, the title too, and the middle of the column scrolls.
 */
export async function vocabularySidewaysWithManyWordsCanBeClosed(ctx) {
  for (const size of [{ width: 812, height: 375 }, { width: 667, height: 375 }]) {
    const page = await openFullReader(ctx, size);
    await openPlace(page, 'Vocabulary', '#vocab-panel.open');
    const at = `${size.width} × ${size.height}`;
    assert.deepEqual(await covered(page, '#vocab-panel', '.vt-kind .place-tab, .vt-bottom button, .frame-last button'), [], `${at}: the tabs, the level row and Close are on screen and uncovered`);
    const title = await page.evaluate(() => document.querySelector('#vocab-panel-title').getBoundingClientRect().top);
    assert.ok(title >= 0, `${at}: the title starts on screen (${title})`);
    // The middle of the left column scrolls under a finger, down to the order buttons.
    const middle = await page.evaluate(() => {
      const top = document.querySelector('#vocab-panel > .vt-top:not([hidden])');
      return { ...window.__e2e.rect(top), scrolls: top.scrollHeight > top.clientHeight + 1 };
    });
    if (middle.scrolls) {
      await scrollBy(page, { x: middle.x, y: middle.y }, 300);
      assert.deepEqual(await covered(page, '#vocab-panel', '.vt-orders button'), [], `${at}: scrolled, the order buttons are on screen`);
    }
    await page.clickButton('Close vocabulary', { within: '#vocab-panel' });
    await page.waitFor(() => !document.querySelector('#vocab-panel.open'), { message: `${at}: Vocabulary closed by touch` });
    await page.close?.();
  }
}

/**
 * iPhone simulator, 26 Dec 2026: a word's page in Vocabulary stopped above a Close row that belonged to the list under
 * it, narrower than the page, so that the line between the columns broke and a blank box stood in the corner. The page
 * now takes the whole height, and Close ends the column with the word's other controls.
 */
export async function aWordsPageSidewaysHasTwoWholeColumns(ctx) {
  for (const size of [{ width: 750, height: 338, mobile: true }, { width: 667, height: 375, mobile: true }]) {
    const page = await sidewaysBook(ctx, size);
    const word = await page.evaluate(() => window.__e2e.rect(window.__e2e.words('casa').find(window.__e2e.inView)));
    await page.click(word.x, word.y);
    await page.waitFor(() => window.__e2e.popup() !== null, { message: "the word's card" });
    await page.clickButton('Open in Vocabulary', { within: '.hl-popup' });
    await page.waitFor(() => document.querySelector('#vocab-panel .vt-word-last'), { message: "the word's page" });
    await settle(page, 400);
    const { left, controls, close } = await page.evaluate(() => {
      const box = (selector) => document.querySelector(`#vocab-panel ${selector}`).getBoundingClientRect().toJSON();
      return { left: box('.vt-word-page'), controls: box('.vt-word-last'), close: box('> .frame-last') };
    });
    const at = `${size.width} × ${size.height}`;
    assert.equal(Math.round(left.bottom), size.height, `${at}: the page runs to the foot of the screen`);
    assert.deepEqual([close.left, close.right, close.bottom].map(Math.round), [controls.left, controls.right, controls.bottom].map(Math.round), `${at}: Close ends the column of controls`);
    await page.evaluate(() => document.querySelector('#vocab-panel .vt-word-last').scrollTo({ top: 1e6 }));
    assert.deepEqual(await covered(page, '#vocab-panel', '.vt-word-levels button, .vt-word-back, .frame-last button'), [], `${at}: the levels, the way back and Close can be pressed`);
    await page.close();
  }
}

/** The notch's side of an iPhone held sideways, and the home bar's strip, as Safari reports them. */
const NOTCH_SIDES = { top: 0, left: 47, right: 47, bottom: 21 };

/** The controls in `within` that reach into the screen's side insets, where a notch or a rounded corner hides them. */
const underTheSides = (page, within, insets) =>
  page.evaluate(
    (w, ins) =>
      [...document.querySelectorAll(`${w} :is(button, a[href], input, select, [role="tab"])`)]
        .filter((el) => !el.closest('[hidden], [inert]') && el.getClientRects().length > 0)
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 1 && (r.left < ins.left - 1 || r.right > innerWidth - ins.right + 1);
        })
        .map((el) => (el.getAttribute('aria-label') || el.textContent).trim().replace(/\s+/g, ' ').slice(0, 30)),
    within,
    insets,
  );

/**
 * Bug check (8 Dec): on a phone held sideways, the word's card and the places that cover the whole screen reached
 * the window's edges, so their tabs, Fix, Ignore, Next word, Start and Close sat partly under the notch. They now keep
 * clear of the side insets, as the book's column does.
 */
export async function placesAndTheWordsCardKeepClearOfTheNotch(ctx) {
  const page = await sidewaysBook(ctx, { width: 812, height: 375 });
  await page.session.send('Emulation.setSafeAreaInsetsOverride', { insets: NOTCH_SIDES });
  await settle(page, 300);
  const word = await page.evaluate(() => {
    const span = window.__e2e.words().find((w) => window.__e2e.inView(w) && w.dataset.word && w.getBoundingClientRect().top > innerHeight * 0.5);
    return window.__e2e.rect(span);
  });
  await page.longPress(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: "the word's card" });
  await settle(page, 400);
  assert.deepEqual(await underTheSides(page, '.hl-popup', NOTCH_SIDES), [], "the word's card keeps clear of the notch");
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the card closed' });
  for (const [name, selector] of [['Settings', '.settings-book[open]'], ['Help', '.help-content:not(.diary-content)[open]'], ['Practice', '.practice-content[open]']]) {
    await page.openPlace(name);
    await page.waitFor((s) => document.querySelector(s), { message: `${name} open` }, selector);
    await settle(page, 400);
    assert.deepEqual(await underTheSides(page, selector, NOTCH_SIDES), [], `${name} keeps clear of the notch`);
    await page.key('Escape');
    await settle(page, 300);
  }
}

/**
 * Bug check (9 Dec): what a finger can press keeps clear of the home bar's strip, as of the notch. Before,
 * with the bottom inset of an iPhone held sideways, the end of Vocabulary's word list (Show more, the last row) sat in
 * the strip, under the home bar, scrolled as far as it goes. The footline's contents keep clear too; its own box runs
 * to the screen's foot, padded by the inset. The text of each control is measured, not its padding.
 */
export async function theFootlineAndTheEndOfTheWordListKeepClearOfTheHomeBar(ctx) {
  const page = await openFullReader(ctx, { width: 812, height: 375 });
  await page.session.send('Emulation.setSafeAreaInsetsOverride', { insets: NOTCH_SIDES });
  await settle(page, 300);
  /** The controls in `within` whose contents reach into the home bar's strip, each scrolled as far down as it goes. */
  const inTheStrip = (within) =>
    page.evaluate(
      (w, bottom) => {
        const scroller = (el) => {
          for (let box = el.parentElement; box; box = box.parentElement) if (/(auto|scroll)/.test(getComputedStyle(box).overflowY) && box.scrollHeight > box.clientHeight) return box;
          return null;
        };
        const controls = [...document.querySelectorAll(`${w} :is(button, a[href], input, select, [role="tab"], li)`)].filter((el) => !el.closest('[hidden], [inert]') && el.getClientRects().length > 0);
        controls.forEach((el) => scroller(el)?.scrollTo({ top: 1e6 }));
        return controls
          .filter((el) => {
            const r = el.getBoundingClientRect();
            const style = getComputedStyle(el);
            const foot = r.bottom - parseFloat(style.paddingBottom) - parseFloat(style.borderBottomWidth);
            return r.width > 1 && r.top < innerHeight && foot > innerHeight - bottom + 1;
          })
          .map((el) => (el.getAttribute('aria-label') || el.textContent).trim().replace(/\s+/g, ' ').slice(0, 30));
      },
      within,
      NOTCH_SIDES.bottom,
    );
  assert.deepEqual(await inTheStrip('#footline'), [], "the footline's contents keep clear of the home bar");
  await openPlace(page, 'Vocabulary', '#vocab-panel.open');
  await settle(page, 300);
  assert.deepEqual(await inTheStrip('#vocab-panel'), [], 'Vocabulary, its word list scrolled to the end, keeps clear of the home bar');
  await page.close?.();
}

/**
 * Bug check (4 Dec): turning the phone sideways with a word's panel open kept the scroll in px, so the reflowed text
 * showed a later page and the panel, placed at its word, went off screen. The word stays on screen, the panel too,
 * and turning back shows the same text.
 */
export async function turningSidewaysKeepsTheWordAndItsPanel(ctx) {
  const page = await ctx.newPage({ width: 390, height: 844 });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => !window.__e2e.busy(), { message: 'the book' });
  // A word some way into the chapter, so that px and text part ways when the lines get wider.
  const word = await page.evaluate(async () => {
    const h = window.__e2e;
    const words = h.words().filter((s) => s.dataset.word && s.textContent.length > 3);
    const span = words[Math.floor(words.length * 0.6)];
    span.setAttribute('data-e2e-turn', '');
    await h.reach(span);
    span.scrollIntoView({ block: 'center' });
    return span.textContent;
  });
  // Safari has no scroll anchoring: without it the browser keeps the scroll in px as the text reflows.
  await page.evaluate(() => {
    window.__e2e.scroller().style.overflowAnchor = 'none';
    for (const el of window.__e2e.root().querySelectorAll('*')) el.style.overflowAnchor = 'none';
  });
  await page.settled();
  const at = await page.evaluate(() => window.__e2e.rect(window.__e2e.root().querySelector('[data-e2e-turn]')));
  await page.longPress(at.x, at.y);
  await page.waitFor(() => window.__e2e.popupLabel()?.startsWith('Definition of'), { message: `the panel for ${word}` });
  await page.settled();
  const onScreen = () =>
    page.evaluate(() => {
      const w = window.__e2e.root().querySelector('[data-e2e-turn]').getBoundingClientRect();
      const p = window.__e2e.popup()?.getBoundingClientRect();
      return { word: w.top >= 0 && w.bottom <= innerHeight, panel: !!p && p.top >= 0 && p.bottom <= innerHeight + 1 && p.height > 40, open: window.__e2e.popup() !== null, wordTop: Math.round(w.top), panelTop: p && Math.round(p.top) };
    });
  await page.session.send('Emulation.setDeviceMetricsOverride', { width: 814, height: 380, deviceScaleFactor: 2, mobile: true });
  await page.waitFor(() => innerWidth === 814, { message: 'the phone on its side' });
  await page.settled({ quietMs: 300 });
  const sideways = await onScreen();
  assert.ok(sideways.open && sideways.word && sideways.panel, `sideways: the word and its panel on screen (${JSON.stringify(sideways)})`);
  await page.session.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await page.waitFor(() => innerWidth === 390, { message: 'the phone upright' });
  await page.settled({ quietMs: 300 });
  const back = await onScreen();
  assert.ok(back.open && back.word && back.panel, `upright again: the word and its panel on screen (${JSON.stringify(back)})`);
  await page.close();
}

/**
 * Sideways, the word card is pinned to the reading hand's side and the text makes room for it (R18, product owner's
 * pick): stepping through 20 words with Next never moves the card's side, width and foot, or Next, and no word is under
 * the card. A long definition takes a line of its own under the word, as on the phone's sheet, and grows the card
 * upwards only (Ane, 14 Dec: on the card beside the text a long definition had been cut to one line). Closing
 * gives the text its room back. A left-handed reader gets the card on the left.
 */
export async function sidewaysCardStaysPutFromWordToWord(ctx) {
  for (const hand of ['right', 'left']) {
    const page = await ctx.newPage({ ...SIDEWAYS, mobile: true });
    await page.goto(ctx.appUrl);
    await page.evaluate((h) => localStorage.setItem('hilight-reading-hand', h), hand);
    await page.reload();
    await page.openBook(ctx.books.spanish);
    const rect = await page.wordRect('casa', 0, { scroll: true });
    await page.longPress(rect.x, rect.y);
    await page.waitFor(() => window.__e2e.popup(), { message: 'the card' });
    await page.settled();
    const look = () =>
      page.evaluate(() => {
        const card = window.__e2e.popup().getBoundingClientRect();
        const next = [...window.__e2e.popup().querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === 'Next word').getBoundingClientRect();
        const word = window.__e2e.words().find((s) => s.classList.contains('hl-pressed'))?.getBoundingClientRect();
        return { card: [Math.round(card.left), Math.round(card.bottom), Math.round(card.width)], top: card.top, next: { x: next.x + next.width / 2, y: next.y + next.height / 2 }, under: word ? word.right > card.left && word.left < card.right : null };
      });
    const first = await look();
    assert.ok(hand === 'right' ? first.card[0] > SIDEWAYS.width / 2 : first.card[0] < SIDEWAYS.width / 2, `${hand} hand: the card on that side (${first.card})`);
    for (let i = 0; i < 20; i++) {
      await page.click(first.next.x, first.next.y);
      await page.settled();
      const now = await look();
      assert.deepEqual(now.card, first.card, `${hand} hand, step ${i + 1}: the card stays put`);
      assert.deepEqual(now.next, first.next, `${hand} hand, step ${i + 1}: Next stays under the finger`);
      assert.ok(now.top >= 0, `${hand} hand, step ${i + 1}: the card's top is on the screen (${now.top})`);
      assert.equal(now.under, false, `${hand} hand, step ${i + 1}: the word is not under the card`);
    }
    await page.key('Escape');
    await page.waitFor(() => !window.__e2e.popup() && getComputedStyle(document.querySelector('.epub-scroller')).paddingLeft === '0px' && getComputedStyle(document.querySelector('.epub-scroller')).paddingRight === '0px', { message: 'the text gets its room back' });
  }
}

/**
 * On a phone held sideways, Vocabulary and Contents cover the book, so going to a sentence or a chapter from them
 * closes them. Until 25 Dec 2026 the book went there behind a page that stayed open, as if the press had done nothing.
 */
export async function goingToAPlaceInTheBookShowsTheBookSideways(ctx) {
  const page = await openFullReader(ctx, { ...SIDEWAYS, mobile: true });
  const closed = (id) => page.waitFor((id) => !document.querySelector(id)?.classList.contains('open'), { message: `${id} closed, so that the book shows` }, id);
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open .vb-row-btn'), { timeout: 15_000, message: 'the list' });
  await page.evaluate(() => document.querySelector('#vocab-panel .vb-row-btn').click());
  await page.clickButton('Context', { within: '#vocab-panel .vt-tabs' });
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-sentence-toggle'), { timeout: 20_000, message: 'a sentence' });
  await settle(page, 400);
  await page.evaluate(() => {
    if (!document.querySelector('#vocab-panel .vt-read-there')) document.querySelector('#vocab-panel .vt-sentence-toggle').click();
  });
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-read-there'), { message: 'Open in book' });
  await page.evaluate(() => document.querySelector('#vocab-panel .vt-read-there').click());
  await closed('#vocab-panel');

  await page.openPlace('Contents');
  await page.waitFor(() => document.querySelector('#toc-panel.open li button, #toc-panel.open li a'), { message: 'the chapters' });
  await settle(page, 400);
  await page.evaluate(() => [...document.querySelectorAll('#toc-panel li button, #toc-panel li a')].at(-1).click());
  await closed('#toc-panel');
  await page.close();
}
