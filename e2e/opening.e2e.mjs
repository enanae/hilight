/**
 * Opening a book (the stories O1 to O6 of "Seam fixes: stories"). O1: while a book opens with none on screen, the
 * page shows its title (the file's name until the title is read), where it came from and its size, a bar, and the
 * three steps, the current one in bold.
 */
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';

export const knownDefects = {};

export async function phoneOpeningShowsTheBookAndTheSteps(ctx) {
  const page = await ctx.newPage({});
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  // Slowed, so that the steps can be seen between frames.
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 20 });
  await page.setInputFiles('input[type="file"][accept*=".epub"]', [`${process.cwd()}/tests/fixtures/raton-perez.epub`]);
  const seen = new Map();
  for (let i = 0; i < 1000 && seen.size < 3; i++) {
    const shown = await page.evaluate(() => {
      const overlay = document.querySelector('.hl-loading-overlay.visible.first');
      if (!overlay) return null;
      return {
        title: overlay.querySelector('.hl-opening-title')?.textContent ?? null,
        from: overlay.querySelector('.hl-opening-from')?.textContent ?? null,
        steps: [...overlay.querySelectorAll('.hl-opening-steps li')].map((li) => `${li.className || 'todo'}:${li.textContent}`),
      };
    });
    if (shown) seen.set(shown.steps.join('|'), shown);
    if (!shown && seen.size > 0 && (await page.evaluate(() => window.__e2e.words().length > 0))) break;
    await sleep(5);
  }
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const finding = [...seen.values()].find((s) => s.steps[1].startsWith('now:'));
  assert.ok(finding, `the step that finds the story's start was shown: ${JSON.stringify([...seen.keys()])}`);
  assert.deepEqual(finding, {
    title: 'Ratón Pérez: cuento infantil',
    from: 'from Files · 477 KB',
    steps: ['done:Unpacked', 'now:Finding where the story starts', 'todo:Marking the words you know'],
  });
  await page.waitForBook();
}

/** The slip's two lines, or null when no slip with Change is shown. */
const assumedSlip = () => {
  const slip = document.querySelector('.action-toast');
  if (!slip || !/Change/.test(slip.querySelector('.slip-act')?.textContent ?? '')) return null;
  return { message: slip.querySelector('.slip-text').firstChild.textContent.trim(), detail: slip.querySelector('.slip-detail')?.textContent ?? null, dismiss: slip.querySelector('.slip-close') !== null };
};

/** The sheet "This book, as HiLight read it", as the reader sees it. */
const sheet = () => {
  const root = document.querySelector('#book-as-read.open');
  if (!root) return null;
  const rows = [...root.querySelectorAll('.as-read-row')];
  const cells = (row) => [...row.querySelectorAll('.joined-row > button')].map((b) => `${b.getAttribute('aria-pressed') === 'true' ? '*' : ''}${b.textContent.trim()}`);
  return {
    heading: root.querySelector('.sheet-title').textContent,
    title: root.querySelector('.as-read-field').value,
    language: cells(rows[1]),
    other: rows[1].querySelector('.ink-pill').textContent.trim(),
    hint: root.querySelector('.as-read-hint')?.textContent ?? null,
    start: cells(rows[2]),
    choose: rows[2].querySelector('.btn-secondary').textContent.trim(),
  };
};

export async function phoneMessyBookSaysWhatWasAssumedAndEachIsOneTapToChange(ctx) {
  const page = await ctx.newPage({});
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.messy);
  // Opened at once, past the title and copyright pages, in the language of its text, with its own title.
  assert.deepEqual(await page.waitFor(assumedSlip, { message: 'the slip' }), {
    message: 'Opened in Spanish at Capítulo I.',
    detail: 'Skipped 2 pages before it. The book said English.',
    // It goes by itself once the reader reads on, and × puts it away sooner (it covered a chapter end's button).
    dismiss: true,
  });
  assert.ok(await page.evaluate(() => window.__e2e.words().some((s) => window.__e2e.inView(s) && s.textContent === 'Marta')), 'the first chapter on screen');
  assert.equal(await page.evaluate(() => document.querySelector('.running-head, #running-head')?.textContent.includes('El reloj de la montaña')), true, 'the title from its title page');

  await page.clickButton('Change');
  assert.deepEqual(await page.waitFor(sheet, { message: 'the sheet' }), {
    heading: 'This book, as HiLight read it',
    title: 'El reloj de la montaña',
    language: ['*Spanish', 'English'],
    other: 'Other…',
    hint: 'The book says English; its text is Spanish.',
    start: ['*Capítulo I', 'The first page'],
    choose: 'Choose…',
  });
  // Each change applies at once: the language, the place, the title.
  await page.clickButton('English', { within: '#book-as-read' });
  await page.waitFor(() => document.querySelector('#book-as-read .joined-row button[aria-pressed="true"]')?.textContent === 'English', { message: 'read as English' });
  await page.clickButton('Spanish', { within: '#book-as-read' });
  await page.waitFor(() => document.querySelector('#book-as-read .joined-row button[aria-pressed="true"]')?.textContent === 'Spanish', { message: 'read as Spanish again' });
  await page.clickButton('The first page', { within: '#book-as-read' });
  await page.waitFor(() => window.__e2e.words().some((s) => window.__e2e.inView(s) && s.textContent === 'NOVELA'), { message: 'the title page on screen' });
  const field = await page.evaluate(() => window.__e2e.rect(document.querySelector('#book-as-read .as-read-field')));
  await page.click(field.x, field.y);
  await page.evaluate(() => document.querySelector('#book-as-read .as-read-field').select());
  await page.session.send('Input.insertText', { text: 'Mi reloj' });
  await page.waitFor(() => document.querySelector('.running-head, #running-head')?.textContent.includes('Mi reloj'), { message: 'the new title shown' });
  await page.clickButton('Close', { within: '#book-as-read' });
  await page.waitFor(() => !document.querySelector('#book-as-read.open'), { message: 'the sheet closed' });

  // Remembered for this book: opened again, it keeps its title, its language and its place, and the slip does not show again.
  await page.reload();
  await page.waitForBook();
  assert.equal(await page.evaluate(() => document.querySelector('.running-head, #running-head')?.textContent.includes('Mi reloj')), true, 'the title kept');
  assert.ok(await page.evaluate(() => window.__e2e.words().some((s) => window.__e2e.inView(s) && s.textContent === 'NOVELA')), 'the place kept');
  await sleep(300);
  assert.equal(await page.evaluate(assumedSlip), null, 'no slip the second time');
}

/** Ane: the slip stayed over a one-page tale for good. A swipe sideways puts it away, and it goes by itself in time. */
export async function phoneAssumedSlipGoesWithASwipeOrByItself(ctx) {
  const page = await ctx.newPage({});
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.messy);
  await page.waitFor(assumedSlip, { message: 'the slip' });
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/assumed-slip.png`);
  const box = await page.evaluate(() => window.__e2e.rect(document.querySelector('.action-toast .slip-text')));
  await page.touch('touchStart', [{ x: box.x - 40, y: box.y }]);
  for (let dx = 10; dx <= 200; dx += 20) await page.touch('touchMove', [{ x: box.x - 40 + dx, y: box.y }]);
  await page.touch('touchEnd', []);
  await page.waitFor(() => document.querySelector('.action-toast') === null, { message: 'the slip swiped away' });
  assert.equal(await page.evaluate(() => document.querySelector('#book-as-read.open')), null, 'the swipe did not press Change');

  // Opened again as new, the slip shows, and goes by itself after a few seconds with nothing done.
  const fresh = await ctx.newPage({});
  await fresh.goto(ctx.appUrl);
  await fresh.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await fresh.openBook(ctx.books.messy);
  await fresh.waitFor(assumedSlip, { message: 'the slip' });
  await fresh.waitFor(() => document.querySelector('.action-toast') === null, { message: 'the slip gone by itself', timeout: 16000 });
}

export async function phoneBookAsItSaysShowsNoSlip(ctx) {
  const page = await ctx.newPage({});
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await sleep(500);
  assert.equal(await page.evaluate(assumedSlip), null, 'nothing differs from the file: no slip');
}

export async function phoneFirstJapaneseBookAsksAboutTheWordListBeforeItsFirstPage(ctx) {
  const page = await ctx.newPage({});
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.setInputFiles('input[type="file"][accept*=".epub"]', [ctx.books.japanese]);
  const asked = await page.waitFor(
    () => {
      const q = document.querySelector('.word-list-question');
      if (!q) return null;
      return {
        cover: q.querySelector('.book-cover-title')?.textContent,
        lead: q.querySelector('h2').textContent,
        why: q.querySelector('.word-list-why').textContent,
        note: q.querySelector('.word-list-note').textContent,
        buttons: [...q.querySelectorAll('button')].map((b) => b.textContent),
        words: window.__e2e.words().length,
      };
    },
    { timeout: 10_000, message: 'the word list question' },
  );
  assert.equal(asked.cover, '駅の地図');
  assert.equal(asked.lead, 'This book is in Japanese.');
  assert.match(asked.why, /^Japanese has no spaces between words\. HiLight needs a language pack \(about \d+ MB, once\) to find where each word begins and ends\.$/);
  assert.equal(asked.note, 'On an older phone, opening a long book with it can be slow.');
  assert.deepEqual(asked.buttons, ['Download and start reading', 'Start without it']);
  assert.equal(asked.words, 0, 'asked before the first page');
  await page.clickButton('Start without it', { within: '.word-list-question' });
  await page.waitForBook();
  assert.equal(await page.evaluate(() => localStorage.getItem('hilight-analysers')), JSON.stringify({ ja: 'no' }), 'the answer kept');
  assert.equal(await page.evaluate(() => document.querySelector('.modal[open]')), null, 'not asked again over the page');
  // Asked once per language.
  await page.setInputFiles('input[type="file"][accept*=".epub"]', [ctx.books.japanese]);
  await sleep(1500);
  assert.equal(await page.evaluate(() => document.querySelector('.word-list-question')), null, 'not asked a second time');
}

/** The failure screen as the reader sees it (story O4). */
const failureScreen = () => {
  const root = document.querySelector('.open-failure');
  if (!root) return null;
  return {
    heading: root.querySelector('h2').textContent,
    badge: root.querySelector('.open-failure-file i')?.textContent ?? null,
    name: root.querySelector('.open-failure-file span')?.firstChild.textContent ?? null,
    note: root.querySelector('.open-failure-file small')?.textContent ?? null,
    what: root.querySelector('p:not(.open-failure-next)').textContent,
    next: root.querySelector('.open-failure-next').textContent,
    buttons: [...root.querySelectorAll('.open-failure-actions button')].map((b) => b.textContent),
  };
};

async function openFailing(ctx, viewport, file) {
  const page = await ctx.newPage(viewport);
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.setInputFiles('input[type="file"][accept*=".epub"]', [file]);
  return { page, screen: await page.waitFor(failureScreen, { timeout: 10_000, message: 'the failure screen' }) };
}

export async function phoneEachFailureNamesItsCause(ctx) {
  const cases = [
    {
      file: ctx.books.pdf,
      heading: 'This is a PDF',
      badge: 'PDF',
      name: 'la-casa-del-rio.pdf',
      what: "HiLight reads epub books only. In a PDF the lines are fixed on the page, so HiLight can't lay the text out for your screen.",
    },
    { file: ctx.books.kindle, heading: 'This is a Kindle book', badge: 'AZW3', name: 'La casa del rio.azw3', what: 'HiLight reads epub books only. This file is an AZW3, the Kindle format.' },
    { file: ctx.books.locked, heading: 'This book is locked', badge: 'EPUB', name: 'locked.epub', note: 'Locked by the shop' },
    { file: ctx.books.pictures, heading: 'This book has no text to read', badge: 'EPUB', name: 'pictures.epub', note: '5 pictures, no text' },
  ];
  for (const expected of cases) {
    const { page, screen } = await openFailing(ctx, {}, expected.file);
    for (const key of ['heading', 'badge', 'name', 'note', 'what'].filter((k) => k in expected)) assert.equal(screen[key], expected[key], `${expected.name}: ${key}`);
    assert.deepEqual(screen.buttons, ['Choose another file', 'Back to the start page'], `${expected.name}: buttons`);
    assert.equal(await page.evaluate(() => window.__e2e.words().length), 0, `${expected.name}: no book shown`);
    await page.close();
  }
}

export async function phoneFailureGoesBackToTheStartPageOrTheOpenBook(ctx) {
  const { page } = await openFailing(ctx, {}, ctx.books.pdf);
  await page.clickButton('Back to the start page', { within: '.open-failure' });
  await page.waitFor(() => !document.querySelector('.open-failure') && document.querySelector('#upload-area:not(.hidden)'), { message: 'the start page again' });

  // Over an open book: the failure takes the page's place, and Back returns to the book where it was.
  await page.openBook(ctx.books.spanish);
  await page.setInputFiles('input[type="file"][accept*=".epub"]', [ctx.books.kindle]);
  const screen = await page.waitFor(failureScreen, { timeout: 10_000, message: 'the failure screen over the book' });
  assert.deepEqual(screen.buttons, ['Choose another file', 'Back to El reloj de la montaña']);
  await page.clickButton('Back to El reloj de la montaña', { within: '.open-failure' });
  await page.waitFor(() => !document.querySelector('.open-failure') && window.__e2e.words().some((s) => window.__e2e.inView(s) && s.textContent === 'Marta'), { message: 'the book again' });
}

export async function desktopFailureScreen(ctx) {
  const { page, screen } = await openFailing(ctx, { width: 1280, height: 800 }, ctx.books.locked);
  assert.equal(screen.heading, 'This book is locked');
  // The buttons sit at the foot of the screen, the main one first; separate buttons 8 px or more apart.
  const [main, back] = await page.evaluate(() => [...document.querySelectorAll('.open-failure-actions button')].map((b) => window.__e2e.rect(b)));
  assert.ok(back.top - (main.top + main.height) >= 8 || back.left - (main.left + main.width) >= 8, 'buttons 8 px apart');
}

/** An iPhone's Safari, or with `homeScreen` the app opened from its Home Screen (home-screen.ts reads these). */
async function asIphone(page, { homeScreen = false, script = '' } = {}) {
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });
      ${homeScreen ? "Object.defineProperty(navigator, 'standalone', { get: () => true });" : ''}
      ${script}`,
  });
}

export async function phoneSafariOffersTheHomeScreenAfterFiftyWords(ctx) {
  const page = await ctx.newPage({});
  // 49 words saved already: the next one is the fiftieth.
  await asIphone(page, { script: `try { if (localStorage.getItem('hilight-home-screen-invite') === null) localStorage.setItem('hilight-home-screen-invite', '{"saved":49,"declined":0,"next":50,"taken":false}'); } catch {}` });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  const word = await page.evaluate(() => {
    const h = window.__e2e;
    const span = h.words().find((s) => h.inView(s) && s.dataset.level === '0' && s.textContent.length > 3);
    return { ...h.rect(span), word: span.dataset.word };
  });
  await page.click(word.x, word.y);
  const slip = await page.waitFor(
    () => {
      const s = document.querySelector('.action-toast');
      return s && { message: s.querySelector('.toast-message').firstChild.textContent, detail: s.querySelector('.slip-detail').textContent, act: s.querySelector('.slip-act').textContent, close: s.querySelector('.slip-close') !== null };
    },
    { message: 'the invitation' },
  );
  assert.deepEqual(slip, { message: 'Keep HiLight on your Home Screen?', detail: 'It opens like an app and keeps your words safer.', act: 'How', close: true });

  await page.clickButton('How', { within: '.action-toast' });
  const sheet = await page.waitFor(
    () => {
      const s = document.querySelector('#home-screen-how.open');
      return s && { title: s.querySelector('h2').textContent, steps: [...s.querySelectorAll('li')].map((li) => li.textContent), button: s.querySelector('.home-screen-make').textContent };
    },
    { message: 'the How sheet' },
  );
  assert.deepEqual(sheet, {
    title: 'HiLight on your Home Screen',
    steps: ['In Safari, tap Share', 'Choose Add to Home Screen', 'Open it there, and bring your words with the file HiLight makes now'],
    button: 'Make the file for my words',
  });
  assert.equal(await page.evaluate(() => document.querySelector('.action-toast')), null, 'the slip gave way to the sheet');
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('#home-screen-how.open'), { message: 'the sheet closed' });
}

export async function phoneHomeScreenAppWelcomesWithTheFileFromSafari(ctx) {
  const page = await ctx.newPage({});
  await asIphone(page, { homeScreen: true });
  await page.goto(ctx.appUrl);
  const welcome = await page.waitFor(
    () => {
      const w = document.querySelector('.home-screen-welcome');
      return w && { title: w.querySelector('h2').textContent, buttons: [...w.querySelectorAll('button')].map((b) => b.textContent), start: !document.querySelector('#upload-area.hidden') };
    },
    { message: 'the welcome' },
  );
  assert.deepEqual(welcome, { title: 'Welcome to HiLight on your Home Screen', buttons: ['Open the file from Safari', 'Go to the start page'], start: false });
  await page.clickButton('Go to the start page');
  await page.waitFor(() => !document.querySelector('.home-screen-welcome') && document.querySelector('#upload-area:not(.hidden)'), { message: 'the start page' });
}

/**
 * A book kept from the last visit opens without the page jumping (thread "Speed up opening long chapters", 6 Dec):
 * the footline took its height only once the book arrived, and pushed the title and steps up by 26 px (the footline's
 * 52 px). Every layout shift while the page loads is watched; none may move anything up or down.
 */
export async function phoneStoredBookOpensWithoutThePageJumping(ctx) {
  const page = await ctx.newPage({});
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await sleep(2500);
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `window.__shifts = [];
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          for (const s of entry.sources) window.__shifts.push({ node: String(s.node?.id || s.node?.className || s.node?.nodeName), moved: Math.round(s.currentRect.y - s.previousRect.y), grew: Math.round(s.currentRect.height - s.previousRect.height) });
        }
      }).observe({ type: 'layout-shift', buffered: true });`,
  });
  await page.reload();
  await page.waitFor(() => window.__e2e.words().length > 0 && !window.__e2e.busy(), { timeout: 15_000, message: 'the stored book shown' });
  await sleep(1000);
  const shifts = await page.evaluate(() => window.__shifts);
  const jumps = shifts.filter((s) => Math.abs(s.moved) > 2 || Math.abs(s.grew) > 2);
  assert.deepEqual(jumps, [], `nothing moved up or down while the book opened: ${JSON.stringify(shifts)}`);
}
