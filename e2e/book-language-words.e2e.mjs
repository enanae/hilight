/**
 * Correcting the language of an open book (red team 21 Dec 2026, F3): the words marked in it were left in the old
 * language's words and went off the page, with nothing said. Settled by reader and expert interviews (22 Dec): HiLight
 * asks, under "This book is in", whether the words go too, and a move can be undone until Settings is left.
 */
import assert from 'node:assert/strict';
import { openSettingsAt } from './lib/settings.mjs';

export const knownDefects = {};

const said = () => document.querySelector('.book-words .ink-note')?.textContent.replace(/\s+/g, ' ').trim() ?? null;

/** What is said under "This book is in" once it starts with `start`. */
const saying = (page, start, message) =>
  page.waitFor((s) => {
    const text = document.querySelector('.book-words .ink-note')?.textContent.replace(/\s+/g, ' ').trim() ?? '';
    return text.startsWith(s) ? text : null;
  }, { message }, start);

async function marksThenCorrects(page) {
  await page.openBook(page.books.spanish);
  await page.settled({ quietMs: 300 });
  await page.markWord('casa', 'Learning');
  await page.markWord('ventana', 'Known');
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the word panel closed' });
  await openSettingsAt(page, 'edits');
  await page.choose('Book language', 'it');
  const asked = await page.waitFor(said, { message: 'the question about the words marked in the book' });
  assert.equal(asked, 'You marked 2 words in this book while it was set to Spanish. Move them to Italian?');
}

/** Settings closed as a reader does on either size: Escape (on a laptop its Close sits in the band below it). */
async function closeSettings(page) {
  await page.key('Escape');
  await page.waitFor(() => document.querySelector('.modal') === null, { message: 'Settings closed' });
}

async function levelOnPage(page, word) {
  return (await page.wordRect(word)).level;
}

async function movesAndUndoes(ctx, size) {
  const page = await ctx.newPage(size);
  page.books = ctx.books;
  await page.goto(ctx.appUrl);
  await marksThenCorrects(page);
  await page.clickButton('Move them', { within: '.book-words' });
  assert.equal(await saying(page, 'Moved', 'the words moved'), 'Moved 2 words to Italian.');
  await closeSettings(page);
  await page.settled({ quietMs: 300 });
  assert.equal(await levelOnPage(page, 'casa'), '1', 'casa keeps Learning in Italian');
  assert.equal(await levelOnPage(page, 'ventana'), '2', 'ventana keeps Known in Italian');

  // Corrected back: the same question the other way, and Undo puts them back where they were.
  await openSettingsAt(page, 'edits');
  await page.choose('Book language', 'es');
  assert.equal(await saying(page, 'You marked', 'the question the other way'), 'You marked 2 words in this book while it was set to Italian. Move them to Spanish?');
  await page.clickButton('Move them', { within: '.book-words' });
  assert.equal(await saying(page, 'Moved', 'the words moved back'), 'Moved 2 words to Spanish.');
  await page.clickButton('Undo', { within: '.book-words' });
  assert.equal(await saying(page, 'Moved the', 'the move undone'), 'Moved the 2 words back to Italian.');
  await closeSettings(page);
  await page.settled({ quietMs: 300 });
  assert.equal(await levelOnPage(page, 'casa'), '0', 'casa is in Italian again, so not marked in Spanish');
}

export async function phoneMarksGoWithACorrectedBookLanguageWhenAsked(ctx) {
  await movesAndUndoes(ctx, { mobile: true });
}

export async function laptopMarksGoWithACorrectedBookLanguageWhenAsked(ctx) {
  await movesAndUndoes(ctx, { width: 1280, height: 800 });
}

/** "Keep them in Spanish": nothing moves, and the reader is told where the words are. */
export async function phoneKeepingTheWordsSaysWhereTheyAre(ctx) {
  const page = await ctx.newPage({ mobile: true });
  page.books = ctx.books;
  await page.goto(ctx.appUrl);
  await marksThenCorrects(page);
  await page.clickButton('Keep them in Spanish', { within: '.book-words' });
  assert.equal(await saying(page, 'The 2', 'told where the words are'), 'The 2 words are still in your Spanish words.');
  await closeSettings(page);
  await page.settled({ quietMs: 300 });
  assert.equal(await levelOnPage(page, 'casa'), '0', 'casa has no level in Italian');
}
