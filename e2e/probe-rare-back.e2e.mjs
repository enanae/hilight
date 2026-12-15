/** Probe (rare paths): the browser's Back and a turn of the phone with each place open, on the well-used reader. Prints PROBE lines. */
export const onlyWhenNamed = true;
import { setTimeout as sleep } from 'node:timers/promises';
import { openApp, PHONE } from './edge-lib.mjs';
import { PLACES, openFullReader, openPlace, settle, closeAll } from './lib/full-reader.mjs';

const log = (...a) => console.log('PROBE', ...a);

const state = (page) =>
  page.evaluate(() => ({
    url: location.href,
    hist: history.length,
    hstate: JSON.stringify(history.state),
    open: [
      ['vocab', '#vocab-panel.open'], ['practice', '.practice-content[open]'], ['history', '.diary-content[open]'], ['toc', '#toc-panel.open'],
      ['settings', '.settings-book[open]'], ['help', '.help-content:not(.diary-content)[open]'], ['sort', '.sort-column[open]'], ['text', '#text-sheet.open'],
      ['desk', '#desk'], ['modal', '.modal'], ['popup', '.hl-popup[role="dialog"]'], ['dialog', 'dialog[open]'],
    ].filter(([, s]) => document.querySelector(s)).map(([n]) => n),
    top: Math.round(window.__e2e?.scroller()?.scrollTop ?? -1),
    foot: document.querySelector('#footline')?.textContent.trim().replace(/\s+/g, ' ').slice(0, 80),
    start: !!document.querySelector('#upload-area:not(.hidden)'),
  }));

export async function backWithEachPlaceOpen(ctx) {
  const page = await openApp(ctx, PHONE);
  await settle(page, 1500);
  const base = await state(page);
  log('base', JSON.stringify(base));
  page.session.on('Page.frameNavigated', (e) => { if (!e.frame.parentId) log('  NAVIGATED to', e.frame.url); });
  for (const [name, sel] of PLACES) {
    let before;
    try {
      await openPlace(page, name, sel);
      before = await state(page);
    } catch (e) {
      log('open failed', name, e.message, JSON.stringify(await state(page).catch(() => null)));
      await page.goto(base.url); await page.waitForBook(); await settle(page, 800);
      continue;
    }
    await page.evaluate(() => history.back());
    await sleep(1200);
    const after = await page.waitFor(() => document.readyState === 'complete' && location.href, { timeout: 8000 }).then(() => state(page)).catch((e) => ({ error: e.message }));
    log('back', name, 'before', JSON.stringify(before.open), before.hstate, 'after', JSON.stringify(after));
    if (after.url !== base.url) {
      await page.goto(base.url);
      await page.waitForBook();
      await settle(page, 800);
      log('  came back at', JSON.stringify(await state(page)));
    } else {
      for (let i = 0; i < 3; i++) {
        await page.key('Escape');
        await sleep(400);
        log('  after Escape', i, JSON.stringify(await state(page).catch((e) => e.message)));
      }
    }
  }
}

export async function backMidOpeningAndTwice(ctx) {
  const page = await openFullReader(ctx, { width: 375, height: 812 });
  const base = await state(page);
  for (const [name, sel] of PLACES) {
    // Back the moment the place is pressed, before it has finished opening.
    await page.openDesk();
    await page.evaluate((n) => window.__e2e.button(n, '#desk')?.scrollIntoView({ block: 'nearest' }), name);
    const c = await page.buttonCenter(name, { within: '#desk' });
    await page.click(c.x, c.y);
    await page.evaluate(() => history.back());
    await sleep(1200);
    const after = await state(page).catch((e) => ({ error: e.message }));
    log('backMidOpen', name, JSON.stringify(after));
    if (after.url !== base.url || after.start) { log('LEFT APP mid-open', name); return; }
    await closeAll(page);
    // Back twice quickly with the place open.
    await openPlace(page, name, sel);
    await page.evaluate(() => { history.back(); setTimeout(() => history.back(), 30); });
    await sleep(1200);
    const after2 = await state(page).catch((e) => ({ error: e.message }));
    log('backTwice', name, JSON.stringify(after2));
    if (after2.url !== base.url || after2.start) { log('LEFT APP on double back', name); return; }
    await closeAll(page);
  }
}

export async function backFromAWordPageInVocabulary(ctx) {
  const page = await openFullReader(ctx, { width: 375, height: 812 });
  await openPlace(page, 'Vocabulary', '#vocab-panel.open');
  const row = await page.evaluate(() => {
    const r = document.querySelector('#vocab-panel [role="row"], #vocab-panel li button, #vocab-panel .vocab-row, #vocab-panel .vb-row');
    return r ? { ...window.__e2e.rect(r), html: r.outerHTML.slice(0, 200) } : null;
  });
  log('row', JSON.stringify(row));
  if (!row) return;
  await page.click(row.x, row.y);
  await settle(page, 800);
  log('wordpage', JSON.stringify(await state(page)), await page.evaluate(() => document.querySelector('#vocab-panel')?.textContent.slice(0, 120)));
  await page.evaluate(() => history.back());
  await settle(page, 800);
  log('after back 1', JSON.stringify(await state(page)), await page.evaluate(() => document.querySelector('#vocab-panel')?.textContent.slice(0, 120)));
  await page.evaluate(() => history.back());
  await settle(page, 800);
  log('after back 2', JSON.stringify(await state(page)));
  await page.evaluate(() => history.back());
  await settle(page, 1200);
  log('after back 3', JSON.stringify(await state(page).catch((e) => ({ error: e.message }))));
}

export async function turnThePhoneWithEachPlaceOpen(ctx) {
  const page = await openFullReader(ctx, { width: 375, height: 812 });
  const base = await state(page);
  log('base', JSON.stringify(base));
  const turn = (w, h) => page.session.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
  for (const [name, sel] of PLACES) {
    await openPlace(page, name, sel);
    await turn(812, 375);
    await settle(page, 700);
    const side = await state(page);
    await turn(375, 812);
    await settle(page, 700);
    const back = await state(page);
    log('turn', name, 'landscape', JSON.stringify(side.open), side.top, 'portrait', JSON.stringify(back.open), back.top, back.foot);
    // Then Back: does it still close the place, or leave the app?
    await page.evaluate(() => history.back());
    await settle(page, 900);
    const b = await state(page).catch((e) => ({ error: e.message }));
    log('turn+back', name, JSON.stringify(b));
    if (b.url !== base.url || b.start) { log('LEFT APP after turn', name); return; }
    await closeAll(page);
  }
  // Turn mid-opening of a place.
  await page.openDesk();
  const c = await page.buttonCenter('Vocabulary', { within: '#desk' });
  await page.click(c.x, c.y);
  await turn(812, 375);
  await sleep(100);
  await turn(375, 812);
  await settle(page, 900);
  log('turn mid-open', JSON.stringify(await state(page)));
  await closeAll(page);
  log('end', JSON.stringify(await state(page)), 'base top', base.top);
}

const HISTORY_SPY = `(() => {
  const log = (window.__hlog = []);
  for (const k of ['pushState', 'replaceState', 'go', 'back', 'forward']) {
    const orig = History.prototype[k];
    History.prototype[k] = function (...a) { log.push(k + ' ' + JSON.stringify(a.slice(0, 1)) + ' len=' + history.length + ' ' + (new Error().stack.split('\\n')[2] || '').trim().slice(0, 80)); return orig.apply(this, a); };
  }
  addEventListener('popstate', () => log.push('popstate ' + JSON.stringify(history.state)));
})();`;

export async function contentsFromTheMenuHistory(ctx) {
  const page = await ctx.newPage(PHONE);
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: HISTORY_SPY });
  page.session.on('Page.frameNavigated', (e) => { if (!e.frame.parentId) log('  NAVIGATED to', e.frame.url); });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await settle(page, 1000);
  for (const name of ['Contents', 'Settings', 'Help', 'Sort words', 'Text']) {
    await page.evaluate(() => (window.__hlog.length = 0));
    try {
      await page.openDesk();
      await page.clickButton(name, { within: '#desk' });
      await sleep(1000);
      log(name, JSON.stringify(await state(page)), JSON.stringify(await page.evaluate(() => window.__hlog)));
      await page.evaluate(() => history.back());
      await sleep(1000);
      log(name, 'after back', JSON.stringify(await state(page)), JSON.stringify(await page.evaluate(() => window.__hlog)));
    } catch (e) {
      log(name, 'FAILED', e.message);
      await sleep(1500);
      log(name, 'now', JSON.stringify(await state(page).catch((x) => x.message)));
      await page.goto(ctx.appUrl);
      await page.waitForBook();
    }
    await page.key('Escape'); await page.key('Escape');
    await settle(page, 400);
  }
}

export async function everyPlaceFromTheMenuOnTheWellUsedReader(ctx) {
  const page = await ctx.newPage(PHONE);
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: HISTORY_SPY });
  await page.close?.();
  const full = await openFullReader(ctx, PHONE);
  await full.session.send('Page.addScriptToEvaluateOnNewDocument', { source: HISTORY_SPY });
  await full.reload(); await full.waitForBook({ timeout: 30_000 }); await settle(full, 1000);
  const base = await state(full);
  for (const [name, sel] of PLACES) {
    await full.evaluate(() => (window.__hlog.length = 0));
    try {
      await openPlace(full, name, sel);
      const hs = await full.evaluate(() => JSON.stringify(history.state));
      await full.evaluate(() => history.back());
      await sleep(1200);
      const after = await state(full).catch((e) => ({ error: e.message }));
      log('wellused', name, 'state while open', hs, 'after Back:', after.url === base.url ? 'in app, open=' + JSON.stringify(after.open) + ' top ' + after.top : 'LEFT THE APP ' + (after.url ?? after.error));
      if (after.url !== base.url) { await full.goto(base.url); await full.waitForBook({ timeout: 30_000 }); await settle(full, 1000); log('  back in at top', (await state(full)).top, 'was', base.top); }
    } catch (e) {
      log('wellused', name, 'FAILED', e.message);
      await sleep(1000);
      await full.goto(base.url).catch(() => {}); await full.waitForBook({ timeout: 30_000 }).catch(() => {}); await settle(full, 1000);
    }
    await closeAll(full).catch(() => {});
  }
}
