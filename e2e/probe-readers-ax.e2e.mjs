/** Probe (not a test): what a screen reader gets, place by place, from the accessibility tree (phone size). */
import { setTimeout as sleep } from 'node:timers/promises';
import { openSettingsAt } from './lib/settings.mjs';

export const onlyWhenNamed = true;
const log = (...a) => console.log('PROBE', ...a);

const INTERACTIVE = new Set(['button', 'link', 'checkbox', 'radio', 'tab', 'menuitem', 'menuitemradio', 'menuitemcheckbox', 'switch', 'textbox', 'searchbox', 'combobox', 'slider', 'option', 'spinbutton']);

async function audit(page, where) {
  await page.session.send('Accessibility.enable');
  const { nodes } = await page.session.send('Accessibility.getFullAXTree', {});
  const shown = nodes.filter((n) => !n.ignored);
  const role = (n) => n.role?.value;
  const name = (n) => (n.name?.value ?? '').trim();
  const prop = (n, p) => n.properties?.find((x) => x.name === p)?.value?.value;
  const unnamed = shown.filter((n) => INTERACTIVE.has(role(n)) && !name(n) && prop(n, 'hidden') !== true);
  const dialogs = shown.filter((n) => ['dialog', 'alertdialog'].includes(role(n))).map((n) => `${role(n)} "${name(n)}" modal=${prop(n, 'modal')}`);
  const live = shown.filter((n) => prop(n, 'live') && prop(n, 'live') !== 'off' && (role(n) === 'status' || role(n) === 'alert' || prop(n, 'atomic') !== undefined || true)).map((n) => `${role(n)} live=${prop(n, 'live')} "${name(n).slice(0, 40)}"`);
  const levelish = shown.filter((n) => /^(Unknown|Learning|Known|Ignore)/.test(name(n)) && INTERACTIVE.has(role(n))).map((n) => `${role(n)} "${name(n).slice(0, 30)}" pressed=${prop(n, 'pressed')} checked=${prop(n, 'checked')} selected=${prop(n, 'selected')}`);
  const tabs = shown.filter((n) => role(n) === 'tab').map((n) => `"${name(n)}" selected=${prop(n, 'selected')}`);
  log(`[${where}] unnamed controls: ${unnamed.length}`, JSON.stringify(unnamed.slice(0, 8).map((n) => `${role(n)} backend=${n.backendDOMNodeId}`)));
  if (unnamed.length) {
    const html = [];
    for (const n of unnamed.slice(0, 6)) {
      try {
        const { object } = await page.session.send('DOM.resolveNode', { backendNodeId: n.backendDOMNodeId });
        const { result } = await page.session.send('Runtime.callFunctionOn', { objectId: object.objectId, functionDeclaration: 'function(){return this.outerHTML.slice(0,160)}', returnByValue: true });
        html.push(result.value);
      } catch (e) { html.push(String(e.message)); }
    }
    log(`[${where}] unnamed html`, JSON.stringify(html, null, 1));
  }
  log(`[${where}] dialogs`, JSON.stringify(dialogs));
  log(`[${where}] live regions`, JSON.stringify([...new Set(live)].slice(0, 10)));
  log(`[${where}] level controls`, JSON.stringify(levelish.slice(0, 10)));
  if (tabs.length) log(`[${where}] tabs`, JSON.stringify(tabs));
  return { nodes: shown, role, name, prop };
}

export async function screenReaderPlaces(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await audit(page, 'start screen');
  await page.openBook(ctx.books.spanish);
  await page.settled({ atLeast: 600 });
  const t = await audit(page, 'reading');
  // Is the book text reachable? It sits in a shadow root.
  const texts = t.nodes.filter((n) => t.role(n) === 'StaticText' && /Marta|casa/.test(t.name(n)));
  log('[reading] book text nodes found', texts.length, JSON.stringify(texts.slice(0, 2).map((n) => t.name(n).slice(0, 40))));
  const words = t.nodes.filter((n) => /Marta/.test(t.name(n))).map((n) => `${t.role(n)} "${t.name(n).slice(0, 30)}"`);
  log('[reading] roles holding "Marta"', JSON.stringify(words.slice(0, 5)));
  // Open a word
  const r = await page.wordRect('casa');
  await page.click(r.x, r.y);
  await page.waitFor(() => window.__e2e.popup(), { message: 'panel' });
  await sleep(500);
  await audit(page, 'word panel (low)');
  await page.clickButton('Learning', { within: '.hl-popup' }).catch(async () => {
    const names = await page.evaluate(() => [...window.__e2e.popup().querySelectorAll('button')].map((b) => b.getAttribute('aria-label') ?? b.textContent.trim()));
    log('panel button names', JSON.stringify(names));
  });
  await sleep(400);
  const after = await audit(page, 'word panel after Learning');
  // The live region text after marking
  log('[after mark] live text', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('[aria-live], [role="status"], [role="alert"]')].map((e) => `${e.getAttribute('aria-live') ?? e.getAttribute('role')}: ${e.textContent.trim().slice(0, 60)}`).filter((s) => !/: $/.test(s)))));
  await page.wholeSheet();
  await audit(page, 'word panel whole');
  await page.key('Escape');
  await sleep(300);
  for (const place of ['Vocabulary', 'Practice', 'Sort words', 'Contents', 'Help']) {
    await page.openPlace(place).catch((e) => log(place, 'did not open', e.message));
    await sleep(800);
    await audit(page, place);
    await page.escapeOut().catch(() => {});
    if (place === 'Contents' || place === 'Vocabulary') await page.clickButton('Close', { within: '#footline' }).catch(() => {});
    await sleep(400);
  }
  await openSettingsAt(page, 'reading');
  await sleep(500);
  await audit(page, 'Settings reading');
  await openSettingsAt(page, 'levels').catch(() => {});
  await sleep(500);
  await audit(page, 'Settings levels');
  await page.escapeOut().catch(() => {});
  // Sort card
  await page.openPlace('Sort words');
  await sleep(500);
  await page.clickButton('In the next pages', { partial: true }).catch(() => {});
  const sb = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /^Sort \d+ words?/.test(x.textContent.trim())); return b ? window.__e2e.rect(b) : null; });
  if (sb) { await page.click(sb.x, sb.y); await sleep(800); await audit(page, 'Sort card'); }
  await page.key('ArrowRight');
  await sleep(500);
  log('[sort] after a key, live text', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('[aria-live], [role="status"], [role="alert"]')].map((e) => `${e.getAttribute('aria-live') ?? e.getAttribute('role')}: ${e.textContent.trim().slice(0, 60)}`).filter((s) => !/: $/.test(s)))));
  await page.escapeOut().catch(() => {});
  // Practice card
  await page.openPlace('Practice');
  await sleep(600);
  const st = await page.evaluate(() => { const b = document.querySelector('.practice-start'); return b ? window.__e2e.rect(b) : null; });
  if (st) { await page.click(st.x, st.y); await sleep(800); await audit(page, 'Practice card'); }
}
