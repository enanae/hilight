/**
 * Option A of the native-feel proposal (src/styles/native-touch.css), checked on every surface a reader reaches on a
 * phone: each control has a press look of its own and no grey flash, holding a control cannot select its label, and
 * every box that scrolls keeps its own bounce.
 */
import assert from 'node:assert/strict';
import { closeSettings, openSettingsAt, turnSettingsTo } from './lib/settings.mjs';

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
        for (const part of partsOf(rule.selectorText)) if (part.includes(':active')) pressRules.push(part.replaceAll(':active', '').trim());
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
    await page.evaluate(() => new Promise((r) => setTimeout(r, 400)));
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
  for (const at of ['study', 'fix', 'data']) {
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
