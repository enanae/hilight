/**
 * Contents says about as many pages of a story as the reader then finds in it, also while only short stories were shown
 * (heuristic walkthrough, 28 Dec 2026: "2 pages" in Contents, and "4 pages left" on the first screen).
 */
import assert from 'node:assert/strict';

export const knownDefects = {};

const FREE_BOOK = new URL('../public/starters/es.epub', import.meta.url).pathname;
const STORY = 'El Niño Burro';

export async function contentsCountsAStoryInTheReadersPages(ctx) {
  const page = await ctx.newPage({ width: 393, height: 659, mobile: true });
  await page.goto(ctx.appUrl);
  await page.openBook(FREE_BOOK, { timeout: 30000 });
  await page.openPlace('Contents');
  // Of printed pages it was 2: the page is measured once the browser is idle.
  const said = Number(await page.waitFor((story) => {
    const pages = [...document.querySelectorAll('#toc-panel li')].map((row) => row.textContent).find((text) => text.includes(story))?.match(/(\d+) pages?$/)?.[1];
    return Number(pages) > 2 ? pages : null;
  }, { message: `the pages of ${STORY}` }, STORY));
  await page.evaluate((story) => [...document.querySelectorAll('#toc-panel li')].find((row) => row.textContent.includes(story)).scrollIntoView({ block: 'center' }), STORY);
  await page.goToChapter(STORY);
  const left = await page.waitFor((story) => document.querySelector('#footline')?.textContent.match(new RegExp(`${story}.*?(\\d+) pages left`))?.[1] ?? null, { message: 'the pages left' }, STORY);
  assert.ok(Math.abs(said - (Number(left) + 1)) <= 1, `Contents said ${said} pages, and the story has ${Number(left) + 1}`);
  await page.close();
}
