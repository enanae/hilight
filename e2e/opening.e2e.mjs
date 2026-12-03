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
  await page.setInputFiles('input[type="file"][accept*=".epub"]', [`${process.cwd()}/public/starters/es.epub`]);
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
    dismiss: false,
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
  await page.clickButton('Done', { within: '#book-as-read' });
  await page.waitFor(() => !document.querySelector('#book-as-read.open'), { message: 'the sheet closed' });

  // Remembered for this book: opened again, it keeps its title, its language and its place, and the slip does not show again.
  await page.reload();
  await page.waitForBook();
  assert.equal(await page.evaluate(() => document.querySelector('.running-head, #running-head')?.textContent.includes('Mi reloj')), true, 'the title kept');
  assert.ok(await page.evaluate(() => window.__e2e.words().some((s) => window.__e2e.inView(s) && s.textContent === 'NOVELA')), 'the place kept');
  await sleep(300);
  assert.equal(await page.evaluate(assumedSlip), null, 'no slip the second time');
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
  assert.match(asked.why, /^Japanese has no spaces between words\. HiLight needs a word list \(about \d+ MB, once\) to find where each word begins and ends\.$/);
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
