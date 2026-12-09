/** Probe (not a test): Japanese vertical and Chinese readers on a phone and a laptop. */
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

export const onlyWhenNamed = true;

const DIR = '/tmp/probe-shots/cjk';
mkdirSync(DIR, { recursive: true });
const log = (...a) => console.log('PROBE', ...a);
const noAnalyser = () => localStorage.setItem('hilight-analysers', JSON.stringify({ ja: 'no', zh: 'no' }));

async function open(ctx, book, size) {
  const page = await ctx.newPage(size);
  await page.evaluate(noAnalyser).catch(() => {});
  await page.goto(ctx.appUrl);
  await page.evaluate(noAnalyser);
  await page.openBook(book);
  await page.settled({ atLeast: 800 });
  return page;
}

const where = (page) => page.evaluate(() => {
  const s = window.__e2e.scroller();
  return { top: Math.round(s.scrollTop), left: Math.round(s.scrollLeft), mode: getComputedStyle(s).writingMode, first: window.__e2e.firstVisible()?.textContent };
});

export async function phoneJapaneseVertical(ctx) {
  const page = await open(ctx, ctx.books.japanese);
  await page.screenshot(`${DIR}/ja-phone-open.png`);
  log('ja phone', JSON.stringify(await where(page)));
  // Tap a word, then Next
  const w = await page.evaluate(() => window.__e2e.words().filter((s) => window.__e2e.inView(s))[5]);
  const words = await page.evaluate(() => window.__e2e.words().filter((s) => window.__e2e.inView(s)).slice(3, 6).map((s) => ({ t: s.textContent, r: window.__e2e.rect(s) })));
  await page.click(words[0].r.x, words[0].r.y);
  await page.waitFor(() => window.__e2e.popup(), { message: 'panel' });
  await page.settled({ atLeast: 400 });
  await page.screenshot(`${DIR}/ja-phone-panel.png`);
  log('ja panel nav', JSON.stringify(await page.evaluate(() => [...window.__e2e.popup().querySelectorAll('.panel-nav-arrow')].map((b) => `${b.getAttribute('aria-label')}@${Math.round(window.__e2e.rect(b).x)} text=${b.textContent}`))));
  // Is the word still visible above the panel?
  log('ja word visible over panel', JSON.stringify(await page.evaluate(() => {
    const f = window.__e2e.root().querySelector('.hl-pressed');
    const p = window.__e2e.popup().getBoundingClientRect();
    const r = f?.getBoundingClientRect();
    return r ? { wordBottom: Math.round(r.bottom), panelTop: Math.round(p.top), covered: r.bottom > p.top } : null;
  })));
  await page.key('Escape');
  await sleep(300);
  // Page turns: swipe left/right on the page
  const box = await page.evaluate(() => window.__e2e.rect(window.__e2e.scroller()));
  const before = await where(page);
  await page.touch('touchStart', [{ x: box.x - 100, y: box.y }]);
  for (let i = 1; i <= 8; i++) { await page.touch('touchMove', [{ x: box.x - 100 + 25 * i, y: box.y }]); await sleep(16); }
  await page.touch('touchEnd', []);
  await page.settled({ atLeast: 600 });
  log('ja swipe right (finger moves right):', JSON.stringify(before), '->', JSON.stringify(await where(page)));
  // Contents
  await page.openPlace('Contents');
  await page.settled({ atLeast: 500 });
  await page.screenshot(`${DIR}/ja-phone-contents.png`);
  await page.clickButton('Close', { within: '#footline' }).catch(() => page.key('Escape'));
  await page.settled({ atLeast: 300 });
  // Chapter end: jump to the end of the only chapter
  await page.evaluate(() => { const s = window.__e2e.scroller(); s.scrollLeft = -s.scrollWidth; s.scrollTop = s.scrollHeight; });
  await page.settled({ atLeast: 800 });
  await page.screenshot(`${DIR}/ja-phone-end.png`);
  log('ja end', JSON.stringify(await where(page)));
  // Sort a few words
  await page.openPlace('Sort words');
  await page.settled({ atLeast: 500 });
  await page.clickButton('In the next pages', { partial: true }).catch(() => {});
  const sb = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /^Sort \d+ words?/.test(x.textContent.trim())); return b ? window.__e2e.rect(b) : null; });
  if (sb) { await page.click(sb.x, sb.y); await page.settled({ atLeast: 700 }); await page.screenshot(`${DIR}/ja-phone-sort.png`); }
  log('ja sort', JSON.stringify(await page.evaluate(() => document.querySelector('.sort-card:not(.under)')?.innerText.slice(0, 120))));
  log('errors', JSON.stringify(page.errors.filter((e) => !/404/.test(e))));
}

export async function laptopJapaneseVertical(ctx) {
  const page = await open(ctx, ctx.books.japanese, { width: 1280, height: 800, mobile: false });
  await page.screenshot(`${DIR}/ja-laptop-open.png`);
  const a = await where(page);
  await page.evaluate(() => window.__e2e.scroller().focus());
  await page.key('Space');
  await page.settled({ atLeast: 600 });
  const b = await where(page);
  await page.key('Space', { shift: true });
  await page.settled({ atLeast: 600 });
  const c = await where(page);
  log('ja laptop Space then Shift+Space', JSON.stringify([a, b, c]));
  // PageDown / PageUp, End
  for (const k of ['ArrowLeft']) {
    await page.key(k);
    await page.settled({ atLeast: 500 });
    log(`ja laptop ${k}`, JSON.stringify(await where(page)), 'popup', await page.evaluate(() => !!window.__e2e.popup()));
    await page.key('Escape');
    await sleep(200);
  }
  // Wheel: down on a vertical page
  const box = await page.evaluate(() => window.__e2e.rect(window.__e2e.scroller()));
  const w0 = await where(page);
  await page.session.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: box.x, y: box.y, deltaX: 0, deltaY: 400 });
  await page.settled({ atLeast: 700 });
  log('ja laptop wheel down', JSON.stringify(w0), '->', JSON.stringify(await where(page)));
  // Phrase: drag from one word to another down the column with the mouse
  const ws = await page.evaluate(() => window.__e2e.words().filter((s) => window.__e2e.inView(s)).slice(10, 14).map((s) => ({ t: s.textContent, r: window.__e2e.rect(s) })));
  await page.mouse('mousePressed', ws[0].r.x, ws[0].r.y, { button: 'left', buttons: 1, clickCount: 1 });
  for (let i = 1; i <= 6; i++) await page.mouse('mouseMoved', ws[0].r.x + ((ws[3].r.x - ws[0].r.x) * i) / 6, ws[0].r.y + ((ws[3].r.y - ws[0].r.y) * i) / 6, { button: 'left', buttons: 1 });
  await page.mouse('mouseReleased', ws[3].r.x, ws[3].r.y, { button: 'left', buttons: 0, clickCount: 1 });
  await page.settled({ atLeast: 700 });
  await page.screenshot(`${DIR}/ja-laptop-phrase.png`);
  log('ja laptop drag phrase', ws.map((x) => x.t).join('|'), '->', await page.evaluate(() => window.__e2e.popupLabel()));
  await page.key('Escape');
  await sleep(300);
  await page.openPlace('Contents');
  await page.settled({ atLeast: 500 });
  await page.screenshot(`${DIR}/ja-laptop-contents.png`);
  await page.key('Escape');
  await sleep(300);
  // End of the book
  for (let i = 0; i < 40; i++) { await page.key('Space'); await sleep(80); }
  await page.settled({ atLeast: 800 });
  await page.screenshot(`${DIR}/ja-laptop-end.png`);
  log('ja laptop end', JSON.stringify(await where(page)), JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('button')].filter(window.__e2e.visible).map((b) => b.textContent.trim()).filter((t) => /book|marked|Next|next/.test(t)))));
  log('errors', JSON.stringify(page.errors.filter((e) => !/404/.test(e))));
}

export async function phoneChinese(ctx) {
  const page = await open(ctx, ctx.books.chinese);
  await page.screenshot(`${DIR}/zh-phone-open.png`);
  const ws = await page.evaluate(() => window.__e2e.words().filter((s) => window.__e2e.inView(s)).slice(0, 12).map((s) => s.textContent));
  log('zh words', ws.join('|'));
  const r = await page.wordRect(ws[3]);
  await page.click(r.x, r.y);
  await page.waitFor(() => window.__e2e.popup(), { message: 'panel' });
  await page.settled({ atLeast: 400 });
  await page.screenshot(`${DIR}/zh-phone-panel.png`);
  log('zh popup', await page.evaluate(() => window.__e2e.popupLabel()));
  await page.key('Escape');
  await sleep(300);
  // Long press then drag to make a phrase across a line break
  const lines = await page.evaluate(() => {
    const all = window.__e2e.words().filter((s) => window.__e2e.inView(s));
    const a = all[0];
    const ra = a.getBoundingClientRect();
    const b = all.find((s) => s.getBoundingClientRect().top > ra.bottom + 2);
    return { a: window.__e2e.rect(a), b: window.__e2e.rect(b), at: a.textContent, bt: b.textContent };
  });
  await page.touch('touchStart', [{ x: lines.a.x, y: lines.a.y }]);
  await sleep(700);
  for (let i = 1; i <= 8; i++) { await page.touch('touchMove', [{ x: lines.a.x + ((lines.b.x - lines.a.x) * i) / 8, y: lines.a.y + ((lines.b.y - lines.a.y) * i) / 8 }]); await sleep(30); }
  await page.touch('touchEnd', []);
  await page.settled({ atLeast: 700 });
  await page.screenshot(`${DIR}/zh-phone-phrase.png`);
  log('zh phrase across lines', lines.at, '->', lines.bt, ':', await page.evaluate(() => window.__e2e.popupLabel()));
  log('errors', JSON.stringify(page.errors.filter((e) => !/404/.test(e))));
}

export async function phoneChineseVertical(ctx) {
  const page = await open(ctx, ctx.books.chineseVertical);
  await page.screenshot(`${DIR}/zhv-phone-open.png`);
  // Long press and drag down a column and across to the next column
  const pair = await page.evaluate(() => {
    const all = window.__e2e.words().filter((s) => window.__e2e.inView(s));
    const a = all[2];
    const ra = a.getBoundingClientRect();
    const b = all.find((s) => s.getBoundingClientRect().right < ra.left - 2);
    return { a: window.__e2e.rect(a), b: window.__e2e.rect(b), at: a.textContent, bt: b.textContent };
  });
  await page.touch('touchStart', [{ x: pair.a.x, y: pair.a.y }]);
  await sleep(700);
  for (let i = 1; i <= 8; i++) { await page.touch('touchMove', [{ x: pair.a.x + ((pair.b.x - pair.a.x) * i) / 8, y: pair.a.y + ((pair.b.y - pair.a.y) * i) / 8 }]); await sleep(30); }
  await page.touch('touchEnd', []);
  await page.settled({ atLeast: 700 });
  await page.screenshot(`${DIR}/zhv-phone-phrase.png`);
  log('zh vertical phrase across columns', pair.at, '->', pair.bt, ':', await page.evaluate(() => window.__e2e.popupLabel()));
  await page.key('Escape');
  await sleep(300);
  // Vocabulary word page in vertical book
  const r = await page.wordRect(pair.at);
  await page.click(r.x, r.y);
  await page.waitFor(() => window.__e2e.popup(), { message: 'panel' });
  await page.clickButton('Learning', { within: '.hl-popup', partial: true }).catch(() => {});
  await page.settled({ atLeast: 300 });
  await page.key('Escape');
  await page.openPlace('Vocabulary');
  await page.settled({ atLeast: 600 });
  await page.screenshot(`${DIR}/zhv-phone-vocab.png`);
  log('errors', JSON.stringify(page.errors.filter((e) => !/404/.test(e))));
}
