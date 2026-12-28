/**
 * Every kind of file the start page says HiLight opens (15 Dec, "Test every supported file type"): a text file in
 * UTF-8, a Japanese text file from Aozora Bunko in Shift_JIS with its readings, a Russian text file in Windows-1251,
 * subtitles as people share them (SRT and WebVTT), a Kindle book without a lock (MOBI and AZW3) and a PDF. And the
 * files that can't open each say why: a PDF with a password, a PDF cut short, a text file with nothing in it.
 *
 * The files in e2e/fixtures/files were written for these tests; the Kindle books were made from the test book
 * "El reloj de la montaña" with kindling (see e2e/fixtures/files/README.md).
 */
import assert from 'node:assert/strict';

export const knownDefects = {};

const FILE_INPUT = 'input[type="file"][accept*=".epub"]';
const file = (name) => `${process.cwd()}/e2e/fixtures/files/${name}`;

/** The start page, then the file chosen. */
async function choose(ctx, path) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the start page' });
  await page.setInputFiles(FILE_INPUT, [path]);
  return page;
}

/** The book as the reader sees it once it is open: its title, its chapters and its words. */
async function opened(ctx, path, firstText, { languagePack = false } = {}) {
  const page = await choose(ctx, path);
  // A language with no spaces between words asks for its language pack first.
  if (languagePack) {
    // The book's name is in the bottom bar meanwhile, clear of the screen's edge (it lay in the corner, cut off: 28 Dec 2026).
    const { nameLeft } = await page.waitFor(() => document.querySelector('.word-list-question') && { nameLeft: document.querySelector('#book-title').getBoundingClientRect().left }, { timeout: 20_000, message: 'the question, with the name under it' });
    assert.ok(nameLeft >= 16, `the book's name starts ${nameLeft} px from the edge`);
    await page.clickButton('Download and start reading', { within: '.word-list-question', timeout: 20_000 });
  }
  await page.waitFor((text) => window.__e2e.words().length > 0 && window.__e2e.root().textContent.includes(text), { timeout: 20_000, message: `${path} open as a book` }, firstText);
  const book = await page.evaluate(() => ({
    title: document.querySelector('#book-title')?.textContent ?? '',
    words: window.__e2e.words().map((s) => s.textContent),
    // The book's text as shown: its paragraphs and headings (the page's styles are text too, so not the whole page).
    text: [...window.__e2e.root().querySelectorAll('p, h1, h2, h3, h4')].map((e) => e.textContent).join('\n'),
    readings: [...window.__e2e.root().querySelectorAll('ruby rt')].map((rt) => rt.textContent),
  }));
  return { page, book };
}

/** The failure screen's heading once it shows. */
async function failure(ctx, path) {
  const page = await choose(ctx, path);
  const heading = await page.waitFor(() => document.querySelector('.open-failure h2')?.textContent, { timeout: 20_000, message: `the failure screen for ${path}` });
  const buttons = await page.evaluate(() => [...document.querySelectorAll('.open-failure-actions button')].map((b) => b.getAttribute('aria-label') ?? b.textContent));
  assert.deepEqual(buttons, ['Choose another file', 'Back to Home'], `${path}: buttons`);
  assert.equal(await page.evaluate(() => window.__e2e.words().length), 0, `${path}: no book shown`);
  return heading;
}

export async function phoneOpensAUtf8TextFile(ctx) {
  const { book } = await opened(ctx, file('la-casa-del-rio.txt'), 'Marta');
  // The title page above the first chapter names the book; it is not read as text.
  assert.equal(book.title, 'La casa del río');
  for (const word of ['vivía', 'mañana', 'desayunaba']) assert.ok(book.words.includes(word), `${word} read with its accent`);
}

export async function phoneOpensAJapaneseTextFileInShiftJisWithItsReadings(ctx) {
  const { book } = await opened(ctx, file('eki-no-asa.txt'), '歩いた', { languagePack: true });
  assert.equal(book.title, '駅の朝');
  // Aozora Bunko's notation is not shown: no 《》 or ［＃］, no header about the signs, no 底本 footer.
  for (const sign of ['《', '》', '［＃', '｜', 'テキスト中に現れる記号', '底本']) assert.ok(!book.text.includes(sign), `no ${sign} on the page`);
  // The readings are furigana over their words.
  for (const reading of ['あさ', 'えき', 'ともだち']) assert.ok(book.readings.includes(reading), `${reading} shown as a reading`);
}

export async function phoneOpensARussianTextFileInWindows1251(ctx) {
  const { book } = await opened(ctx, file('bolshoy-dom.txt'), 'Большой');
  for (const word of ['реки', 'утро', 'Анна', 'чай']) assert.ok(book.words.includes(word), `${word} read in Cyrillic`);
}

export async function phoneOpensSubtitlesAsPeopleShareThem(ctx) {
  for (const [name, wanted, left] of [
    ['la-casa-del-rio.srt', ['Dónde', 'Pablo', 'carta'], [',000', '-->', '<i>', 'an8', '♪', '&amp;', 'dura']],
    ['la-casa-del-rio.vtt', ['Pablo', 'mercado', 'Rosa'], ['WEBVTT', 'NOTE', 'cue', 'align', '<v', 'amarillo', '&lt;']],
  ]) {
    const { page, book } = await opened(ctx, file(name), wanted[0]);
    for (const word of wanted) assert.ok(book.words.includes(word), `${name}: ${word} read`);
    // Numbers, times, styling, notes and a cue that lasts no time are not part of the text.
    for (const sign of left) assert.ok(!book.text.includes(sign), `${name}: no ${sign} on the page`);
    await page.close();
  }
}

export async function phoneOpensKindleBooksWithoutALock(ctx) {
  for (const name of ['el-reloj-de-la-montana.mobi', 'el-reloj-de-la-montana.azw3']) {
    const { page, book } = await opened(ctx, file(name), 'Marta');
    assert.equal(book.title, 'El reloj de la montaña', `${name}: title`);
    assert.ok(book.words.length > 20, `${name}: its text`);
    await page.close();
  }
}

export async function phoneEachFileThatCantOpenSaysWhy(ctx) {
  assert.equal(await failure(ctx, ctx.books.passwordPdf), 'This PDF needs a password');
  assert.equal(await failure(ctx, ctx.books.damagedPdf), 'This file looks damaged');
  assert.equal(await failure(ctx, file('empty.txt')), 'This file has no text to read');
}
