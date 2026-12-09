/** Probe (rare paths): reloads and double taps in the middle of practice, sort and a note; two tabs at once. Prints PROBE lines. */
export const onlyWhenNamed = true;
export const startsWithOldSettings = true;
import { setTimeout as sleep } from 'node:timers/promises';
import { openFullReader, openPlace, settle } from './lib/full-reader.mjs';
import { openApp, PHONE, define } from './edge-lib.mjs';

const log = (...a) => console.log('PROBE', ...a);
const buttons = (page, within) =>
  page.evaluate((w) => [...document.querySelectorAll(`${w} button, ${w} [role="button"]`)].filter(window.__e2e.visible).map((b) => (b.getAttribute('aria-label') || b.innerText).replace(/\s+/g, ' ').trim()).filter(Boolean), within);
const text = (page, sel) => page.evaluate((s) => document.querySelector(s)?.innerText.replace(/\s+/g, ' ').slice(0, 300) ?? null, sel);
const typeText = (page, t) => page.session.send('Input.insertText', { text: t });

export async function noteTypedThenReloadAtOnce(ctx) {
  const page = await openApp(ctx, PHONE);
  for (const wait of [100, 600]) {
    const word = await page.evaluate(() => window.__e2e.words().find((s) => s.textContent.length > 4 && window.__e2e.inView(s))?.textContent);
    await define(page, word);
    await settle(page, 300);
    await page.wholeSheet();
    await page.clickButton('Note', { within: '.hl-popup' });
    const f = await page.waitFor(() => { const el = window.__e2e.popup()?.querySelector('.note-tab-field'); return el && window.__e2e.rect(el); }, { message: 'note field' });
    await page.click(f.x, f.y);
    await typeText(page, `nota ${wait}`);
    await sleep(wait);
    await page.reload();
    await page.waitForBook();
    await settle(page, 600);
    await define(page, word);
    await settle(page, 300);
    await page.wholeSheet();
    await page.clickButton('Note', { within: '.hl-popup' });
    const kept = await page.waitFor(() => window.__e2e.popup()?.querySelector('.note-tab-field')?.value ?? null, { message: 'note' }).catch(() => '(none)');
    log('note typed then reload after', wait, 'ms on', word, '-> kept:', JSON.stringify(kept));
    await page.key('Escape'); await page.key('Escape');
    await settle(page, 300);
  }
}

export async function practiceExplore(ctx) {
  const page = await openFullReader(ctx, PHONE);
  await openPlace(page, 'Practice', '.practice-content[open]');
  log('practice start', await text(page, '.practice-content[open]'));
  log('buttons', JSON.stringify(await buttons(page, '.practice-content[open]')));
  const P = '.practice-content[open]';
  const practiceKeys = () => page.evaluate(() => Object.keys(localStorage).filter((k) => /practi/i.test(k)).map((k) => k + '=' + (localStorage.getItem(k) || '').length));
  log('storage keys', JSON.stringify(await practiceKeys()));
  await page.clickButton('Warm up with 20 words', { within: P });
  await settle(page, 600);
  for (let i = 0; i < 6; i++) {
    const b = await buttons(page, P);
    log('card', i, await text(page, P), '|', JSON.stringify(b));
    const show = b.find((n) => /^Show/.test(n));
    if (show) { await page.clickButton(show, { within: P }); await settle(page, 300); }
    const b2 = await buttons(page, P);
    const knew = b2.find((n) => /Knew it|Know it/.test(n));
    if (!knew) { log('no answer button', JSON.stringify(b2)); break; }
    // A double tap on the answer.
    const c = await page.buttonCenter(/Knew it/.test(knew) ? 'Knew it' : 'Know it', { within: P, partial: true });
    await page.click(c.x, c.y);
    await page.click(c.x, c.y);
    await settle(page, 500);
  }
  log('after 6 double taps', await text(page, P), JSON.stringify(await buttons(page, P)));
  log('storage keys', JSON.stringify(await practiceKeys()));
  await page.reload();
  await page.waitForBook({ timeout: 30_000 });
  await settle(page, 800);
  log('after reload open', await page.evaluate(() => [...document.querySelectorAll('dialog[open], .modal')].map((d) => d.className).join(',')));
  await openPlace(page, 'Practice', P);
  log('practice after reload', await text(page, P));
  log('storage keys', JSON.stringify(await practiceKeys()));
}

export async function sortDoubleTapsAndReload(ctx) {
  const page = await openApp(ctx, PHONE);
  const sortText = () => text(page, '.sort');
  const current = () => page.evaluate(() => document.querySelector('.sort-card:not(.under) .sort-word')?.textContent ?? null);
  const savedCount = () => page.evaluate(() => window.__e2e.words().filter((s) => s.dataset.level !== '0').length);
  await page.openPlace('Sort words');
  await page.waitFor(() => document.querySelector('.sort')?.innerText.includes('Which words'), { message: 'sort start' });
  await page.clickButton('In the next pages', { partial: true });
  await page.clickButton('6');
  // Double tap on the start button.
  const s = await page.buttonCenter('Sort 6 words');
  await page.click(s.x, s.y); await page.click(s.x, s.y);
  await settle(page, 500);
  log('after double tap on Sort 6 words', await sortText());
  const w0 = await current();
  const k = await page.buttonCenter('Know it');
  await page.click(k.x, k.y); await page.click(k.x, k.y);
  await settle(page, 400);
  const w1 = await current();
  log('double tap Know it', w0, '->', w1, '|', await sortText());
  const u = await page.buttonCenter('Undo', { partial: true });
  await page.click(u.x, u.y); await page.click(u.x, u.y);
  await settle(page, 400);
  log('double tap Undo ->', await current(), '|', await sortText());
  await page.clickButton('Know it'); await settle(page, 200);
  await page.clickButton('Not sure'); await settle(page, 200);
  const levelsBefore = await page.evaluate(() => [...document.querySelectorAll('.sort')].map((e) => e.innerText).join('').slice(0, 200));
  log('before reload', await current(), levelsBefore);
  await page.reload();
  await page.waitForBook();
  await settle(page, 800);
  log('after reload, saved words in chapter', await savedCount());
  await page.openPlace('Sort words');
  await settle(page, 800);
  log('sort after reload', await sortText());
}

export async function twoTabsMarkWords(ctx) {
  const b = await ctx.newPage(PHONE);
  const a = await openApp(ctx, PHONE);
  await b.goto(ctx.appUrl);
  await b.waitForBook().catch(async () => log('tab B start', await text(b, 'body')));
  const pick = (p, n) => p.evaluate((i) => { const w = window.__e2e.words().filter((s) => s.dataset.level === '0' && window.__e2e.inView(s) && s.textContent.length > 3)[i]; return { ...window.__e2e.rect(w), word: w.dataset.word }; }, n);
  const wa = await pick(a, 0);
  const wb = await pick(b, 3);
  await a.click(wa.x, wa.y);
  await b.click(wb.x, wb.y);
  await settle(a, 800); await settle(b, 800);
  log('A marked', wa.word, JSON.stringify(await a.evaluate((w) => window.__e2e.levelsOf(w), wa.word)), 'B sees A word as', JSON.stringify(await b.evaluate((w) => window.__e2e.levelsOf(w), wa.word)));
  log('B marked', wb.word, JSON.stringify(await b.evaluate((w) => window.__e2e.levelsOf(w), wb.word)), 'A sees B word as', JSON.stringify(await a.evaluate((w) => window.__e2e.levelsOf(w), wb.word)));
  // A changes B's word again while it is stale there.
  const wb2 = await a.evaluate((w) => { const s = window.__e2e.words().find((x) => x.dataset.word === w); return window.__e2e.rect(s); }, wb.word);
  await a.click(wb2.x, wb2.y); await a.click(wb2.x, wb2.y);
  await settle(a, 800);
  log('A tapped B word twice ->', JSON.stringify(await a.evaluate((w) => window.__e2e.levelsOf(w), wb.word)));
  await a.reload(); await a.waitForBook(); await settle(a, 800);
  await b.reload(); await b.waitForBook(); await settle(b, 800);
  for (const [n, p] of [['A', a], ['B', b]]) log('after reload', n, wa.word, JSON.stringify(await p.evaluate((w) => window.__e2e.levelsOf(w), wa.word)), wb.word, JSON.stringify(await p.evaluate((w) => window.__e2e.levelsOf(w), wb.word)));
}

const dbWords = (p) => p.evaluate(() => new Promise((res) => {
  const r = indexedDB.open('hilight-vocab');
  r.onsuccess = () => { const db = r.result; try { const q = db.transaction('words').objectStore('words').getAll(); q.onsuccess = () => { res(q.result.map((w) => w.word + ':' + w.level)); db.close(); }; } catch (e) { res('err ' + e.message); db.close(); } };
  r.onerror = () => res('open error ' + r.error);
  r.onblocked = () => res('blocked');
}));

export async function twoTabsWhereWordsGo(ctx) {
  const b = await ctx.newPage(PHONE);
  const a = await openApp(ctx, PHONE);
  const pick = (p, n) => p.evaluate((i) => { const w = window.__e2e.words().filter((s) => s.dataset.level === '0' && window.__e2e.inView(s) && s.textContent.length > 3)[i]; return { ...window.__e2e.rect(w), word: w.dataset.word }; }, n);
  const wa = await pick(a, 0);
  await a.click(wa.x, wa.y);
  await settle(a, 1000);
  log('one tab: A marked', wa.word, JSON.stringify(await a.evaluate((w) => window.__e2e.levelsOf(w), wa.word)), 'db', JSON.stringify(await dbWords(a)));
  const kept = await a.evaluate(() => JSON.stringify({ ...localStorage }));
  await b.goto(ctx.appUrl + 'favicon-16.png');
  await b.evaluate((k) => { for (const [x, y] of Object.entries(JSON.parse(k))) localStorage.setItem(x, y); }, kept);
  await b.goto(ctx.appUrl);
  await b.waitForBook().catch(async () => log('tab B start', await text(b, 'body')));
  await settle(b, 1000);
  log('B opened: db', JSON.stringify(await dbWords(b)), 'B sees', JSON.stringify(await b.evaluate((w) => window.__e2e.levelsOf(w), wa.word)));
  const wb = await pick(b, 3);
  await b.click(wb.x, wb.y);
  await settle(b, 1000);
  log('B marked', wb.word, JSON.stringify(await b.evaluate((w) => window.__e2e.levelsOf(w), wb.word)), 'popup', await b.evaluate(() => window.__e2e.popupLabel()), 'db', JSON.stringify(await dbWords(b)));
  const wa2 = await pick(a, 5);
  await a.click(wa2.x, wa2.y);
  await settle(a, 1000);
  log('A marked another', wa2.word, JSON.stringify(await a.evaluate((w) => window.__e2e.levelsOf(w), wa2.word)), 'db', JSON.stringify(await dbWords(a)));
  log('B still sees A word', JSON.stringify(await b.evaluate((w) => window.__e2e.levelsOf(w), wa2.word)));
  // B, stale, taps A's second word: does it go from unknown (what B shows) or from what is stored?
  const r = await b.evaluate((w) => window.__e2e.rect(window.__e2e.words().find((x) => x.dataset.word === w)), wa2.word);
  await b.click(r.x, r.y);
  await settle(b, 1000);
  log('B tapped', wa2.word, JSON.stringify(await b.evaluate((w) => window.__e2e.levelsOf(w), wa2.word)), 'db', JSON.stringify(await dbWords(b)));
  await a.reload(); await a.waitForBook(); await settle(a, 800);
  log('A after reload', JSON.stringify(await a.evaluate((ws) => ws.map((w) => w + window.__e2e.levelsOf(w)), [wa.word, wb.word, wa2.word])));
  log('errors A', JSON.stringify(a.errors.filter((e) => !/wiktionary/.test(e))), 'errors B', JSON.stringify(b.errors.filter((e) => !/wiktionary/.test(e))));
  log('messages A', JSON.stringify(await a.evaluate(() => [...document.querySelectorAll('.error-toast, .toast-area *')].map((e) => e.textContent).slice(0, 5))));
}
