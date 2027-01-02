/**
 * Launch checklist F4: nothing on a shown screen appears piece by piece. What is counted after the book shows keeps
 * its room and fades in there, or the whole part waits and arrives at once.
 *
 * - The footline's known share comes once the book is counted: the place beside it does not move for it.
 * - A chapter's end: drawn whole once the next chapter is found and its words are counted. Before, its title and
 *   main button came first and its cards and the button that shows the words popped in under them.
 * - A book's end: how much of the book is known comes once the whole book is counted, in room kept for it.
 *
 * Both are filmed frame by frame from the book's opening, with the phone's processor slowed four times, as in the
 * filmstrip check.
 */
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { epub, paragraphs } from './fixtures/books.mjs';
import { knowMuchOfTheBook } from './lib/known-book.mjs';

export const knownDefects = {};

/** Every frame for `ms` from now, as [time, what is drawn], kept only when it changed. */
const FILM = `(ms) => {
  window.__film = [];
  const t0 = performance.now();
  const snap = () => {
    const root = window.__e2e?.root?.() ?? null;
    const place = document.querySelector('.footline-place');
    const words = document.querySelector('.footline-known');
    const end = root?.querySelector('.hl-chapter-end') ?? null;
    const parts = end
      ? [...end.querySelectorAll('.hl-end-title, .hl-end-card, .hl-end-toggle, .hl-end-open, .hl-end-lead, .hl-end-sub, .hl-end-previous')]
          .map((el) => el.className.split(' ')[0])
          .join(',')
      : null;
    const share = end?.querySelector('.hl-book-known');
    const under = end?.querySelector('.hl-end-open');
    const s = JSON.stringify({
      share: share?.checkVisibility({ visibilityProperty: true }) ?? null,
      underShare: under ? Math.round(under.getBoundingClientRect().top - end.getBoundingClientRect().top) : null,
      place: place?.textContent ? Math.round(place.getBoundingClientRect().left) + (place.scrollWidth > place.clientWidth ? ' cut' : '') : null,
      words: words ? words.className : null,
      end: parts,
    });
    const last = window.__film.at(-1);
    if (!last || last[1] !== s) window.__film.push([Math.round(performance.now() - t0), s]);
    if (performance.now() - t0 < ms) requestAnimationFrame(snap);
  };
  requestAnimationFrame(snap);
}`;

/** `last`: what is still to come once the book has settled. */
async function filmFirstOpen(ctx, book, last = () => true) {
  const page = await ctx.newPage({ width: 375, height: 812, mobile: true });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area .upload-browse'), { timeout: 30000, message: 'the start page' });
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.evaluate(`(${FILM})(60000)`);
  await page.openBook(book, { timeout: 60000 });
  await page.settled({ atLeast: 3000 });
  await page.waitFor(() => !window.__e2e.busy(), { timeout: 30000, message: 'the book settled' });
  await page.waitFor(last, { timeout: 30000, message: 'what comes last' });
  const film = (await page.evaluate(() => window.__film)).map(([t, s]) => [t, JSON.parse(s)]);
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  return { page, film };
}

const show = (film) => film.map(([t, s]) => `${t} ms ${JSON.stringify(s)}`).join('\n');

/** "62% known" comes a moment after the book: the reader's place, beside it, neither moves nor is cut for it. */
export async function footlinePlaceStaysAsTheKnownShareComes(ctx) {
  const { page } = await filmFirstOpen(ctx, ctx.books.spanish);
  await knowMuchOfTheBook(page);
  await page.evaluate(`(${FILM})(9000)`);
  await page.waitFor(() => document.querySelector('.footline-known'), { timeout: 30_000, message: 'the known share' });
  await page.settled({ atLeast: 500 });
  const film = (await page.evaluate(() => window.__film)).map(([t, s]) => [t, JSON.parse(s)]);
  const written = film.filter(([, s]) => s.place !== null);
  assert.ok(written.at(-1)?.[1].words, `the known share never came:\n${show(film)}`);
  assert.equal(new Set(written.map(([, s]) => s.place)).size, 1, `the place moved, or was cut differently, as the known share came:\n${show(film)}`);
}

export async function chapterEndArrivesWhole(ctx) {
  const { film } = await filmFirstOpen(ctx, ctx.books.spanish);
  const drawn = film.filter(([, s]) => s.end !== null);
  assert.ok(drawn.length > 0, `the chapter's end was never drawn:\n${show(film)}`);
  const kinds = new Set(drawn.map(([, s]) => s.end));
  assert.equal(kinds.size, 1, `the chapter's end changed after it was first drawn:\n${show(film)}`);
}

/** A book so short that its end is on the screen it opens with, as a pasted message is. */
function shortBook(ctx) {
  const path = join(ctx.tempDir('short'), 'short.epub');
  const body = `<h2>La casa</h2>\n${paragraphs(['Marta vive en una casa junto al río.', 'Cada mañana abre la ventana y mira el agua.'])}`;
  writeFileSync(path, epub({ id: 'short', title: 'La casa', author: 'x', lang: 'es', toc: [{ label: 'La casa', href: 'c0.xhtml' }], sections: [{ file: 'c0.xhtml', title: 'La casa', body }] }));
  return path;
}

/** What lies under the known share, "Choose your next book" too, jumped down 117 px as it came, 1.5 s or more after the book opened (30 Dec 2026). */
export async function bookEndStaysStillAsTheKnownShareComes(ctx) {
  const { film } = await filmFirstOpen(ctx, shortBook(ctx), () => window.__film.some(([, seen]) => JSON.parse(seen).share));
  const drawn = film.filter(([, s]) => s.underShare !== null);
  assert.ok(drawn.some(([, s]) => !s.share) && drawn.at(-1)?.[1].share, `the known share came after the book's end:\n${show(film)}`);
  assert.equal(new Set(drawn.map(([, s]) => s.underShare)).size, 1, `what is under the known share moved as it came:\n${show(film)}`);
}
