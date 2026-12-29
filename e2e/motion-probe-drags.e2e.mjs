import { finger, openStory, PHONE, record, rectOf, say, sleep, step } from './lib/motion-record.mjs';
export const onlyWhenNamed = true;
export const knownDefects = {};
export async function phoneSheets(ctx) {
  const page = await openStory(ctx, PHONE);
  await step('Contents pull-up', async () => {
    await page.openPlace('Contents'); await sleep(500);
    let h = await rectOf(page, '#toc-panel .frame-head');
    const box = { sheet: ['#toc-panel', 'top'] };
    say('Contents: finger pulls up 200 px in 20 steps', await record(page, box, () => finger(page, 100, h.y, 0, -200, { steps: 20 })));
    h = await rectOf(page, '#toc-panel .frame-head');
    say('Contents as a page: finger pulls down 200 px', await record(page, box, () => finger(page, 100, h.y, 0, 200, { steps: 20 })));
    h = await rectOf(page, '#toc-panel .frame-head');
    say('Contents: pulled down 50 px and let go', await record(page, box, () => finger(page, 100, h.y, 0, 50, { rest: 150 })));
    h = await rectOf(page, '#toc-panel .frame-head');
    say('Contents: flicked down', await record(page, box, () => finger(page, 100, h.y, 0, 140, { steps: 5 })));
  });
  await step('word panel', async () => {
    await page.key('Escape'); await sleep(300);
    const tap = async () => { const w = await page.evaluate(() => { const w = window.__e2e.words().find((x) => { const r = x.getBoundingClientRect(); return r.top > 200 && r.top < 300; }); return window.__e2e.rect(w); }); await page.longPress(w.x, w.y); await sleep(900); };
    const box = { panel: ['.hl-popup', 'top'], height: ['.hl-popup', 'height'] };
    await tap();
    let p = await rectOf(page, '.hl-popup');
    say('word panel pulled down 60 px and let go', await record(page, box, () => finger(page, p.x, p.top + 8, 0, 60, { rest: 150 })));
    say('word panel pulled up 80 px', await record(page, box, () => finger(page, p.x, p.top + 8, 0, -80)));
    say('word panel flicked down', await record(page, box, () => finger(page, p.x, p.top + 8, 0, 100, { steps: 4 })));
    await sleep(300);
    const w = await page.evaluate(() => { const w = window.__e2e.words().find((x) => { const r = x.getBoundingClientRect(); return r.top > 200 && r.top < 300; }); return window.__e2e.rect(w); });
    say('word panel opens on a hold', await record(page, box, () => page.longPress(w.x, w.y)));
    say('word panel closes with Close', await record(page, box, () => page.clickButton('Close', { within: '.hl-popup' }).catch(() => page.key('Escape'))));
  });
}
export async function phoneCards(ctx) {
  const page = await openStory(ctx, PHONE);
  await step('Sort', async () => {
    await page.openPlace('Sort words');
    await page.waitFor(() => document.querySelector('.sort')?.innerText.includes('Which words'));
    await page.clickButton('In the next pages', { partial: true });
    await page.clickButton('Sort 5 words');
    await page.waitFor(() => document.querySelector('.sort-card:not(.under) .sort-word'));
    await sleep(500);
    const box = { card: ['.sort-card:not(.under)', 'left'] };
    const c = await rectOf(page, '.sort-card:not(.under) .sort-sentence') ?? await rectOf(page, '.sort-card:not(.under)');
    say('Sort: card swiped 70 px and let go', await record(page, box, () => finger(page, c.x - 60, c.y, 70, 0, { rest: 200 })));
    say('Sort: card swiped 200 px (answers)', await record(page, box, () => finger(page, c.x - 60, c.y, 200, 0)));
    await page.escapeOut().catch(() => {});
    await page.key('Escape');
  });
  await step('Settings', async () => {
    await page.escapeOut().catch(() => {});
    await page.openPlace('Settings'); await sleep(600);
    const pages = await rectOf(page, '.settings-book .book-page');
    const box = { page: ['.settings-book .book-page', 'left'], seen: ['.settings-book .book-page', 'opacity'] };
    say('Settings: page swiped 40 px and let go', await record(page, box, () => finger(page, pages.x + 60, 500, -40, 0, { rest: 200 })));
    say('Settings: page swiped 160 px', await record(page, box, () => finger(page, pages.x + 90, 500, -160, 0)));
    await page.escapeOut();
  });
  await step('message', async () => {
    await page.key('k'); await sleep(600);
    const yes = await page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => b.getClientRects().length).map((b) => b.textContent.trim()).slice(0, 30).join('|'));
    const m = await rectOf(page, '.message-line');
    if (!m) throw new Error('no message; buttons: ' + yes);
    const box = { message: ['.message-line', 'left'], seen: ['.message-line', 'opacity'] };
    say('message swiped 50 px and let go', await record(page, box, () => finger(page, m.left + 60, m.y, 50, 0, { rest: 250 })));
    say('message swiped away', await record(page, box, () => finger(page, m.left + 60, m.y, 200, 0, { rest: 60 })));
  });
}
