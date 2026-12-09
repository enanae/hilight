/**
 * Probe (situation 3): the network lost during a lookup, offline after one online visit, and back online.
 * Prints PROBE lines; asserts nothing.
 */
export const onlyWhenNamed = true;

import { setTimeout as sleep } from 'node:timers/promises';

/** Wiktionary requests: 'normal' (canned answers), 'hang' (never answered until failed), 'fail' (fail at once). */
function controlWiktionary(page) {
  const state = { mode: 'normal', hung: [], seen: [] };
  page.answerOutside(async (req) => (req.url.includes('wiktionary') && state.mode !== 'normal' ? new Promise(() => {}) : null));
  page.session.on('Fetch.requestPaused', (event) => {
    if (!event.request.url.includes('wiktionary')) return;
    state.seen.push(`${state.mode} ${decodeURIComponent(event.request.url.split('/').pop()).slice(0, 40)}`);
    if (state.mode === 'fail') page.session.send('Fetch.failRequest', { requestId: event.requestId, errorReason: 'InternetDisconnected' }).catch(() => {});
    else if (state.mode === 'hang') state.hung.push(event.requestId);
  });
  state.dropHung = async () => {
    for (const id of state.hung.splice(0)) await page.session.send('Fetch.failRequest', { requestId: id, errorReason: 'InternetDisconnected' }).catch(() => {});
  };
  return state;
}

const panelText = (page) => page.evaluate(() => window.__e2e.popup()?.innerText.replace(/\s+/g, ' ').trim().slice(0, 220) ?? '(no panel)');
const loading = (page) => page.evaluate(() => !!window.__e2e.popup()?.querySelector('.hl-popup-loading, [aria-busy="true"], .loading, .spinner'));

async function tapWord(page, word) {
  if (await page.evaluate(() => window.__e2e.popup() !== null)) {
    await page.key('Escape');
    await sleep(300);
  }
  const r = await page.wordRect(word, 0, { scroll: true });
  await page.click(r.x, r.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { timeout: 5000 });
}

async function openDefine(page) {
  // The panel's Define tab, where the dictionary's answer shows.
  const tab = await page.evaluate(() => {
    const t = [...(window.__e2e.popup()?.querySelectorAll('[role="tab"]') ?? [])].find((x) => /Define/.test(x.textContent));
    return t ? window.__e2e.rect(t) : null;
  });
  if (tab) {
    await page.click(tab.x, tab.y);
    await sleep(300);
  }
}

export async function lookupWhenTheNetworkGoes(ctx) {
  const page = await ctx.newPage();
  const wk = controlWiktionary(page);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => navigator.serviceWorker?.controller != null, { timeout: 15_000, message: 'worker' });
  await sleep(800);
  const out = {};

  // 1. A lookup whose answer never comes, then the network drops.
  wk.mode = 'hang';
  await tapWord(page, 'casa');
  await page.wholeSheet().catch(() => {});
  await openDefine(page);
  await sleep(1500);
  out.hanging1500ms = { text: await panelText(page), loading: await loading(page) };
  await sleep(10_000);
  out.hanging11s = { text: await panelText(page), loading: await loading(page) };
  await page.setOffline(true);
  await wk.dropHung();
  await sleep(1500);
  out.afterDrop = { text: await panelText(page), loading: await loading(page) };
  await page.screenshot('/tmp/probe-shots/offline-after-drop.png');

  // 2. Another word while offline.
  wk.mode = 'fail';
  await tapWord(page, 'hablaba');
  await openDefine(page);
  await sleep(1500);
  out.offlineOther = { text: await panelText(page), loading: await loading(page) };

  // 3. Online again: the panel left open, then the same word tapped again.
  wk.mode = 'normal';
  await page.setOffline(false);
  await sleep(2500);
  out.backOnlineSamePanel = { text: await panelText(page), loading: await loading(page) };
  await tapWord(page, 'casa');
  await openDefine(page);
  await sleep(1500);
  out.backOnlineCasaAgain = { text: await panelText(page), loading: await loading(page) };
  await tapWord(page, 'hablaba');
  await openDefine(page);
  await sleep(1500);
  out.backOnlineHablabaAgain = { text: await panelText(page), loading: await loading(page) };
  out.requests = wk.seen;
  out.errors = page.errors.filter((e) => !/404|Failed to load resource/.test(e)).slice(0, 5);
  console.log('PROBE', JSON.stringify(out, null, 1));
}

/** Offline from the start (after one online visit with the book): every place opens, Help and the start page included. */
export async function offlineEveryPlace(ctx) {
  const page = await ctx.newPage();
  const wk = controlWiktionary(page);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => navigator.serviceWorker?.controller != null, { timeout: 15_000, message: 'worker' });
  await sleep(1500);
  wk.mode = 'fail';
  await page.setOffline(true);
  await ctx.server.stop();
  const failed = [];
  page.session.on('Network.loadingFailed', (e) => failed.push(e.errorText));
  page.session.on('Network.requestWillBeSent', (e) => failed.push('req ' + e.request.url.replace(ctx.appUrl, '/')));
  await page.reload({ timeout: 30_000 });
  await page.waitForBook({ timeout: 30_000 });
  await sleep(1000);
  const out = {};
  for (const name of ['Vocabulary', 'Practice', 'Contents', 'Settings', 'Help', 'History', 'Sort words']) {
    try {
      await page.openPlace(name);
      await sleep(1500);
      out[name] = await page.evaluate(() => {
        const open = [...document.querySelectorAll('.modal, #vocab-panel.open, #toc-panel.open, .sort-column[open], .practice-content[open]')].at(-1);
        return open ? open.innerText.replace(/\s+/g, ' ').slice(0, 160) : '(nothing open)';
      });
      if (name === 'Help') await page.screenshot('/tmp/probe-shots/offline-help.png');
    } catch (e) {
      out[name] = 'FAILED ' + e.message.slice(0, 80);
    }
    for (let i = 0; i < 3; i++) await page.key('Escape');
    if (await page.evaluate(() => document.querySelector('#footline .footline-row')?.getAttribute('aria-label') === 'Close')) await page.clickButton('Close', { within: '#footline' }).catch(() => {});
    await sleep(400);
  }
  // A Help page link (the guide), and the start page with its starter books.
  out.requestsWhileOffline = [...new Set(failed.filter((f) => f.startsWith('req')))].slice(0, 25);
  out.errors = page.errors.slice(0, 8);
  console.log('PROBE', JSON.stringify(out, null, 1));
  await ctx.server.start();
  await page.setOffline(false);
}
