/** Probe (not a test): the book's end by keyboard; Arabic on a laptop. */
import { setTimeout as sleep } from 'node:timers/promises';

export const onlyWhenNamed = true;
const log = (...a) => console.log('PROBE', ...a);
const LAPTOP = { width: 1280, height: 800, mobile: false };
const focusName = (page) => page.evaluate(() => {
  let el = document.activeElement;
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
  return el === document.body ? 'BODY' : `${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') ?? el.textContent).trim().slice(0, 30)}"`;
});

export async function keyboardReachesTheBookEnd(ctx) {
  const page = await ctx.newPage(LAPTOP);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.settled({ atLeast: 500 });
  // Go to the last chapter by Contents, then Space to the end.
  await page.goToChapter('La montaña').catch((e) => log('goToChapter', e.message));
  await page.evaluate(() => window.__e2e.scroller().focus());
  for (let i = 0; i < 20; i++) { await page.key('Space'); await sleep(100); }
  await page.settled({ atLeast: 500 });
  const end = await page.evaluate(() => [...document.querySelectorAll('button'), ...(window.__e2e.root()?.querySelectorAll('button') ?? [])].filter(window.__e2e.visible).map((b) => b.textContent.trim()).filter((t) => /next book|marked|Read its/.test(t)));
  log('end buttons on screen', JSON.stringify(end));
  // Tab forward 30 times from the footline and from the page: does focus ever reach them?
  const reached = new Set();
  await page.evaluate(() => document.querySelector('#btn-desk').focus());
  for (let i = 0; i < 30; i++) { await page.key('Tab'); await sleep(40); reached.add(await focusName(page)); if (await page.evaluate(() => !!window.__e2e.popup())) { await page.key('Escape'); await sleep(100); } }
  log('Tab from the footline reached', JSON.stringify([...reached]));
  const back = new Set();
  await page.evaluate(() => document.querySelector('#btn-desk').focus());
  for (let i = 0; i < 30; i++) { await page.key('Tab', { shift: true }); await sleep(40); back.add(await focusName(page)); }
  log('Shift+Tab from the footline reached', JSON.stringify([...back]));
}

export async function arabicLaptopPanelArrows(ctx) {
  const page = await ctx.newPage(LAPTOP);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.arabic);
  await page.settled({ atLeast: 500 });
  await page.startStepping();
  await page.waitFor(() => window.__e2e.popup(), { message: 'panel' });
  await sleep(300);
  const idx = () => page.evaluate(() => { const f = window.__e2e.root().querySelector('.hl-pressed'); return f ? { i: window.__e2e.words().indexOf(f), x: Math.round(window.__e2e.rect(f).x) } : null; });
  const a = await idx();
  const nb = await page.evaluate(() => { const b = window.__e2e.popup().querySelector('[aria-label="Next word"]'); return b ? { ...window.__e2e.rect(b), icon: b.innerHTML.includes('chevron') } : null; });
  log('laptop arabic Next button', JSON.stringify(nb), 'panel rect', JSON.stringify(await page.evaluate(() => window.__e2e.rect(window.__e2e.popup()))));
  await page.key('ArrowRight');
  await sleep(300);
  const b = await idx();
  log('ArrowRight in Arabic panel', JSON.stringify(a), '->', JSON.stringify(b));
  if (nb) { await page.click(nb.x, nb.y); await sleep(300); log('Next word button', JSON.stringify(b), '->', JSON.stringify(await idx())); }
  await page.screenshot('/tmp/probe-shots/rtl/laptop-panel.png');
}
