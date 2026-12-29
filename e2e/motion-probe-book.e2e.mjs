import { LAPTOP, openStory, PHONE, record, rectOf, say, sleep, step } from './lib/motion-record.mjs';
export const onlyWhenNamed = true;
export const knownDefects = {};
async function walk(ctx, size) {
  const page = await openStory(ctx, size);
  const phone = size === PHONE;
  await step('shelf', async () => {
    const b = await rectOf(page, '#btn-shelf');
    const box = { page: ['.reader-content-area', 'top'], shelf: ['#shelf', 'height'] };
    say('shelf opens', await record(page, box, () => page.click(b.x, b.y), 500));
    say('shelf closes', await record(page, box, () => page.click(b.x, b.y), 500));
  });
  await step('from Vocabulary to the sentence', async () => {
    const w = await page.evaluate(() => { const w = window.__e2e.words().find((x) => x.textContent.length > 5 && x.getBoundingClientRect().top > 150); return { ...window.__e2e.rect(w), text: w.textContent }; });
    if (phone) await page.longPress(w.x, w.y); else await page.rightClick(w.x, w.y);
    await sleep(900);
    await page.clickButton('Learning', { within: '.hl-popup .level-band', partial: true });
    await sleep(300); await page.key('Escape'); await sleep(200);
    await page.evaluate(() => window.__e2e.scroller().scrollTo({ top: 1e6, behavior: 'instant' })); await sleep(500);
    await page.openPlace('Vocabulary'); await sleep(700);
    await page.evaluate(() => (document.querySelector('.vb-row button') ?? document.querySelector('.vb-row')).click()); await sleep(900);
    const names = await page.evaluate(() => [...document.querySelectorAll('#vocab-panel button')].filter((b) => b.getClientRects().length).map((b) => b.getAttribute('aria-label') ?? b.textContent.trim()).join(' | '));
    const go = await page.evaluate(() => { const b = [...document.querySelectorAll('#vocab-panel button')].find((b) => /book|sentence in|Go to/i.test(b.getAttribute('aria-label') ?? b.textContent) && !/Back|Close/.test(b.textContent)); if (!b) return null; b.scrollIntoView({ block: 'center' }); window.__go = b; return b.getAttribute('aria-label') ?? b.textContent; });
    if (!go) throw new Error('buttons: ' + names);
    say(`Vocabulary "${go}"`, await record(page, {}, () => page.evaluate(() => window.__go.click()), 900));
    await page.escapeOut().catch(() => {}); await page.key('Escape'); await sleep(400);
  });
  await step('chapter turn', async () => {
    await page.evaluate(() => window.__e2e.scroller().scrollTo({ top: 1e6, behavior: 'instant' })); await sleep(500);
    const heading = () => page.evaluate(() => window.__e2e.root().querySelector('h1')?.textContent);
    const was = await heading();
    const go = await page.evaluate(() => { const all = [...window.__e2e.root().querySelectorAll('*')].flatMap((e) => (e.shadowRoot ? [...e.shadowRoot.querySelectorAll('button')] : e.matches('button') ? [e] : [])); const b = all.find((b) => b.getClientRects().length && /Go on|Next chapter/.test(b.textContent)); window.__go = b; b?.scrollIntoView({ block: 'center' }); return b?.textContent ?? null; });
    await sleep(300);
    say(`chapter turn "${go}"`, await record(page, {}, () => page.evaluate(() => window.__go.click()), 900));
    console.log(`   ${was} -> ${await heading()}`);
  });
  await step('Back to my place', async () => {
    const names = await page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => b.getClientRects().length).map((b) => b.getAttribute('aria-label') ?? b.textContent.trim()).join(' | '));
    console.log('   buttons now: ' + names);
  });
  await step('Home and Continue reading', async () => {
    const box = { card: ['.reader-content-area', 'top'] };
    say('Home', await record(page, box, () => page.moreBooks(), 900));
    say('Continue reading', await record(page, box, () => page.clickButton('Continue reading', { partial: true }), 1200));
  });
}
export async function phoneBook(ctx) { await walk(ctx, PHONE); }
export async function laptopBook(ctx) { await walk(ctx, LAPTOP); }
