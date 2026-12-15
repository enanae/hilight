/** Probe (not a test): a keyboard-only reader on a laptop. Logs focus after each step and whether it shows. */
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

export const onlyWhenNamed = true;

const DIR = '/tmp/probe-shots/keys';
mkdirSync(DIR, { recursive: true });
const log = (...a) => console.log('PROBE', ...a);
const LAPTOP = { width: 1280, height: 800, mobile: false };

/** What has focus: a short description, whether it is inside an open dialog, and whether a ring shows. */
const focus = (page) =>
  page.evaluate(() => {
    let el = document.activeElement;
    while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
    if (!el || el === document.body) return { what: 'BODY' };
    const s = getComputedStyle(el);
    const ring = (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || (s.boxShadow && s.boxShadow !== 'none');
    const modal = document.querySelector('.modal, dialog[open]');
    return {
      what: `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}.${[...el.classList].slice(0, 2).join('.')} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 30)}"`,
      ring,
      visible: window.__e2e.visible(el),
      inModal: modal ? modal.contains(el) : null,
    };
  });

async function tabs(page, n, shift = false) {
  const seen = [];
  for (let i = 0; i < n; i++) {
    await page.key('Tab', { shift });
    await sleep(60);
    seen.push(await focus(page));
  }
  return seen;
}

const brief = (list) => list.map((f) => `${f.what}${f.ring === false ? ' [NO RING]' : ''}${f.inModal === false ? ' [OUTSIDE DIALOG]' : ''}${f.visible === false ? ' [HIDDEN]' : ''}`);

export async function keyboardLaptopTour(ctx) {
  const page = await ctx.newPage(LAPTOP);
  await page.goto(ctx.appUrl);
  // The start screen: what Tab reaches.
  await page.settled({ atLeast: 500 });
  log('start screen tabs', JSON.stringify(brief(await tabs(page, 8)), null, 1));
  await page.openBook(ctx.books.spanish);
  await page.settled({ atLeast: 600 });
  log('after open, focus', JSON.stringify(await focus(page)));

  // Word mode from the page, mark with 2, step, Escape.
  await page.startStepping();
  await page.waitFor(() => window.__e2e.popup(), { message: 'panel' });
  await sleep(300);
  log('word mode focus', JSON.stringify(await focus(page)));
  await page.key('2');
  await sleep(300);
  await page.key('n');
  await sleep(300);
  await page.key('3');
  await sleep(300);
  // Tab inside the open panel: does Tab go into the panel's buttons?
  log('tab in panel', JSON.stringify(brief(await tabs(page, 6)), null, 1));
  await page.key('Escape');
  await sleep(300);
  log('after Escape from panel, focus', JSON.stringify(await focus(page)), 'popup', await page.evaluate(() => !!window.__e2e.popup()));
  await page.key('Escape');
  await sleep(300);

  // V opens Vocabulary
  await page.evaluate(() => window.__e2e.scroller().focus());
  await page.key('v');
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'vocabulary' });
  await sleep(500);
  log('V: focus', JSON.stringify(await focus(page)));
  const vt = await tabs(page, 14);
  log('vocab tabs', JSON.stringify(brief(vt), null, 1));
  // Find a word row and press Enter
  log('vocab rows in DOM', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('#vocab-panel .vb-row-btn')].map((b) => `${b.textContent.trim().slice(0, 20)} tabindex=${b.getAttribute('tabindex')} vis=${window.__e2e.visible(b)}`))));
  await page.evaluate(() => document.querySelector('#vocab-panel .vocab-search')?.focus());
  await page.key('ArrowDown');
  await sleep(200);
  log('on row?', JSON.stringify(await focus(page)));
  await page.key('Enter');
  await sleep(600);
  await page.screenshot(`${DIR}/vocab-word.png`);
  log('after Enter on row, focus', JSON.stringify(await focus(page)));
  log('word page tabs', JSON.stringify(brief(await tabs(page, 10)), null, 1));
  await page.key('Escape');
  await sleep(400);
  log('Escape from word page: focus', JSON.stringify(await focus(page)), 'vocab open', await page.evaluate(() => !!document.querySelector('#vocab-panel.open')));
  await page.key('Escape');
  await sleep(400);
  log('Escape again: focus', JSON.stringify(await focus(page)), 'vocab open', await page.evaluate(() => !!document.querySelector('#vocab-panel.open')));

  // L opens Practice
  await page.key('l');
  await sleep(800);
  log('L: practice open', await page.evaluate(() => !!document.querySelector('.practice-content[open]')), 'focus', JSON.stringify(await focus(page)));
  const pt = await tabs(page, 12);
  log('practice tabs', JSON.stringify(brief(pt), null, 1));
  // Start practice: find a start button by text and focus by Tab
  for (let i = 0; i < 25; i++) {
    const f = await focus(page);
    if (/Warm up|Practise \d|Start/.test(f.what)) break;
    await page.key('Tab');
    await sleep(40);
  }
  log('practice start focus', JSON.stringify(await focus(page)));
  await page.key('Enter');
  await sleep(800);
  await page.screenshot(`${DIR}/practice-card.png`);
  log('practice card focus', JSON.stringify(await focus(page)), 'text', JSON.stringify(await page.evaluate(() => document.querySelector('.practice-content')?.innerText.slice(0, 200))));
  // Try Space and Enter and digits to answer
  await page.key('Space');
  await sleep(500);
  log('after Space', JSON.stringify(await focus(page)), JSON.stringify(await page.evaluate(() => document.querySelector('.practice-content')?.innerText.slice(0, 200))));
  log('practice card tabs', JSON.stringify(brief(await tabs(page, 8)), null, 1));
  await page.key('Escape');
  await sleep(500);
  log('Escape from practice: open', await page.evaluate(() => !!document.querySelector('.practice-content[open]')), 'focus', JSON.stringify(await focus(page)));
  await page.escapeOut().catch(() => {});
  await sleep(300);
  log('after escapes: focus', JSON.stringify(await focus(page)));

  // ? opens Help
  await page.evaluate(() => window.__e2e.scroller().focus());
  await page.key('?');
  await sleep(600);
  log('? help open', await page.evaluate(() => !!document.querySelector('.help-content[open], .modal')), 'focus', JSON.stringify(await focus(page)));
  // Trap: 60 tabs never leave the dialog
  const ht = await tabs(page, 60);
  const outside = ht.filter((f) => f.inModal === false || f.what === 'BODY');
  log('help: tabs leaving the dialog', outside.length, JSON.stringify(brief(outside.slice(0, 4))));
  const noRing = ht.filter((f) => f.ring === false);
  log('help: focus without ring', noRing.length, JSON.stringify([...new Set(brief(noRing))].slice(0, 6)));
  await page.key('Escape');
  await sleep(400);
  log('Escape from help: focus', JSON.stringify(await focus(page)), 'modal', await page.evaluate(() => !!document.querySelector('.modal')));

  // Shift+Tab from the page to the footline, Enter desk, to Settings
  await page.evaluate(() => window.__e2e.scroller().focus());
  let found = false;
  for (let i = 0; i < 25 && !found; i++) {
    await page.key('Tab', { shift: true });
    found = (await page.evaluate(() => document.activeElement?.id)) === 'btn-desk';
  }
  await page.key('Enter');
  await sleep(400);
  for (let i = 0; i < 12; i++) {
    if ((await page.evaluate(() => document.activeElement?.textContent?.trim())) === 'Settings') break;
    await page.key('Tab');
    await sleep(40);
  }
  log('desk on', JSON.stringify(await focus(page)));
  await page.key('Enter');
  await sleep(700);
  log('settings open', await page.evaluate(() => !!document.querySelector('.modal .book-tabs')), 'focus', JSON.stringify(await focus(page)));
  const st = await tabs(page, 80);
  const sOut = st.filter((f) => f.inModal === false || f.what === 'BODY');
  log('settings: tabs leaving the dialog', sOut.length, JSON.stringify(brief(sOut.slice(0, 4))));
  const sNo = st.filter((f) => f.ring === false);
  log('settings: focus without ring', sNo.length, JSON.stringify([...new Set(brief(sNo))].slice(0, 8)));
  const sHidden = st.filter((f) => f.visible === false);
  log('settings: focus on hidden', sHidden.length, JSON.stringify([...new Set(brief(sHidden))].slice(0, 8)));
  // Arrow keys between Settings tabs
  await page.evaluate(() => document.querySelector('.book-tabs button, .book-tabs [role="tab"]')?.focus());
  const t0 = await page.evaluate(() => document.querySelector('.book-page')?.dataset.page);
  await page.key('ArrowRight');
  await sleep(400);
  log('settings tabs: ArrowRight', t0, '->', await page.evaluate(() => document.querySelector('.book-page')?.dataset.page), JSON.stringify(await focus(page)));
  await page.escapeOut().catch(() => {});
  await sleep(300);
  log('after Settings closed: focus', JSON.stringify(await focus(page)));

  // Contents by T, Tab to second chapter, Enter
  await page.evaluate(() => window.__e2e.scroller().focus());
  await page.key('t');
  await sleep(500);
  log('T contents focus', JSON.stringify(await focus(page)));
  const ct = await tabs(page, 8);
  log('contents tabs', JSON.stringify(brief(ct), null, 1));
  // Arrow keys in contents
  await page.key('ArrowDown');
  await sleep(200);
  log('contents ArrowDown focus', JSON.stringify(await focus(page)));
  for (let i = 0; i < 12; i++) {
    const t = await page.evaluate(() => document.activeElement?.textContent ?? '');
    if (/puente/.test(t)) break;
    await page.key('Tab');
    await sleep(40);
  }
  log('contents on', JSON.stringify(await focus(page)));
  await page.key('Enter');
  await sleep(800);
  log('after Enter on chapter: focus', JSON.stringify(await focus(page)), 'footline', await page.evaluate(() => document.querySelector('#footline')?.innerText.slice(0, 80)));
  await page.key('Escape');
  await sleep(300);
  log('after Escape: focus', JSON.stringify(await focus(page)));

  // Space to the chapter end, then Tab to its buttons
  await page.evaluate(() => window.__e2e.scroller().focus());
  for (let i = 0; i < 25; i++) {
    await page.key('Space');
    await sleep(120);
  }
  await page.settled({ atLeast: 400 });
  await page.screenshot(`${DIR}/chapter-end.png`);
  log('chapter end tabs (from page)', JSON.stringify(brief(await tabs(page, 6)), null, 1));
  log('chapter end shift-tabs', JSON.stringify(brief(await tabs(page, 8, true)), null, 1));
  log('errors', JSON.stringify(page.errors.filter((e) => !/404/.test(e))));
}
