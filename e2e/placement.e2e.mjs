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
    // Left of the desktop card, and above the phone sheet.
    const x = scroller.left + 60;
    const y = scroller.top + 40;
    const at = document.elementFromPoint(x, y);
    return { inReader: at !== null && document.querySelector('#reader-content-area').contains(at), sheetTop: sheet.top, sheetBottom: sheet.bottom, scrollerTop: scroller.top, height: innerHeight };
  });

export async function textSheetChangesTheTextSizeWithThePageVisible(ctx) {
  for (const size of [{}, { width: 1280, height: 800, mobile: false }]) {
    const page = await spanishBook(ctx, size);
    const phone = page.mobile;
    const before = await textSize(page);
    await page.clickButton('Text', { within: '.reader-toolbar' });
    await page.waitFor(() => document.querySelector('#text-sheet.open'), { message: 'the Text sheet open' });
    assert.equal(await page.evaluate(() => document.querySelector('#btn-text').getAttribute('aria-expanded')), 'true');
    const shown = await pageVisibleAbove(page);
    assert.ok(shown.inReader, `${phone ? 'phone' : 'desktop'}: the page shows above the sheet, with no backdrop over it`);
    if (phone) assert.ok(Math.abs(shown.sheetBottom - shown.height) < 1 && shown.sheetTop > shown.height / 2, `phone: a sheet at the bottom, in the lower half (${JSON.stringify(shown)})`);
    else assert.ok(shown.sheetTop < 120 && shown.sheetBottom < shown.height * 0.7, `desktop: a small card under the button (${JSON.stringify(shown)})`);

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
    assert.equal(await page.evaluate(() => localStorage.getItem('hilight-text-size')), '20');
  }
}

export async function aCountOpensTheVocabularyPanelFiltered(ctx) {
  const page = await spanishBook(ctx);
  // A word set to learning, so that the Learning filter lists something.
  const word = await page.wordRect('casa', 0, { scroll: true });
  await page.click(word.x, word.y);
  await page.waitFor(() => window.__e2e.levelsOf('casa').every((l) => l === '1'), { message: '"casa" learning' });

  const count = await page.evaluate(() => {
    const b = document.querySelector('#bottom-bar .stat-btn[data-level="1"]');
    const r = b.getBoundingClientRect();
    const bar = document.querySelector('#bottom-bar').getBoundingClientRect();
    // The touch area: from 1 px above the bar's lower edge up 44 px, at the count's middle.
    const top = document.elementFromPoint(r.left + r.width / 2, bar.bottom - 43);
    const bottom = document.elementFromPoint(r.left + r.width / 2, bar.bottom - 1);
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, barHeight: bar.height, topHit: top === b, bottomHit: bottom === b };
  });
  assert.ok(count.topHit && count.bottomHit, `the count answers a finger over 44 px (${JSON.stringify(count)})`);
  assert.ok(count.barHeight < 44, `the bar stays lower than that (${count.barHeight})`);
  await page.click(count.x, count.y);
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'the vocabulary panel open' });
  const filter = await page.waitFor(() => {
    const pressed = document.querySelector('#vocab-panel .vb-band-key[aria-pressed="true"]');
    const words = [...document.querySelectorAll('#vocab-panel .vb-row-word')].map((w) => w.textContent);
    return pressed && words.length > 0 ? { pressed: pressed.textContent, words } : null;
  }, { message: 'the Learning filter on, with words listed' });
  assert.match(filter.pressed, /Learning$/);
  assert.deepEqual(filter.words, ['casa']);
}

export async function thePositionOpensContents(ctx) {
  const page = await spanishBook(ctx);
  await page.evaluate(() => document.querySelector('#bottom-bar .bottom-bar-position').scrollIntoView());
  const position = await page.evaluate(() => window.__e2e.rect(document.querySelector('#bottom-bar .bottom-bar-position')));
  await page.click(position.x, position.y);
  await page.waitFor(() => document.querySelector('#toc-panel.open .toc-link'), { message: 'Contents open' });
  assert.equal(await page.evaluate(() => document.querySelector('#bottom-bar .bottom-bar-position').getAttribute('aria-expanded')), 'true');
}

export async function theStartScreenOpensVocabularyAndPracticeWithoutABook(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  // A saved word, so that practice has something to offer.
  await page.evaluate(() => localStorage.setItem('hilight-lang', 'es'));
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
    const scope = p.querySelector('select[aria-label="Show"]');
    return { visible: r.width > 0 && r.left < innerWidth && r.right > 0, inBook: [...(scope?.options ?? [])].some((o) => o.value === 'book'), markKnown: p.querySelector('.vocab-mark-page-btn') !== null };
  }, { message: 'the vocabulary panel open on the start screen' });
  assert.ok(panel.visible, 'the panel is on screen');
  assert.equal(panel.inBook, false, 'no "Words in this book" without a book');
  assert.equal(panel.markKnown, false, 'no Mark known without a book');
  await page.clickButton('Close vocabulary', { within: '#vocab-panel' });
  await page.waitFor(() => !document.querySelector('#vocab-panel.open'), { message: 'the panel closed' });

  await showLinks();
  await page.clickButton('Practice', { within: '.start-links' });
  const dialog = await page.waitFor(() => document.querySelector('dialog[open]')?.textContent ?? null, { message: 'the practice dialog' });
  assert.match(dialog, /No saved words yet in Spanish|due/, `practice opens with the stored language: "${dialog.slice(0, 80)}"`);
}
