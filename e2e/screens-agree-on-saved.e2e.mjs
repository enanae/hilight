/**
 * What the reader has saved is the same on every screen (Ane, 28 Dec 2026: "the state should be set one place and read by
 * all relevant places"). Each test does one thing on the page, as a reader does, and reads the screens that tell of it.
 */
import assert from 'node:assert/strict';
import { downloadedJson } from './lib/downloads.mjs';
import { openCopies } from './lib/settings.mjs';

const BACKUPS_LINE = '.copies-place .copies-last';

/** Saves the three words from "Marta" on as a phrase, chosen with a finger drawn across them. */
async function savePhrase(page) {
  const words = await page.evaluate(() => {
    const h = window.__e2e;
    const all = h.words();
    const at = all.findIndex((span) => span.textContent === 'Marta');
    all[at].scrollIntoView({ block: 'center' });
    return all.slice(at, at + 3).map((span) => h.rect(span));
  });
  const [from, to] = [words[0], words.at(-1)];
  await page.touch('touchStart', [{ x: from.x, y: from.y }]);
  for (let i = 1; i <= 12; i++) {
    await page.settled({ atLeast: 16 });
    await page.touch('touchMove', [{ x: from.x + ((to.x - from.x) * i) / 12, y: from.y + ((to.y - from.y) * i) / 12 }]);
  }
  await page.touch('touchEnd', []);
  await page.waitFor(() => window.__e2e.popupLabel()?.startsWith('Phrase: '), { message: 'the phrase sheet' });
  await page.clickButton('Learning', { within: '.hl-popup' });
  await page.settled({ atLeast: 500 });
}

/** Backups said "All your words are in it" after a phrase was saved, so a reader could lose phrases. */
export async function backupsCountsAPhrase(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.messy);
  const downloads = ctx.tempDir('downloads');
  await page.allowDownloads(downloads);
  await openCopies(page);
  await page.clickButton('Back up now', { within: '.copies-place', reveal: true });
  await downloadedJson(downloads);
  await page.waitFor((line) => document.querySelector(line)?.textContent.endsWith('All your words, phrases and notes are in it.'), { message: 'nothing changed since the backup' }, BACKUPS_LINE);

  await page.reload();
  await page.waitForBook();
  await savePhrase(page);
  await page.reload();
  await page.waitForBook();
  await openCopies(page);
  const line = await page.evaluate((selector) => document.querySelector(selector).textContent, BACKUPS_LINE);
  assert.match(line, /Since then, 1 phrase has changed\.$/);
}

const textOf = (page, selector) => page.evaluate((s) => document.querySelector(s)?.innerText.replace(/\s+/g, ' ') ?? '', selector);

/** Opens a place from the menu, and waits for what it shows. */
async function openPlaceFor(page, name, selector) {
  await page.openDesk();
  await page.clickButton(name, { within: '#desk' });
  await page.waitFor((s) => document.querySelector(s), { message: `${name}: ${selector}` }, selector);
}

/** The Reading log left out phrases, and it and Practice gave the name of the file for the name of the book. */
export async function theReadingLogAndPracticeGiveThePhraseAndTheNameOfTheBook(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.messy);
  const title = await textOf(page, '#book-title');
  assert.doesNotMatch(title, /_/, 'the page gives the title found inside the book');
  await savePhrase(page);

  await openPlaceFor(page, 'Reading log', '.diary-entry');
  assert.match(await textOf(page, '.diary-entry .diary-words'), /Marta/, 'the list names the phrase');
  await page.evaluate(() => document.querySelector('.diary-entry-head').click());
  await page.waitFor(() => document.querySelector('.diary-sitting'), { message: 'the session' });
  const session = await textOf(page, '.diary-sitting');
  assert.ok(session.includes(title), `the session names the book "${title}": ${session}`);
  assert.match(session, /Words and phrases in this session .*Marta.* saved/);

  await page.reload();
  await page.waitForBook();
  await openPlaceFor(page, 'Practice', '.practice');
  await page.waitFor((t) => document.querySelector('.practice').innerText.includes(t), { message: `Practice names the book "${title}"` }, title);
}
