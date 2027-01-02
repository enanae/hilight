/**
 * Where functions sit: the toolbar's Text sheet (Aa), the bottom bar's counts
 * and position as buttons, and the start screen's links to Vocabulary and
 * Practice without a book.
 */
import assert from 'node:assert/strict';

async function spanishBook(ctx, size = {}) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  return page;
}

/** The book text's size in px, from a word on screen. */
const textSize = (page) =>
  page.evaluate(() => {
    const h = window.__e2e;
    const word = h.words().find((s) => h.inView(s));
    return Number.parseFloat(getComputedStyle(word).fontSize);
  });

/** Whether the page shows through above the sheet: the element at a point in the text's upper part is inside the reader. */
const pageVisibleAbove = (page) =>
  page.evaluate(() => {
    const scroller = window.__e2e.scroller().getBoundingClientRect();
    const sheet = document.querySelector('#text-sheet').getBoundingClientRect();
    const footline = document.querySelector('#footline').getBoundingClientRect();
    // Left of the desktop card, and above the phone sheet.
    const x = scroller.left + 60;
    const y = scroller.top + 40;
    const at = document.elementFromPoint(x, y);
    return { inReader: at !== null && document.querySelector('#reader-content-area').contains(at), sheetTop: sheet.top, sheetBottom: sheet.bottom, scrollerTop: scroller.top, footlineTop: footline.top, height: innerHeight };
  });

export async function textSheetChangesTheTextSizeWithThePageVisible(ctx) {
  for (const size of [{}, { width: 1280, height: 800, mobile: false }]) {
    const page = await spanishBook(ctx, size);
    const phone = page.mobile;
    const before = await textSize(page);
    await page.openPlace('Text');
    await page.waitFor(() => document.querySelector('#text-sheet.open'), { message: 'the Text sheet open' });
    assert.equal(await page.evaluate(() => document.querySelector('#btn-desk').getAttribute('aria-label')), 'Close', 'the footline closes the sheet');
    const shown = await pageVisibleAbove(page);
    assert.ok(shown.inReader, `${phone ? 'phone' : 'desktop'}: the page shows above the sheet, with no backdrop over it`);
    // Settings' own Page controls (DD3) make the sheet a little taller than half the screen; the top of the page stays in view.
    // Round E: on a phone the sheet covers the footline and ends in its own Close row at the screen's foot.
    if (phone) assert.ok(Math.abs(shown.sheetBottom - shown.height) <= 1 && shown.sheetTop > shown.height / 3, `phone: a sheet over the footline, in the lower part (${JSON.stringify(shown)})`);
    else assert.ok(shown.sheetTop > shown.height / 3 && shown.height - shown.sheetBottom < 80, `desktop: a small card just above the footline (${JSON.stringify(shown)})`);

    await page.clickButton('Larger text', { within: '#text-sheet' });
    await page.clickButton('Larger text', { within: '#text-sheet' });
    const after = await page.waitFor((b) => {
      const h = window.__e2e;
      const word = h.words().find((s) => h.inView(s));
      const px = Number.parseFloat(getComputedStyle(word).fontSize);
      return px > b ? px : null;
    }, { message: 'the text grew behind the sheet' }, before);
    assert.ok(after >= before + 2 - 0.01, `two steps larger: ${before} → ${after}`);
    assert.ok(await page.evaluate(() => document.querySelector('#text-sheet.open') !== null), 'the sheet stays open while changing');

    await page.key('Escape');
    await page.waitFor(() => !document.querySelector('#text-sheet.open'), { message: 'Escape closed the sheet' });
    // The size is the one Settings shows.
    assert.equal(await page.evaluate(() => localStorage.getItem('hilight-text-size')), '22');
  }
}

export async function theStartScreenOpensVocabularyAndPracticeWithoutABook(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  // A saved word, so that practice has something to offer.
  // The language being learned is its own setting since the start page's "I am learning" was kept apart from the
  // open book's language (7170b3d); the first load already wrote it, so both are set.
  await page.evaluate(() => {
    localStorage.setItem('hilight-lang', 'es');
    localStorage.setItem('hilight-learning', 'es');
  });
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen again' });

  // The links are at the foot of the start screen, below the first screen.
  const showLinks = () => page.evaluate(() => document.querySelector('.start-links').scrollIntoView({ block: 'center' }));
  await showLinks();
  await page.clickButton('Vocabulary', { within: '.start-links' });
  const panel = await page.waitFor(() => {
    const p = document.querySelector('#vocab-panel.open');
    if (!p) return null;
    const r = p.getBoundingClientRect();
    const orders = [...p.querySelectorAll('.vt-orders button')].map((b) => b.textContent);
    // Until its code has come, a frame with a Close of its own stands there, and a press as the two change places is lost.
    if (orders.length === 0) return null;
    return { visible: r.width > 0 && r.left < innerWidth && r.right > 0, inBook: orders.includes('Most frequent'), markKnown: p.querySelector('.vocab-mark-page-btn') !== null };
  }, { message: 'the vocabulary panel open on the start screen' });
  assert.ok(panel.visible, 'the panel is on screen');
  assert.equal(panel.inBook, false, 'no Most frequent without a book (VT12)');
  assert.equal(panel.markKnown, false, 'no Mark known without a book');
  // Still sliding in, the button would be elsewhere by the time it is pressed.
  await page.settled();
  await page.clickButton('Close vocabulary', { within: '#vocab-panel' });
  await page.waitFor(() => !document.querySelector('#vocab-panel.open'), { message: 'the panel closed' });

  await showLinks();
  await page.clickButton('Practice', { within: '.start-links' });
  // Until the saved words are read it says "Loading…".
  const saysWhatToPractise = () => /Spanish words you mark will show up here|due/.test(document.querySelector('dialog[open]')?.textContent ?? '');
  await page.waitFor(saysWhatToPractise, { message: 'Practice open, about the stored language' });
}
