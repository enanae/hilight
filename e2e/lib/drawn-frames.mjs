/** What tests of movements share: a book open at a long chapter, and what is drawn, frame by frame. */
const starter = (language) => new URL(`../../public/starters/${language}.epub`, import.meta.url).pathname;
const FRAME_MS = 1000 / 60;
export const PHONE = { width: 375, height: 812, mobile: true, motion: true };
export const LAPTOP = { width: 1280, height: 800, mobile: false, motion: true };
export const pause = (ms) => new Promise((done) => setTimeout(done, ms));

/** A starter at one of its chapters. German's are longer than a screen, and so are its Contents. */
export async function openBook(ctx, size, setup = null, { language = 'de', chapter = 'Simbegwire' } = {}) {
  const page = await ctx.newPage(size);
  if (setup) await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: setup });
  await page.goto(ctx.appUrl);
  await page.openBook(starter(language), { timeout: 60_000 });
  await page.settled({ atLeast: 800 });
  await page.openPlace('Contents');
  await page.settled({ atLeast: 400 });
  await page.evaluate((name) => [...document.querySelectorAll('#toc-panel li')].filter((row) => row.textContent.includes(name)).at(-1).scrollIntoView({ block: 'center' }), chapter);
  await page.settled({ atLeast: 200 });
  await page.goToChapter(chapter);
  await page.settled({ atLeast: 800 });
  return page;
}

/**
 * What `read` (run in the page) says after every frame drawn during `action` and a second after it, and `at`, when each was
 * drawn, in ms. It is read before anything else that waits, which may change the page to what nobody has seen yet.
 */
export async function frames(page, read, action) {
  await page.evaluate(`(() => { const read = ${read}; const seen = (window.__seen = []); const look = () => { if (window.__seen !== seen) return; seen.push([document.timeline.currentTime, read()]); requestAnimationFrame(() => scheduler.postTask(look, { priority: 'user-blocking' })); }; look(); })()`);
  await action();
  await pause(1000);
  const drawn = await page.evaluate(() => { const seen = window.__seen; window.__seen = null; return seen; });
  return { at: drawn.map(([at]) => at), seen: drawn.map(([, value]) => value) };
}

/**
 * The largest step from one picture to the next, in px for each frame of time that passed between them. A busy computer
 * leaves out frames, and a movement that keeps its pace is then farther on in the next picture: that is no jump.
 */
export const largestStep = (values, at) => Math.max(...values.slice(1).map((value, i) => Math.abs(value - values[i]) / Math.max(1, (at[i + 1] - at[i]) / FRAME_MS)));
