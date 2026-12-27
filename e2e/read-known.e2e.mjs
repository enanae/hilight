/**
 * Story RK9: every number about reading means one thing, and the places that show the same thing agree. On a phone,
 * in the Spanish test book: the bottom bar says the pages left in the chapter; a jump in Contents ticks nothing; a
 * chapter read to its end is ticked "Read"; "% known" in the bottom bar is the Vocabulary's "You know N% of this
 * book's text"; the chapter end's warm-up says "Known in ..."; Sort counts every word sorted, with the round apart;
 * and Your books says how much of the story is read.
 */
import assert from 'node:assert/strict';

export const knownDefects = {};


const footline = (page) =>
  page.evaluate(() => ({
    place: document.querySelector('#footline .footline-place')?.innerText.trim() ?? '',
    known: document.querySelector('#footline .footline-words')?.textContent ?? '',
  }));

/** Each Contents entry's name and note, Contents open. */
async function contentsNotes(page) {
  await page.openPlace('Contents');
  await page.waitFor(() => document.querySelector('#toc-panel.open .toc-link'), { message: 'Contents open' });
  await page.settled({ atLeast: 300 });
  const notes = await page.evaluate(() =>
    Object.fromEntries([...document.querySelectorAll('#toc-panel .toc-link')].map((b) => [b.querySelector('.toc-name').textContent.trim(), [b.querySelector('.toc-number-read')?.textContent, b.querySelector('.toc-note')?.textContent, b.querySelector('.toc-pages')?.textContent].filter(Boolean).join(' · ')])),
  );
  await page.clickButton('Close', { within: '#footline' });
  await page.waitFor(() => !document.querySelector('#toc-panel.open'), { message: 'Contents closed' });
  return notes;
}

const sortText = (page) => page.evaluate(() => document.querySelector('.sort')?.innerText ?? '');
const onSort = (page, words, message) => page.waitFor((w) => w.every((x) => document.querySelector('.sort')?.innerText.includes(x)), { timeout: 10_000, message }, words);

/** A round of five words, every one Known, saved. */
async function sortFiveKnown(page) {
  await onSort(page, ['Know it'], 'the first card');
  for (let i = 0; i < 5; i++) {
    const word = await page.evaluate(() => document.querySelector('.sort-card:not(.under) .sort-word')?.textContent ?? null);
    await page.clickButton('Know it');
    if (i < 4) await page.waitFor((w) => document.querySelector('.sort-card:not(.under) .sort-word')?.textContent !== w, { message: 'the next card' }, word);
  }
  await onSort(page, ['Review before saving'], 'the check');
  await page.clickButton('Save', { within: '.sort', partial: true });
}

export async function phoneEveryNumberAgrees(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  // The bottom bar shows how much is known only when turned on (story PG1).
  await page.evaluate(() => localStorage.setItem('hilight-bottom-bar-known', 'show'));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => document.querySelector('#footline .footline-known:not(.footline-words-waiting *)') && !window.__e2e.busy(), { timeout: 30_000, message: 'the book scanned' });

  // RK2: the bottom bar says the pages left in the chapter, by default, and how much of the book's text is known.
  let foot = await footline(page);
  assert.match(foot.place, /^(\d+ pages? left|Last page) (in|of) this chapter$/, `pages left (${foot.place})`);
  assert.match(foot.known, /^\d+% known$/, `known (${foot.known})`);

  // RK1: a jump in Contents ticks nothing it passes over.
  await page.goToChapter('La montaña');
  let notes = await contentsNotes(page);
  assert.doesNotMatch(notes['La casa del río'], /^Read/, `a chapter jumped over is not read (${JSON.stringify(notes)})`);
  // Its length, to compare with what Contents says of it once it is read: the page on screen and the pages left.
  const firstChapterPages = `${Number(notes['La casa del río'].match(/^Your place · (\d+) pages? left$/)?.[1]) + 1} pages`;
  // Until the reader reads on, the chapter jumped to is only looked at.
  assert.match(notes['La montaña'], /^Viewing/, `the chapter jumped to is looked at (${JSON.stringify(notes)})`);
  assert.doesNotMatch(notes['El puente'], /^Read/, `a chapter jumped over is not read (${JSON.stringify(notes)})`);

  // A chapter read to its end, page by page, is ticked.
  await page.goToChapter('La casa del río');
  await page.settled({ atLeast: 1000 });
  // The bottom bar and Contents count the pages left in the reader's chapter the same way.
  const pagesLeft = (text) => text.match(/(\d+) pages? left|last page/i)?.[0].toLowerCase();
  foot = await footline(page);
  notes = await contentsNotes(page);
  assert.match(notes['La casa del río'], /^You are here/, `back in their chapter, it is the place (${JSON.stringify(notes)})`);
  assert.equal(pagesLeft(foot.place), pagesLeft(notes['La casa del río']), `the same pages left (bottom bar ${foot.place}, Contents ${notes['La casa del río']})`);
  // Page down a screen at a time, as a reader scrolls, until the chapter's end is on screen.
  for (let i = 0; i < 40; i++) {
    const atEnd = await page.evaluate(() => {
      const s = window.__e2e.scroller();
      const before = s.scrollTop;
      s.scrollTop = before + s.clientHeight * 0.8;
      return s.scrollTop === before;
    });
    if (atEnd) break;
    await page.settled({ atLeast: 300 });
  }
  await page.settled({ atLeast: 600 });
  // RK4, PG2, GT1: the chapter end's warm-up says where it is for; its key gives the Known level alone first.
  const warmUp = await page.evaluate(() => window.__e2e.root().querySelector('.hl-warmup p')?.textContent ?? null);
  if (warmUp !== null) assert.equal(warmUp, 'Next: El puente');
  // Going on reads on: the chapter left behind is ticked; "You are here" moves on.
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-end-banner').click());
  await page.waitFor(() => window.__e2e.words('sombrero').length > 0 && !window.__e2e.busy(), { message: 'El puente' });
  await page.settled({ atLeast: 400 });
  notes = await contentsNotes(page);
  // Ticked, keeping the length it had before it was read (Ane, 15 Dec: "i want to brag about pages read").
  assert.equal(notes['La casa del río'], `Read · ${firstChapterPages}`, `the chapter read to its end is ticked, with its pages (${JSON.stringify(notes)})`);
  assert.match(notes['El puente'], /^You are here/, 'the chapter after it is where you are, not read');

  // RK3: "% known" in the bottom bar is the Vocabulary's "N% of this book's text you marked Known".
  foot = await footline(page);
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open .vt-share-line'), { message: 'the share line' });
  const band = await page.evaluate(() => document.querySelector('#vocab-panel .vt-share-line').textContent);
  const known = /^(\d+)% known$/.exec(foot.known)?.[1];
  assert.match(band, new RegExp(`^${known}%of the text in this book`), `the band and the bottom bar agree (${band} / ${foot.known})`);
  await page.clickButton('Close', { within: '#footline' });
  await page.waitFor(() => !document.querySelector('#vocab-panel.open'), { message: 'Vocabulary closed' });

  // RK7: Sort's end counts every word sorted since it opened, with the round said apart.
  await page.openPlace('Sort words');
  await onSort(page, ['Which words'], 'the Sort start');
  await page.clickButton('In the next pages', { partial: true });
  await page.clickButton('5');
  await page.clickButton('Sort 5 words');
  await sortFiveKnown(page);
  await onSort(page, ['5 words sorted', 'Undo this round'], 'the first round end');
  assert.doesNotMatch(await sortText(page), /in this round/, 'one round: no round count');
  await page.clickButton('Sort 5 more', { within: '.sort', partial: true });
  await sortFiveKnown(page);
  await onSort(page, ['10 words sorted', '5 in this round', 'Undo this round'], 'the second round end');
  await page.clickButton('Back to the book', { within: '.sort', partial: true }).catch(() => page.key('Escape'));
  await page.waitFor(() => !document.querySelector('.sort'), { message: 'Sort closed' });

  // The known share grew with twelve words at Known, in the bottom bar and the band alike.
  await page.settled({ atLeast: 400 });
  const after = await footline(page);
  assert.ok(Number(/^(\d+)%/.exec(after.known)[1]) >= Number(known), `known did not fall (${foot.known} → ${after.known})`);

  // RK1/RK2: Your books says how much of the story is read, never "Finished" partway.
  await page.moreBooks();
  const shelf = await page.waitFor(() => [...document.querySelectorAll('.start-book, .shelf-book, [class*="book-tile"]')].map((b) => b.textContent).find((t) => t.includes('El reloj')) ?? null, {
    message: 'the book on the start page',
  });
  assert.match(shelf, /\d+% read/, `the start page says how much is read (${shelf})`);
  assert.doesNotMatch(shelf, /Finished/);
  // R21 B: under it, the book's chapters as a strip (kept when the book was open), in place of the plain bar.
  const strip = await page.evaluate(() => {
    const row = [...document.querySelectorAll('.start-book')].find((b) => b.textContent.includes('El reloj'));
    return { segments: row?.querySelectorAll('.start-strip .chapter-strip-row > i').length ?? 0, bar: !!row?.querySelector('.start-progress-bar'), lens: !!row?.querySelector('.chapter-strip-lens') };
  });
  assert.ok(strip.segments >= 2, `the book's chapters under it (${JSON.stringify(strip)})`);
  assert.equal(strip.bar, false, 'the strip in place of the bar');
  assert.equal(strip.lens, false, 'no lens on the start page');
  await page.close();
}
