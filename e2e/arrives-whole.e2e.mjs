/**
 * Launch checklist F4: nothing on a shown screen appears piece by piece. What is counted after the book shows keeps
 * its room and fades in there, or the whole part waits and arrives at once.
 *
 * - The footline's known share: its room is kept, hidden, from the frame the place beside it is written, so the place
 *   does not move when the share comes.
 * - A chapter's end: drawn whole once the next chapter is found and its words are counted. Before, its title and
 *   main button came first and its cards and "Show your words and what’s next" popped in under them.
 *
 * Both are filmed frame by frame from the book's opening, with the phone's processor slowed four times, as in the
 * filmstrip check.
 */
import assert from 'node:assert/strict';

export const knownDefects = {};

/** Every frame for `ms` from now, as [time, what is drawn], kept only when it changed. */
const FILM = `(ms) => {
  window.__film = [];
  const t0 = performance.now();
  const snap = () => {
    const root = window.__e2e?.root?.() ?? null;
    const place = document.querySelector('.footline-place');
    const words = document.querySelector('.footline-words');
    const end = root?.querySelector('.hl-chapter-end') ?? null;
    const parts = end
      ? [...end.querySelectorAll('.hl-end-title, .hl-end-card, .hl-end-toggle, .hl-end-open, .hl-end-lead, .hl-end-sub, .hl-end-previous')]
          .map((el) => el.className.split(' ')[0])
          .join(',')
      : null;
    const s = JSON.stringify({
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

async function filmFirstOpen(ctx, book) {
  const page = await ctx.newPage({ width: 375, height: 812, mobile: true });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-bottom-bar-known', 'show'));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area .upload-browse'), { timeout: 30000, message: 'the start page' });
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.evaluate(`(${FILM})(9000)`);
  await page.openBook(book, { timeout: 60000 });
  await page.settled({ atLeast: 3000 });
  await page.waitFor(() => !window.__e2e.busy(), { timeout: 30000, message: 'the book settled' });
  const film = (await page.evaluate(() => window.__film)).map(([t, s]) => [t, JSON.parse(s)]);
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  return { page, film };
}

const show = (film) => film.map(([t, s]) => `${t} ms ${JSON.stringify(s)}`).join('\n');

export async function footlineKnownShareKeepsItsRoom(ctx) {
  const { film } = await filmFirstOpen(ctx, ctx.books.spanish);
  const written = film.filter(([, s]) => s.place !== null);
  assert.ok(written.length > 0, `the place was never written:\n${show(film)}`);
  for (const [t, s] of written) assert.ok(s.words !== null, `at ${t} ms the place was written with no room kept for the known share:\n${show(film)}`);
  const widths = new Set(written.map(([, s]) => s.place));
  assert.equal(widths.size, 1, `the place moved, or was cut differently, as the known share came:\n${show(film)}`);
  assert.match(written.at(-1)[1].words, /^footline-words( hl-arrived)?$/, `the known share never came:\n${show(film)}`);
}

export async function chapterEndArrivesWhole(ctx) {
  const { film } = await filmFirstOpen(ctx, ctx.books.spanish);
  const drawn = film.filter(([, s]) => s.end !== null);
  assert.ok(drawn.length > 0, `the chapter's end was never drawn:\n${show(film)}`);
  const kinds = new Set(drawn.map(([, s]) => s.end));
  assert.equal(kinds.size, 1, `the chapter's end changed after it was first drawn:\n${show(film)}`);
}
