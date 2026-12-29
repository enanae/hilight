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
    steps: ['done:Book opened', 'now:Finding where the story starts', 'todo:Showing your marks'],
  });
  await page.waitForBook();
}

/** The slip's two lines, or null when no slip with Change is shown. */
/** What was guessed about the book: a line in the book, above its first chapter, with Change (round A, MA5). */
const assumedSlip = () => {
  const line = window.__e2e.root().querySelector('.hl-chapter-start-row')?.shadowRoot?.querySelector('.hl-assumed-line');
  if (!line || line.closest('[hidden]') || line.getBoundingClientRect().height === 0) return null;
  return {
    message: line.querySelector('.hl-assumed-text').firstChild.textContent.trim(),
    detail: line.querySelector('.hl-assumed-detail')?.textContent.trim() ?? null,
    change: line.querySelector('.hl-assumed-change')?.textContent ?? null,
  };
};

/** The sheet "Book details", as the reader sees it. */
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
  assert.deepEqual(await page.waitFor(assumedSlip, { message: 'the line in the book' }), {
    message: 'Opened the book in Spanish at Capítulo I.',
    detail: 'Skipped the 2 pages before it. The file is marked as English, but the text looks like Spanish.',
    change: 'Change',
  });
  assert.equal(await page.evaluate(() => document.querySelector('.action-toast')), null, 'nothing over the page');
  assert.ok(await page.evaluate(() => window.__e2e.words().some((s) => window.__e2e.inView(s) && s.textContent === 'Marta')), 'the first chapter on screen');
  assert.equal(await page.evaluate(() => document.querySelector('#book-title')?.textContent.includes('El reloj de la montaña')), true, 'the title from its title page');

  const change = await page.evaluate(() => window.__e2e.rect(window.__e2e.root().querySelector('.hl-chapter-start-row')?.shadowRoot?.querySelector('.hl-assumed-change')));
  await page.click(change.x, change.y);
  assert.deepEqual(await page.waitFor(sheet, { message: 'the sheet' }), {
    heading: 'Book details',
    title: 'El reloj de la montaña',
    language: ['*Spanish', 'English'],
    other: 'Other…',
    hint: 'The file is marked as English, but the text looks like Spanish.',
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
  await page.waitFor(() => document.querySelector('#book-title')?.textContent.includes('Mi reloj'), { message: 'the new title shown' });
  await page.clickButton('Close', { within: '#book-as-read' });
  await page.waitFor(() => !document.querySelector('#book-as-read.open'), { message: 'the sheet closed' });

  // Remembered for this book: opened again, it keeps its title, its language and its place, and the slip does not show again.
  await page.reload();
  await page.waitForBook();
  assert.equal(await page.evaluate(() => document.querySelector('#book-title')?.textContent.includes('Mi reloj')), true, 'the title kept');
  assert.ok(await page.evaluate(() => window.__e2e.words().some((s) => window.__e2e.inView(s) && s.textContent === 'NOVELA')), 'the place kept');
  await page.settled({ atLeast: 300 });
  assert.equal(await page.evaluate(assumedSlip), null, 'no line the second time');
}

/**
 * Ane: the slip stayed over a one-page tale for good. Since round A (MA5) it is a line in the book instead: it scrolls
 * away with the page, nothing lies over the text, and it does not show once Change was used.
 */
export async function phoneAssumedLineScrollsWithThePage(ctx) {
  const page = await ctx.newPage({});
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.messy);
  await page.waitFor(assumedSlip, { message: 'the line in the book' });
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/assumed-line.png`);
  // Under the chapter's heading, as drawn (study 2D).
  const above = await page.evaluate(() => {
    const row = window.__e2e.root().querySelector('.hl-chapter-start-row');
    const before = row.previousElementSibling;
    return before ? (before.matches('h1, h2, h3, h4, h5, h6') ? before.textContent.trim() : before.querySelector('h1, h2, h3, h4, h5, h6')?.textContent.trim() ?? before.tagName) : null;
  });
  assert.match(above ?? '', /Capítulo I/i, `under the heading (${above})`);
  const before = await page.evaluate(() => window.__e2e.root().querySelector('.hl-chapter-start-row')?.shadowRoot?.querySelector('.hl-assumed-line').getBoundingClientRect().top);
  await page.evaluate(() => window.__e2e.scroller().scrollBy(0, 120));
  await page.settled({ atLeast: 300 });
  const after = await page.evaluate(() => window.__e2e.root().querySelector('.hl-chapter-start-row')?.shadowRoot?.querySelector('.hl-assumed-line').getBoundingClientRect().top);
  assert.ok(after < before - 50, `the line moves with the text (${before} → ${after})`);
  assert.equal(await page.evaluate(() => document.querySelector('.action-toast')), null, 'no slip over the page');
}

export async function phoneBookAsItSaysShowsNoSlip(ctx) {
  const page = await ctx.newPage({});
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.settled({ atLeast: 500 });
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
  assert.match(asked.why, /^Japanese has no spaces between words\. HiLight uses a language pack \(a one-time download of about \d+ MB\) to find where each word begins and ends\.$/);
  assert.match(asked.note, /^With the language pack, opening a long book may take longer on an older (phone|tablet|iPhone|iPad|computer)\.$/);
  assert.deepEqual(asked.buttons, ['Download and start reading', 'Start without it']);
  assert.equal(asked.words, 0, 'asked before the first page');
  await page.clickButton('Start without it', { within: '.word-list-question' });
  await page.waitForBook();
  assert.equal(await page.evaluate(() => localStorage.getItem('hilight-analysers')), JSON.stringify({ ja: 'no' }), 'the answer kept');
  assert.equal(await page.evaluate(() => document.querySelector('.modal[open]')), null, 'not asked again over the page');
  // Asked once per language.
  await page.setInputFiles('input[type="file"][accept*=".epub"]', [ctx.books.japanese]);
  await page.settled({ atLeast: 1500 });
  assert.equal(await page.evaluate(() => document.querySelector('.word-list-question')), null, 'not asked a second time');
}

/** Over a book already open, the question's frame names the Japanese book, not the one under it (guidelines audit, 8 Dec). */
export async function phoneWordListQuestionOverAnotherBookNamesTheBookBeingOpened(ctx) {
  const page = await ctx.newPage({});
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.settled({ atLeast: 500 });
  const before = await page.evaluate(() => document.querySelector('#book-title').textContent);
  await page.setInputFiles('input[type="file"][accept*=".epub"]', [ctx.books.japanese]);
  await page.waitFor(() => document.querySelector('.word-list-question'), { timeout: 10_000, message: 'the word list question' });
  const frame = await page.evaluate(() => ({
    head: document.querySelector('#book-title').textContent,
    place: document.querySelector('#footline .footline-place')?.textContent ?? '',
  }));
  assert.notEqual(frame.head, before, 'not the book under the question');
  assert.equal(frame.head, '駅の地図', 'the running head names the book being opened');
  assert.equal(frame.place, '', "the bottom bar shows no place or pages left of the book under it");
}

/** Ane, 29 Dec 2026: the question stood as a white strip on the French page, whose lines were cut off at both its sides. */
export async function laptopWordListQuestionCoversTheBookUnderIt(ctx) {
  const page = await ctx.newPage({ width: 1440, height: 900, mobile: false });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.settled({ atLeast: 500 });
  const bookWords = await page.evaluate(() => window.__e2e.words().length);
  assert.ok(bookWords > 20, `a book is open (${bookWords} words)`);
  await page.setInputFiles('input[type="file"][accept*=".epub"]', [ctx.books.japanese]);
  await page.waitFor(() => document.querySelector('.word-list-question'), { timeout: 10_000, message: 'the word list question' });
  await page.settled({ atLeast: 400 });
  const seen = await page.evaluate(() => {
    const reading = document.querySelector('.epub-viewer').getBoundingClientRect();
    const question = document.querySelector('.word-list-question').getBoundingClientRect();
    return { covers: ['left', 'top', 'right', 'bottom'].map((side) => Math.round(question[side] - reading[side])), waiting: document.querySelector('.footline-wait')?.textContent ?? null };
  });
  assert.deepEqual(seen.covers, [0, 0, 0, 0], 'the question covers the whole page, so that the other book is out of sight');
  assert.equal(seen.waiting, null, 'nothing says that HiLight is working while it waits for an answer');

  // The book asked about is the one opened now: the book before it does not come back while the language pack is fetched.
  await page.holdRequests('/sudachi/');
  await page.clickButton('Download and start reading', { within: '.word-list-question' });
  await page.waitFor(() => document.querySelector('.hl-loading-overlay.first:not(.lifting) .hl-opening-steps'), { message: 'the loading page once answered' });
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
    buttons: [...root.querySelectorAll('.open-failure-actions button')].map((b) => b.getAttribute('aria-label') ?? b.textContent),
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
    { file: ctx.books.scannedPdf, heading: 'This PDF has no text to read', badge: 'PDF', name: 'escaneado.pdf' },
    { file: ctx.books.kindle, heading: 'This book is locked', badge: 'AZW3', name: 'La casa del rio.azw3', note: 'Copy-protected (DRM)' },
    { file: ctx.books.locked, heading: 'This book is locked', badge: 'EPUB', name: 'locked.epub', note: 'Copy-protected (DRM)' },
    { file: ctx.books.pictures, heading: 'This book has no text to read', badge: 'EPUB', name: 'pictures.epub', note: '5 pictures, no text' },
  ];
  for (const expected of cases) {
    const { page, screen } = await openFailing(ctx, {}, expected.file);
    for (const key of ['heading', 'badge', 'name', 'note', 'what'].filter((k) => k in expected)) assert.equal(screen[key], expected[key], `${expected.name}: ${key}`);
    assert.deepEqual(screen.buttons, ['Choose another file', 'Back to Home'], `${expected.name}: buttons`);
    assert.equal(await page.evaluate(() => window.__e2e.words().length), 0, `${expected.name}: no book shown`);
    await page.close();
  }
}

export async function phoneFailureGoesBackToTheStartPageOrTheOpenBook(ctx) {
  const { page } = await openFailing(ctx, {}, ctx.books.scannedPdf);
  await page.clickButton('Back to Home', { within: '.open-failure' });
  await page.waitFor(() => !document.querySelector('.open-failure') && document.querySelector('#upload-area:not(.hidden)'), { message: 'the start page again' });

  // Over an open book: the failure takes the page's place, and Back returns to the book where it was.
  await page.openBook(ctx.books.spanish);
  await page.setInputFiles('input[type="file"][accept*=".epub"]', [ctx.books.kindle]);
  const screen = await page.waitFor(failureScreen, { timeout: 10_000, message: 'the failure screen over the book' });
  assert.deepEqual(screen.buttons, ['Choose another file', 'Back to El reloj de la montaña']);
  await page.clickButton('Back to El reloj de la montaña', { within: '.open-failure' });
  await page.waitFor(() => !document.querySelector('.open-failure') && window.__e2e.words().some((s) => window.__e2e.inView(s) && s.textContent === 'Marta'), { message: 'the book again' });
}

/** A PDF opens as a book (pilot, 14 Dec): its text in paragraphs, a word broken at a line's end mended, its chapters. */
export async function phoneOpensAPdf(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.setInputFiles('input[type="file"][accept*=".epub"]', [ctx.books.pdf]);
  await page.waitFor(() => window.__e2e.words().some((s) => s.textContent === 'Marta'), { timeout: 20_000, message: 'the PDF open as a book' });
  const words = await page.evaluate(() => window.__e2e.words().map((s) => s.textContent));
  assert.ok(words.includes('tranquila'), 'tran- + quila read as one word');
  assert.ok(!words.includes('tran'), 'no half word');
  // The running head (the book's name) and the page numbers are not part of the text.
  assert.equal(words.filter((w) => w === 'casa').length, 1, 'the running head left out');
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

/** The Spanish book at its first chapter's end in an iPhone's Safari, just after the reader saved a fiftieth word. */
async function atAChapterEndAfterFiftyWords(ctx) {
  const page = await ctx.newPage({});
  // 49 words saved already: the next one is the fiftieth.
  await asIphone(page, { script: `try { if (localStorage.getItem('hilight-home-screen-invite') === null) localStorage.setItem('hilight-home-screen-invite', '{"saved":49,"declined":0,"next":50,"taken":false}'); } catch {}` });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  // Asked about Spanish's offline translation already: the word's lookup would ask for it at the same chapter end.
  await page.evaluate(() => localStorage.setItem('hilight-translation-invite', '["es"]'));
  await page.openBook(ctx.books.spanish);
  const word = await page.evaluate(() => {
    const h = window.__e2e;
    const span = h.words().find((s) => h.inView(s) && s.dataset.level === '0' && s.textContent.length > 3);
    return { text: span.textContent, nth: h.words(span.textContent).indexOf(span) };
  });
  await page.markWord(word.text, 'Learning', { nth: word.nth });
  // Round A (MA6): nothing over the page as the word is saved; the invitation waits for the chapter end, as a card.
  await page.settled({ atLeast: 500 });
  assert.equal(await page.evaluate(() => document.querySelector('.action-toast')), null, 'no slip over the page');
  await page.key('Escape');
  await page.evaluate(() => window.__e2e.scroller().scrollTo(0, window.__e2e.scroller().scrollHeight));
  return page;
}

export async function phoneSafariOffersTheHomeScreenAfterFiftyWords(ctx) {
  const page = await atAChapterEndAfterFiftyWords(ctx);
  const card = await page.waitFor(
    () => {
      const c = window.__e2e.root().querySelector('.hl-request');
      return c && window.__e2e.inView(c) && { message: c.querySelector('.hl-request-text').textContent, detail: c.querySelector('.hl-end-legend')?.textContent, buttons: [...c.querySelectorAll('button')].map((b) => b.textContent) };
    },
    { message: 'the invitation at the chapter end' },
  );
  assert.deepEqual(card, { message: 'Add HiLight to your Home Screen?', detail: 'It opens like an app and keeps your words safer.', buttons: ['Show me how', 'Not now'] });
  const how = await page.evaluate(() => window.__e2e.rect(window.__e2e.root().querySelector('.hl-request button')));
  await page.click(how.x, how.y);
  const sheet = await page.waitFor(
    () => {
      const s = document.querySelector('#home-screen-how.open');
      return s && { title: s.querySelector('h2').textContent, steps: [...s.querySelectorAll('li')].map((li) => li.textContent), button: s.querySelector('.home-screen-make').textContent };
    },
    { message: 'the How sheet' },
  );
  assert.deepEqual(sheet, {
    title: 'HiLight on your Home Screen',
    steps: ['In Safari, tap Share', 'Choose Add to Home Screen', 'Open HiLight from your Home Screen, and restore your words from the backup file you make with the button below'],
    button: 'Back up now',
  });
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('#home-screen-how.open'), { message: 'the sheet closed' });
  assert.equal(await page.evaluate(() => window.__e2e.root().querySelector('.hl-request-done')), null, 'no empty place is left where the invitation was');
}

/** A reader marked the rest of a chapter, answered the invitation under it, and found the Undo gone (27 Dec 2026). */
export async function phoneUndoStaysWhileTheHomeScreenInvitationIsAnswered(ctx) {
  const page = await atAChapterEndAfterFiftyWords(ctx);
  const press = async (selector, name) => {
    await page.waitFor((css, label) => [...window.__e2e.root().querySelectorAll(css)].some((b) => b.textContent.trim().startsWith(label)), { message: `the button ${name || selector}` }, selector, name);
    // The app takes no second press on new buttons within this moment (press-guard.ts), nor counts a press so soon as a step.
    await page.settled({ atLeast: 700 });
    const at = await page.evaluate((css, label) => {
      const button = [...window.__e2e.root().querySelectorAll(css)].find((b) => b.textContent.trim().startsWith(label));
      button.scrollIntoView({ block: 'center' });
      return window.__e2e.rect(button);
    }, selector, name);
    await page.click(at.x, at.y);
  };
  await press('.hl-mark-rest button', 'Mark them');
  await press('.hl-mark-rest-yes', '');
  const undoes = () => page.evaluate(() => window.__e2e.root().querySelector('.hl-mark-rest-undo')?.textContent.trim() ?? null);
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-mark-rest-undo'), { message: 'Undo after marking the rest' });
  const undo = await undoes();
  await press('.hl-request button', 'Show me how');
  await page.waitFor(() => document.querySelector('#home-screen-how.open'), { message: 'the How sheet' });
  await page.settled({ atLeast: 700 });
  await page.clickButton('Close');
  await page.waitFor(() => !document.querySelector('#home-screen-how.open'), { message: 'the sheet closed' });
  assert.equal(await undoes(), undo, 'the Undo is still there');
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
  assert.deepEqual(welcome, { title: 'Welcome to HiLight on your Home Screen', buttons: ['Copy', 'Choose the backup file', 'Start fresh'], start: false });
  await page.clickButton('Start fresh');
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
  await page.settled({ atLeast: 2500 });
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `window.__shifts = [];
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          for (const s of entry.sources) window.__shifts.push({ node: String(s.node?.id || s.node?.className || s.node?.nodeName), moved: Math.round(s.currentRect.y - s.previousRect.y), grew: Math.round(s.currentRect.height - s.previousRect.height) });
        }
      }).observe({ type: 'layout-shift', buffered: true });`,
  });
  // A phone 4x slower: the book's face (Literata) then arrives after the first frames, as on a busy phone, and its swap
  // moved the start page's "Hi" up 6 px until its stand-in took its line heights (literata-fallback.css, 15 Dec).
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.reload();
  await page.waitFor(() => window.__e2e.words().length > 0 && !window.__e2e.busy(), { timeout: 30_000, message: 'the stored book shown' });
  await page.settled({ atLeast: 1000 });
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const shifts = await page.evaluate(() => window.__shifts);
  const jumps = shifts.filter((s) => Math.abs(s.moved) > 2 || Math.abs(s.grew) > 2);
  assert.deepEqual(jumps, [], `nothing moved up or down while the book opened: ${JSON.stringify(shifts)}`);
}

/** The start page, learning Spanish, before any book was opened: the language's lists are not on the device yet. */
async function beforeTheFirstSpanishBook(ctx) {
  const page = await ctx.newPage({});
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('.start-language .ink-pill'), { message: 'the start page' });
  await page.choose('Language you are learning', 'es', { within: '.start-language' });
  return page;
}

/** The files of the app named after the language: its lists, one of which is the grammar words. */
const SPANISH_LISTS = '/assets/es-';

/**
 * On a connection that stopped answering, a book opened from the device stayed on its opening page for good: it waited
 * without a limit for the language's grammar words, 7 kB that are fetched when its first book opens (25 Dec 2026).
 */
export async function phoneABookOpensThoughItsWordListsDoNotCome(ctx) {
  const page = await beforeTheFirstSpanishBook(ctx);
  const release = page.holdRequests(SPANISH_LISTS);
  await page.clickButton('Start with a free book', { within: '#upload-area' });
  await page.waitFor(() => window.__e2e.words().length > 0, { timeout: 10_000, message: 'the book, without the lists' });
  release();
  await page.waitForBook();
}

export async function phoneTheWordListsAreFetchedWhileTheFreeBookIs(ctx) {
  const page = await beforeTheFirstSpanishBook(ctx);
  const release = page.holdRequests('/starters/es.epub');
  await page.clickButton('Start with a free book', { within: '#upload-area' });
  for (let i = 0; i < 100 && !page.requests.some((url) => url.includes(SPANISH_LISTS)); i++) await sleep(50);
  assert.ok(page.requests.some((url) => url.includes(SPANISH_LISTS)), 'the lists are asked for before the book has come');
  release();
  await page.waitForBook();
}
