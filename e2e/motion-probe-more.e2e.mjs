import { finger, LAPTOP, openStory, PHONE, record, rectOf, say, sleep, step } from './lib/motion-record.mjs';
export const onlyWhenNamed = true;
export const knownDefects = {};
/** The text's own left edge, not its box's. */
const wordLeft = async (page, action, ms) => {
  await page.evaluate(() => { const f = (window.__w = []); const w = window.__e2e.firstVisible(); const t0 = performance.now(); const tick = () => { if (window.__w !== f) return; const r = w.getBoundingClientRect(); f.push([Math.round(performance.now() - t0), Math.round(r.left), Math.round(r.top)]); requestAnimationFrame(tick); }; tick(); });
  await action(); await sleep(ms);
  const f = await page.evaluate(() => { const f = window.__w; window.__w = null; return f; });
  return f.filter((r, i) => i === 0 || r[1] !== f[i - 1][1] || r[2] !== f[i - 1][2]).map((r) => r.join(',')).join(' ');
};
export async function laptopTextBesideColumns(ctx) {
  const page = await openStory(ctx, LAPTOP);
  for (const name of ['Sort words', 'Vocabulary']) {
    console.log(`PROBE ${name} opens, a word's t,left,top: ${await wordLeft(page, () => page.openPlace(name), 700)}`);
    console.log(`PROBE ${name} closes: ${await wordLeft(page, () => page.key('Escape'), 700)}`);
    await page.escapeOut(); await sleep(200);
  }
}
export async function phoneTurnedRound(ctx) {
  const page = await openStory(ctx, PHONE);
  for (const [name, sel] of [['Vocabulary', '#vocab-panel'], ['Settings', '.settings-book'], ['Contents', '#toc-panel']]) {
    await page.openDesk(); await sleep(300);
    // Pressed and closed from inside the page, so that the time between is the same each time.
    const r = await record(page, { place: [sel, 'top'], copy: ['.leaving', 'top'] }, () => page.evaluate((n) => new Promise((ok) => {
      window.__e2e.button(n, '#desk', true).click();
      const from = performance.now();
      const wait = () => { const p = document.querySelector('#vocab-panel.open, .settings-book, #toc-panel.open'); if (p && p.getBoundingClientRect().top < 420) { document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); ok(); } else if (performance.now() - from > 3000) ok(); else requestAnimationFrame(wait); };
      wait();
    }), name), 700);
    say(`${name}: closed while it comes in`, r);
    await page.escapeOut().catch(() => {}); await page.key('Escape'); await sleep(500);
  }
  await step('Home', async () => { say('Home', await record(page, { card: ['.reader-content-area', 'top'] }, () => page.moreBooks(), 900)); });
}
export async function phoneToTheSentence(ctx) {
  const page = await openStory(ctx, PHONE);
  const w = await page.evaluate(() => { const w = window.__e2e.words().find((x) => x.textContent === 'Mutter'); return window.__e2e.rect(w); });
  await page.longPress(w.x, w.y); await sleep(900);
  await page.evaluate(() => window.__e2e.scroller().scrollTo({ top: 1e6, behavior: 'instant' })); await sleep(500);
  await page.clickButton('Vocabulary', { within: '.hl-popup', partial: true }); await sleep(1200);
  await page.clickButton('Context', { within: '#vocab-panel', partial: true }); await sleep(500);
  const labels = () => page.evaluate(() => [...document.querySelectorAll('#vocab-panel button')].filter((b) => b.getClientRects().length).map((b) => (b.getAttribute('aria-label') ?? b.textContent.trim()).slice(0, 50)).join(' | '));
  const pick = () => page.evaluate(() => { const b = [...document.querySelectorAll('#vocab-panel button')].filter((b) => b.getClientRects().length).find((b) => /in (the )?book|Read (it|on|from)|Go to/i.test(b.getAttribute('aria-label') ?? b.textContent.trim()) && !/Unknown|Learning|Known|sentence/.test(b.textContent)); window.__go = b; return b?.textContent ?? null; });
  if (!(await pick())) { console.log('PROBE buttons ' + (await labels())); await page.evaluate(() => { const g = document.querySelector('#vocab-panel .vt-chapter-group button, #vocab-panel .vt-chapter-group [role=button]'); g?.click(); }); await sleep(400); }
  const label = await pick();
  if (!label) throw new Error('buttons ' + (await labels()));
  say(`Vocabulary "${label}"`, await record(page, {}, () => page.evaluate(() => window.__go.click()), 900));
  await sleep(300);
  if (await page.buttonCenter('Back to my place', { partial: true })) say('Back to my place', await record(page, {}, () => page.clickButton('Back to my place', { partial: true }), 900));
}
export async function phoneFirstTap(ctx) {
  const page = await openStory(ctx, PHONE);
  const w = await page.evaluate(() => window.__e2e.rect(window.__e2e.words()[40]));
  for (let i = 0; i < 2; i++) { await page.click(w.x, w.y); await sleep(900); console.log('PROBE after tap ' + (i + 1) + ': ' + (await page.evaluate(() => (window.__e2e.popup() ? 'panel' : 'no panel') + ' / ' + (document.querySelector('[role=dialog],[role=status],.message-line,.slip')?.textContent ?? '').slice(0, 160)))); }
}
export async function phoneVertical(ctx) {
    const page = await ctx.newPage(PHONE);
    await page.goto(ctx.appUrl); await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)')); await page.evaluate(() => localStorage.setItem('hilight-analysers', JSON.stringify({ ja: 'no' }))); await page.openBook(ctx.books.japanese, { timeout: 25000 }); await page.settled({ atLeast: 1000 });
    await page.evaluate(() => { window.__x = []; const s = window.__e2e.scroller(); const t0 = performance.now(); const tick = () => { if (!window.__x) return; window.__x.push([Math.round(performance.now() - t0), Math.round(s.scrollLeft), Math.round(s.getBoundingClientRect().left), Number(getComputedStyle(s).opacity).toFixed(2)].join('/')); requestAnimationFrame(tick); }; tick(); });
    await finger(page, 100, 300, 180, 0, { rest: 200 }); await sleep(500);
    console.log('PROBE vertical page swiped 180 px, t/scroll/left/opacity: ' + (await page.evaluate(() => { const x = window.__x; window.__x = null; return x.filter((v, i) => i === 0 || v.split('/').slice(1).join() !== x[i - 1].split('/').slice(1).join()).join(' '); })));
}
export async function phoneReducedMotion(ctx) {
  const page = await openStory(ctx, { ...PHONE, motion: false });
  const low = await page.evaluate(() => { const w = window.__e2e.words()[150]; w.scrollIntoView({ block: 'start', behavior: 'instant' }); window.__e2e.scroller().scrollBy({ top: w.getBoundingClientRect().top - 600, behavior: 'instant' }); return window.__e2e.rect(w); });
  await sleep(400);
  say('reduced motion: tap a word low on the screen', await record(page, { panel: ['.hl-popup', 'top'] }, () => page.click(low.x, low.y)));
  await page.key('Escape'); await sleep(300);
  say('reduced motion: Settings opens', await record(page, { place: ['.settings-book', 'top'] }, () => page.openPlace('Settings')));
}
export async function phoneTranslate(ctx) {
  const page = await openStory(ctx, PHONE);
  await page.session.send('Runtime.evaluate', { expression: `Object.defineProperty(globalThis, 'Translator', { configurable: true, value: { availability: async () => 'available', create: async () => ({ translate: async (t) => 'A translation long enough for three lines: ' + t, destroy() {} }) } });` });
  const w = await page.evaluate(() => { const w = window.__e2e.words()[60]; w.scrollIntoView({ block: 'start', behavior: 'instant' }); window.__e2e.scroller().scrollBy({ top: w.getBoundingClientRect().top - 440, behavior: 'instant' }); return window.__e2e.rect(w); });
  await sleep(400); await page.click(w.x, w.y); await sleep(1000);
  say('Translate the sentence', await record(page, { panel: ['.hl-popup', 'top'] }, () => page.clickButton('Translate the sentence', { within: '.hl-popup', partial: true })));
}
