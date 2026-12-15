/**
 * Motion probe: vertical pages, Settings' pages, the word card and its low sheet, the message line and Undo, the start
 * page and the book in dark, and a slow phone (processor slowed 4x) opening Settings and Sort.
 */
export const onlyWhenNamed = true;
export const timeouts = { slowPhonePlaces: 240_000, darkStartAndBook: 240_000 };

import { setMotion, startSampling, stopSampling, animLines, trace, log, wait } from './probe-motion-lib.mjs';
import { openFullReader, PHONE, SMALL_LAPTOP, openPlace, settle } from './lib/full-reader.mjs';

const quiet = (anims) => anims.filter((a) => !/spin|tip-|background-color|transition:color|border-color|--hover/.test(a.name));

async function sample(page, label, action, { selectors = [], points = [], ms = 700 } = {}) {
  await startSampling(page, { selectors, points, track: true });
  await action();
  await wait(ms);
  const s = await stopSampling(page);
  log(label, 'anims:\n   ' + animLines(quiet(s.anims)).join('\n   '));
  for (const sel of selectors) if (s.frames.some((f) => f[sel])) log(label, sel, trace(s.frames, sel).slice(0, 900));
  if (s.frames.some((f) => f.track)) log(label, 'pressed', trace(s.frames.map((f) => ({ ...f, tr: f.track })), 'tr').slice(0, 700));
  if (points.length) {
    const lums = s.frames.map((f) => `${f.t}:${f.bg.map((b) => (b ? b.lum + (b.op < 1 ? '@' + b.op : '') + ' ' + b.el.slice(0, 26) : '-')).join('/')}`);
    log(label, 'background', lums.slice(0, 40).join(' | '));
  }
  if (s.gaps.length) log(label, 'gaps', JSON.stringify(s.gaps));
  return s;
}

async function openSmall(ctx, book, size, settings = {}) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.evaluate((s) => {
    for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
  }, settings);
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(book);
  await page.settled({ atLeast: 600 });
  await setMotion(page, false);
  return page;
}

async function vertical(ctx, size, label) {
  const page = await openSmall(ctx, ctx.books.chineseVertical, size, { 'hilight-analysers': JSON.stringify({ zh: 'no' }) });
  log(label, 'writing', await page.evaluate(() => getComputedStyle(window.__e2e.scroller()).writingMode));
  const turn = async (forward) => {
    if (page.mobile) {
      const x0 = forward ? 80 : 300;
      await page.touch('touchStart', [{ x: x0, y: 400 }]);
      for (let i = 1; i <= 6; i++) {
        await page.touch('touchMove', [{ x: x0 + (forward ? 1 : -1) * i * 25, y: 402 }]);
        await wait(16);
      }
      await page.touch('touchEnd', []);
    } else {
      await page.mouse('mouseMoved', 640, 400);
      await page.mouse('mouseWheel', 640, 400, { deltaX: 0, deltaY: forward ? 200 : -200 });
    }
  };
  for (const [name, fwd] of [['forward', true], ['forward', true], ['back', false]]) {
    await sample(page, `${label} vertical ${name}`, () => turn(fwd), { selectors: ['.epub-scroller'] });
    await page.settled({ atLeast: 600 });
  }
}
export async function phoneVertical(ctx) {
  await vertical(ctx, PHONE, 'phone');
}
export async function laptopVertical(ctx) {
  await vertical(ctx, SMALL_LAPTOP, 'laptop');
}

export async function phoneSettingsPages(ctx) {
  const page = await openSmall(ctx, ctx.books.spanish, PHONE);
  await page.openPlace('Settings');
  await page.settled({ atLeast: 600 });
  const tabs = await page.evaluate(() => [...document.querySelectorAll('.settings-book .book-tabs button')].map((b) => ({ name: b.textContent.trim(), ...window.__e2e.rect(b) })));
  log('phone settings tabs', JSON.stringify(tabs.map((t) => t.name)));
  // A tab pressed: the page turns; the tab stays under the finger.
  if (tabs[1]) {
    await page.evaluate((n) => [...document.querySelectorAll('.settings-book .book-tabs button')].find((b) => b.textContent.trim() === n)?.setAttribute('data-probe-track', ''), tabs[1].name);
    await sample(page, 'phone settings tab 2', () => page.click(tabs[1].x, tabs[1].y), { selectors: ['.settings-book .book-page'] });
  }
  // A swipe right (back a page), let go halfway (short), then a full one.
  const body = await page.evaluate(() => window.__e2e.rect(document.querySelector('.settings-book .frame-body') ?? document.querySelector('.settings-book .modal-body')));
  const swipe = async (dx) => {
    await page.touch('touchStart', [{ x: body.x - dx / 2, y: body.y }]);
    for (let i = 1; i <= 8; i++) {
      await page.touch('touchMove', [{ x: body.x - dx / 2 + (dx * i) / 8, y: body.y + 2 }]);
      await wait(16);
    }
    await page.touch('touchEnd', []);
  };
  await sample(page, 'phone settings swipe short (let go early)', () => swipe(30), { selectors: ['.settings-book .book-page'] });
  await sample(page, 'phone settings swipe right full', () => swipe(200), { selectors: ['.settings-book .book-page'] });
  // An inner page: in and back.
  const inner = await page.evaluate(() => {
    const b = [...document.querySelectorAll('.settings-book .book-page button')].find((x) => x.querySelector('svg') && window.__e2e.inView?.(x) !== false);
    return b ? { name: b.textContent.trim().slice(0, 30), ...window.__e2e.rect(b) } : null;
  });
  log('phone settings inner row', JSON.stringify(inner));
}

export async function phoneWordCardAndMessage(ctx) {
  const page = await openSmall(ctx, ctx.books.spanish, PHONE);
  const w = await page.wordRect('casa', 0, { scroll: true });
  const scroll0 = await page.evaluate(() => window.__e2e.scroller().scrollTop);
  await sample(page, 'phone word card open (tap)', () => page.click(w.x, w.y), { selectors: ['.hl-popup', '.epub-scroller'] });
  log('phone after word card: book scrolled by', (await page.evaluate(() => window.__e2e.scroller().scrollTop)) - scroll0);
  // Low sheet pulled up with its handle (tap), then dragged down halfway and let go.
  const handle = await page.evaluate(() => {
    const h = window.__e2e.popup()?.querySelector('.hl-popup-handle');
    return h ? window.__e2e.rect(h) : null;
  });
  if (handle) {
    await sample(page, 'phone word sheet handle tap (low -> whole)', () => page.click(handle.x, handle.y), { selectors: ['.hl-popup'] });
    const h2 = await page.evaluate(() => window.__e2e.rect(window.__e2e.popup().querySelector('.hl-popup-handle')));
    await sample(
      page,
      'phone word sheet dragged down 150px and let go',
      async () => {
        await page.touch('touchStart', [{ x: h2.x, y: h2.y }]);
        for (let i = 1; i <= 10; i++) {
          await page.touch('touchMove', [{ x: h2.x, y: h2.y + i * 15 }]);
          await wait(16);
        }
        await wait(120);
        await page.touch('touchEnd', []);
      },
      { selectors: ['.hl-popup'], ms: 900 },
    );
  }
  // A level pressed: the message line fades in; Undo pressed.
  const known = await page.evaluate(() => {
    const b = window.__e2e.button('Known', '.hl-popup');
    if (!b) return null;
    b.setAttribute('data-probe-track', '');
    return window.__e2e.rect(b);
  });
  if (known) {
    await sample(page, 'phone level Known pressed', () => page.click(known.x, known.y), { selectors: ['.message-line', '.hl-popup'] });
    const undo = await page.evaluate(() => {
      const b = window.__e2e.button('Undo');
      if (!b) return null;
      document.querySelectorAll('[data-probe-track]').forEach((e) => e.removeAttribute('data-probe-track'));
      b.setAttribute('data-probe-track', '');
      return window.__e2e.rect(b);
    });
    log('phone undo', JSON.stringify(undo));
    if (undo) await sample(page, 'phone Undo pressed', () => page.click(undo.x, undo.y), { selectors: ['.message-line', '.hl-popup'], ms: 900 });
  }
  // The card closed with a tap outside.
  await sample(page, 'phone word card close', () => page.tapOutsidePopup(), { selectors: ['.hl-popup'] });
}

export async function darkStartAndBook(ctx) {
  for (const size of [PHONE, SMALL_LAPTOP]) {
    const label = size.mobile === false ? 'laptop' : 'phone';
    const page = await ctx.newPage(size);
    await page.goto(ctx.appUrl);
    await page.evaluate(() => localStorage.setItem('hilight-theme', 'dark'));
    await page.reload();
    await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
    await setMotion(page, false, 'dark');
    const pts = [
      [size.width / 2, size.height / 2],
      [20, 80],
      [size.width - 20, size.height - 60],
    ];
    await sample(page, `${label} dark open book from start page`, () => page.openBook(ctx.books.spanish), { selectors: ['.upload-area', '.reader-area'], points: pts, ms: 400 });
    await page.settled({ atLeast: 500 });
    // To the start page (More books) and back with Continue reading.
    await sample(page, `${label} dark book -> start page`, () => page.moreBooks(), { selectors: ['.upload-area', '.reader-area', '#shelf'], points: pts });
    await page.settled({ atLeast: 500 });
    await sample(page, `${label} dark start page -> book`, () => page.clickButton('Continue reading'), { selectors: ['.upload-area', '.reader-area'], points: pts });
    await page.settled({ atLeast: 500 });
    // A place opened in dark.
    await page.openDesk();
    await settle(page, 300);
    await sample(page, `${label} dark Settings open`, () => page.clickButton('Settings', { within: '#desk' }), { selectors: ['.settings-book'], points: pts });
    await settle(page, 300);
    await sample(page, `${label} dark Settings close`, () => page.key('Escape'), { selectors: ['.settings-book'], points: pts });
  }
}

export async function slowPhonePlaces(ctx) {
  const page = await openFullReader(ctx, PHONE);
  await setMotion(page, false);
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  for (const [name, sel] of [
    ['Settings', '.settings-book[open]'],
    ['Sort words', '.sort-column[open]'],
    ['Vocabulary', '#vocab-panel.open'],
    ['Contents', '#toc-panel.open'],
  ]) {
    await page.openDesk();
    await settle(page, 500);
    await sample(page, `slow phone ${name} open`, () => page.clickButton(name, { within: '#desk' }), { selectors: [sel], ms: 1500 });
    await settle(page, 500);
    await sample(page, `slow phone ${name} close`, () => page.key('Escape'), { selectors: [sel, '.leaving'], ms: 1200 });
    await settle(page, 500);
  }
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
}
