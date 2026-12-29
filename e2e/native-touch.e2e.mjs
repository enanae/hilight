/**
 * Option A of the native-feel proposal (src/styles/native-touch.css), checked on every surface a reader reaches on a
 * phone: each control has a press look of its own and no grey flash, holding a control cannot select its label, and
 * every box that scrolls keeps its own bounce.
 */
import assert from 'node:assert/strict';
import { closeSettings, openSettingsAt, turnSettingsTo } from './lib/settings.mjs';
import { chooseDueOrNew } from './lib/practice-start.mjs';

export const knownDefects = {};

/** Runs in the page: what on the open surfaces breaks one of the three rules, named so that a failure says where. */
function touchFaults(surface) {
  /** A selector list's parts, split at the commas outside brackets (an :is() list holds commas of its own). */
  const partsOf = (list) => {
    const parts = [];
    let depth = 0;
    let start = 0;
    for (let i = 0; i < list.length; i++) {
      if (list[i] === '(') depth++;
      else if (list[i] === ')') depth--;
      else if (list[i] === ',' && depth === 0) {
        parts.push(list.slice(start, i));
        start = i + 1;
      }
    }
    return parts.concat(list.slice(start));
  };
  const pressRules = [];
  const collect = (rules) => {
    for (const rule of rules) {
      if (rule.cssRules && !rule.selectorText) collect(rule.cssRules);
      else if (rule.selectorText?.includes(':active'))
        for (const part of partsOf(rule.selectorText)) if (part.includes(':active')) pressRules.push(part.replaceAll(/:is\(:active,[^)]*\)|:active/g, '').trim());
    }
  };
  const roots = [document];
  for (const host of document.querySelectorAll('*')) if (host.shadowRoot) roots.push(host.shadowRoot);
  for (const root of roots) for (const sheet of [...(root.styleSheets ?? []), ...(root.adoptedStyleSheets ?? [])]) collect(sheet.cssRules);
  const pressed = (el) =>
    pressRules.some((sel) => {
      try {
        return el.matches(sel);
      } catch {
        return false;
      }
    });
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1 || r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) return false;
    for (let e = el; e && e instanceof Element; e = e.parentElement ?? e.getRootNode().host) {
      const s = getComputedStyle(e);
      if (s.display === 'none' || s.visibility === 'hidden' || e.hasAttribute('inert')) return false;
    }
    return !el.closest('.visually-hidden');
  };
  const name = (el) => `${el.tagName.toLowerCase()}${el.classList.length ? '.' + [...el.classList].join('.') : ''} "${(el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 30)}"`;
  const faults = [];
  for (const root of roots) {
    for (const el of root.querySelectorAll('button, a[href], summary, [role=button], [role=tab]')) {
      if (!visible(el) || el.disabled) continue;
      const s = getComputedStyle(el);
      if (!pressed(el)) faults.push(`${surface}: no press look on ${name(el)}`);
      if (s.webkitTapHighlightColor !== 'rgba(0, 0, 0, 0)') faults.push(`${surface}: the phone's grey flash on ${name(el)}`);
      if (!el.matches('a[href]') && (s.webkitUserSelect || s.userSelect) !== 'none') faults.push(`${surface}: the label of ${name(el)} can be selected`);
    }
    for (const el of root.querySelectorAll('*')) {
      const s = getComputedStyle(el);
      const scrollsY = /auto|scroll/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 1;
      const scrollsX = /auto|scroll/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 1;
      if ((scrollsY || scrollsX) && visible(el) && s.overscrollBehaviorY === 'auto' && s.overscrollBehaviorX === 'auto') faults.push(`${surface}: ${name(el)} lets a pull past its end reach the page`);
    }
  }
  return faults;
}

export async function everyControlAndScrollerAnswersAFingerAsAnApp(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the start screen' });
  const faults = [];
  const check = async (surface) => faults.push(...(await page.evaluate(touchFaults, surface)));

  await check('start screen');
  await page.openBook(ctx.books.spanish);
  await check('reading');
  await page.openDesk();
  await check('desk');
  for (const place of ['Contents', 'Vocabulary', 'Text']) {
    await page.openPlace(place);
    await page.settled();
    await check(place);
  }
  await page.clickButton('Close', { within: '#footline' });

  const word = await page.wordRect('casa');
  await page.longPress(word.x + word.width / 2, word.y + word.height / 2);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the word sheet' });
  await check('word sheet');
  await page.key('Escape');

  await openSettingsAt(page, 'contents');
  await check('Settings, contents');
  for (const at of ['practice', 'fix', 'data']) {
    await turnSettingsTo(page, at);
    await check(`Settings, ${at}`);
  }
  for (const tab of ['page', 'marks', 'taps', 'sound']) {
    await turnSettingsTo(page, 'try', tab);
    await check(`Settings, try on: ${tab}`);
  }
  await closeSettings(page);

  await page.openPlace('Help');
  await page.waitFor(() => document.querySelector('dialog[open]'), { message: 'Help open' });
  await check('Help');

  assert.deepEqual([...new Set(faults)], []);
}

/** Ane, 4 Dec: Practice's answers at the foot missed taps. Every point of the bar is a button's, and pressing there presses it. */
export async function practiceAnswersTakeAFingerAnywhereOnTheirBar(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  for (const word of ['casa', 'hablaba', 'río']) {
    await page.markWord(word);
    await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', { message: `"${word}" set to learning` }, word);
  }
  await page.openPlace('Practice');
  await page.waitFor(() => document.querySelector('.practice-content .practice-sources'), { message: 'the start screen' });
  await chooseDueOrNew(page);
  await page.clickButton('Start with 3 words', { within: '.practice' });
  // A card shows its answers once its definition is shown (GP4).
  await page.waitFor(() => document.querySelector('.practice-content .practice-show'), { message: 'a card' });
  await page.evaluate(() => document.querySelector('.practice-content .practice-show').click());
  await page.waitFor(() => document.querySelectorAll('.practice-content .practice-actions > button').length >= 2, { message: 'a card with its answers' });
  const misses = await page.evaluate(() => {
    const bar = document.querySelector('.practice-content .practice-actions');
    const r = bar.getBoundingClientRect();
    const out = [];
    for (let x = r.left + 2; x < r.right - 2; x += 4) {
      for (const y of [r.top + 2, (r.top + r.bottom) / 2, r.bottom - 2]) {
        const hit = document.elementFromPoint(x, y)?.closest('button');
        if (!hit || hit.parentElement !== bar) out.push(`${Math.round(x)},${Math.round(y)}`);
      }
    }
    // The bar's two ends, beside the first and the last button, are the dialog's margin, not a button's.
    const buttons = [...bar.children].map((b) => b.getBoundingClientRect());
    const first = Math.min(...buttons.map((b) => b.left));
    const last = Math.max(...buttons.map((b) => b.right));
    return out.filter((p) => {
      const x = Number(p.split(',')[0]);
      return x > first && x < last;
    });
  });
  assert.deepEqual(misses, [], 'no point on the bar between its first and last button falls outside a button');
}

/**
 * A press is seen at once under the finger and fades when the finger lifts (style guide 2.13; motion thread, 9 Dec).
 * Before, the cells of every joined row (Vocabulary's order and level filter, the word panel's levels) were pressed
 * in the row's own colour, so no press showed, and a secondary button's tint faded in over 0.15 s, so a quick tap
 * showed nothing. Each control is held as DevTools' "force :active" holds it, so nothing is pressed for real.
 */
export async function aPressIsSeenAtOnceAndFadesWhenTheFingerLifts(ctx) {
  const page = await ctx.newPage();
  // Fades are left out where a reader asks for reduced motion, as the tests do otherwise.
  await page.setReducedMotion(false);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.session.send('DOM.enable');
  await page.session.send('CSS.enable');
  const lookOf = (selector) =>
    page.evaluate((s) => {
      const el = document.querySelector(`[data-press-check="${s}"]`);
      const style = getComputedStyle(el);
      return [style.backgroundColor, style.backgroundImage, style.opacity].join(' | ');
    }, selector);
  const hold = async (index, held) => {
    await page.session.send('DOM.getDocument', { depth: -1, pierce: true });
    const { result } = await page.session.send('Runtime.evaluate', { expression: `document.querySelector('[data-press-check="${index}"]')` });
    const { nodeId } = await page.session.send('DOM.requestNode', { objectId: result.objectId });
    await page.session.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: held ? ['active'] : [] });
  };
  // The start of a fade is noted: on a busy machine the fade itself can be over before its look is read.
  const countFades = (index) =>
    page.evaluate((i) => {
      window.__fades = 0;
      document.querySelector(`[data-press-check="${i}"]`).addEventListener('transitionrun', () => window.__fades++);
    }, index);
  const fadesBegun = () => page.evaluate(() => window.__fades);
  const faults = [];
  const checkAll = async (surface, selector) => {
    const count = await page.evaluate((sel) => {
      document.querySelectorAll('[data-press-check]').forEach((el) => el.removeAttribute('data-press-check'));
      let n = 0;
      for (const el of document.querySelectorAll(sel)) {
        const r = el.getBoundingClientRect();
        if (r.width < 4 || r.height < 4 || r.bottom < 0 || r.top > innerHeight || el.disabled || el.matches('[aria-pressed="true"], [aria-selected="true"], .current, .active')) continue;
        const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        if (!top || !el.contains(top)) continue;
        el.setAttribute('data-press-check', String(n++));
      }
      return n;
    }, selector);
    assert.ok(count > 0, `${surface}: controls to press`);
    for (let i = 0; i < count; i++) {
      const before = await lookOf(i);
      await hold(i, true);
      const held = await lookOf(i);
      await countFades(i);
      await hold(i, false);
      const lifted = await lookOf(i);
      const name = await page.evaluate((s) => document.querySelector(`[data-press-check="${s}"]`).textContent.trim().slice(0, 24), i);
      if (held === before) faults.push(`${surface}: no press at once on "${name}"`);
      // A tint over a fill fades out (a joined cell with a divider swaps its divider back, which cannot fade).
      const fades = await page.evaluate((s) => document.querySelector(`[data-press-check="${s}"]`).matches('.btn-secondary'), i);
      if (fades && held !== before && lifted === before && (await fadesBegun()) === 0) faults.push(`${surface}: the press on "${name}" went at once instead of fading`);
      await page.settled();
    }
  };

  await page.openPlace('Vocabulary');
  await page.settled();
  await checkAll('Vocabulary', '.joined-row > button, .btn-secondary');
  await page.key('Escape');
  // The book takes no press while its card goes back up (press-guard.ts).
  await page.waitFor(() => !document.querySelector('.card-moving, .leaving'), { message: 'Vocabulary gone and the book at rest' });

  const word = await page.wordRect('casa');
  await page.longPress(word.x + word.width / 2, word.y + word.height / 2);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the word panel' });
  await checkAll('word panel', '.hl-popup .level-band-row > button');

  assert.deepEqual(faults, []);
}

/**
 * Chrome holds :active back for about 0.1 s after a finger lands, so a quick tap on Close or Next word showed nothing
 * until the finger was lifted (films of the most used actions, 25 Dec 2026). The look is there on the finger's own
 * press now, and goes when the finger scrolls instead.
 */
export async function aButtonLooksPressedAsTheFingerLands(ctx) {
  const page = await ctx.newPage({ width: 375, height: 812, mobile: true });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  // The button's look at the moment the page hears of the finger, before anything else can change it.
  await page.evaluate(() => {
    window.addEventListener('touchstart', (event) => {
      const button = event.composedPath().find((el) => el.matches?.('button'));
      window.__underFinger = button ? { name: button.textContent.trim(), look: getComputedStyle(button).backgroundImage } : null;
    });
  });
  const word = await page.wordRect('casa');
  await page.click(word.x + word.width / 2, word.y + word.height / 2);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the word panel' });
  await page.settled({ atLeast: 900 });
  for (const name of ['Next word', 'Close']) {
    const at = await page.evaluate((n) => {
      const button = window.__e2e.button(n, '.hl-popup');
      return { ...window.__e2e.rect(button), look: getComputedStyle(button).backgroundImage };
    }, name);
    await page.touch('touchStart', [{ x: at.x, y: at.y }]);
    const seen = await page.evaluate(() => window.__underFinger);
    assert.equal(seen?.name, name, `the finger is on ${name}`);
    assert.notEqual(seen.look, at.look, `${name} looks pressed as the finger lands`);
    await page.touch('touchCancel', []);
    await page.settled();
    assert.equal(await page.evaluate(() => document.querySelectorAll('.under-finger').length), 0, `${name} is let go when the press is called off`);
  }
}

/**
 * A press on the bottom bar tints a rounded face, never the square of ⋯'s button, which ends at the screen's edge
 * (Ane, 28 Dec 2026). The face of the book's name is drawn behind it.
 */
export async function theBottomBarTintsOnlyTheFaceOfThePressedButton(ctx) {
  const page = await ctx.newPage({ width: 375, height: 812, mobile: true });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.settled({ atLeast: 900 });
  const look = (selector, drawn = null) =>
    page.evaluate((found, pseudo) => {
      const { backgroundImage, backgroundColor, borderRadius } = getComputedStyle(document.querySelector(found), pseudo);
      return { tint: `${backgroundImage} ${backgroundColor}`, corners: parseFloat(borderRadius) };
    }, selector, drawn);
  const looks = async () => ({ dots: await look('#btn-desk .footline-end-icon'), dotsButton: await look('#btn-desk'), name: await look('#btn-contents', '::before') });
  const before = await looks();
  for (const [button, face, others] of [['#btn-desk', 'dots', ['dotsButton', 'name']], ['#btn-contents', 'name', ['dots', 'dotsButton']]]) {
    const at = await page.evaluate((found) => window.__e2e.rect(document.querySelector(found)), button);
    await page.touch('touchStart', [{ x: at.x, y: at.y }]);
    const pressed = await looks();
    assert.notEqual(pressed[face].tint, before[face].tint, `${button} shows the press on its face`);
    assert.ok(pressed[face].corners > 4, `the face of ${button} is rounded (${pressed[face].corners} px)`);
    for (const other of others) assert.deepEqual(pressed[other], before[other], `a press on ${button} leaves ${other} as it was`);
    await page.touch('touchCancel', []);
    await page.settled();
    assert.deepEqual(await looks(), before, `${button} looks as before once let go`);
  }
}
