/**
 * A spelling that is also a rarer word of its own follows the word it usually is (src/forms/usual.ts, Ane 10 Dec:
 * "van" stayed New while "iba" was green, though the panel showed ir's definition for both). Loads the real Spanish
 * table. With E2E_SHOTS=<dir>, it leaves a picture of the page after "iba" is marked, for a before-and-after.
 */
import assert from 'node:assert/strict';

/** These tests use the settings from before 7 Dec 2026 (a tap changes the level), see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

/** Ane, 10 Dec: van stayed New after iba was marked. */
export async function phoneMarkingIbaMarksVanToo(ctx) {
  const page = await ctx.newPage({ formTables: 'real' });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => {
    localStorage.setItem('hilight-fetch-ahead', 'off');
    localStorage.setItem('hilight-theme', 'dark');
  });
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanishGoes);
  await page.waitFor(() => performance.getEntriesByName('hilight forms es', 'measure').length > 0, { timeout: 60_000, message: 'the Spanish table in use' });
  const rect = await page.wordRect('iba', 0, { scroll: true });
  assert.ok(rect, '"iba" is on the page');
  await page.click(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.levelsOf('iba')[0] === '1', { message: 'iba learning' });
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/iba-marked.png`);
  // van is ir; vino stays the noun "wine" here, as it usually is.
  await page.waitFor(() => window.__e2e.levelsOf('van')[0] === '1', { message: 'van follows ir' });
  assert.deepEqual(await page.evaluate(() => [...window.__e2e.levelsOf('Vino'), ...window.__e2e.levelsOf('vino')]), ['0', '0']);
}

export async function phoneMarkingPegarMarksPegadoToo(ctx) {
  const page = await ctx.newPage({ formTables: 'real' });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => {
    localStorage.setItem('hilight-fetch-ahead', 'off');
    localStorage.setItem('hilight-theme', 'dark');
  });
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanishGoes);
  await page.waitFor(() => performance.getEntriesByName('hilight forms es', 'measure').length > 0, { timeout: 60_000, message: 'the Spanish table in use' });
  const rect = await page.wordRect('pegar', 0, { scroll: true });
  assert.ok(rect, '"pegar" is on the page');
  await page.click(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.levelsOf('pegar')[0] === '1', { message: 'pegar learning' });
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/pegar-marked.png`);
  // The participle, used here as an adjective, is a form of pegar.
  await page.waitFor(() => window.__e2e.levelsOf('pegado')[0] === '1', { message: 'pegado follows pegar' });
}

/**
 * Ane, 10 Dec: "rió" (an older spelling of rio, a form of reír) wore New on the page while the panel showed the level
 * she had just set. It is two steps from reír, and only the forms one step away were repainted.
 */
export async function phoneALevelSetOnRioShowsOnThePageAtOnce(ctx) {
  const page = await ctx.newPage({ formTables: 'real' });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => {
    localStorage.setItem('hilight-fetch-ahead', 'off');
    localStorage.setItem('hilight-theme', 'dark');
  });
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanishGoes);
  await page.waitFor(() => performance.getEntriesByName('hilight forms es', 'measure').length > 0, { timeout: 60_000, message: 'the Spanish table in use' });
  const rect = await page.wordRect('rió', 0, { scroll: true });
  assert.ok(rect, '"rió" is on the page');
  // A long press opens the panel and looks the word up (rió: rio, a form of reír); then a tap on the word sets Learning.
  await page.longPress(rect.x, rect.y);
  await page.waitFor(() => /reír/.test(document.querySelector('.hl-popup')?.textContent ?? ''), { message: 'the panel names reír', timeout: 10_000 });
  await page.escapeOut({ message: 'panel closed' });
  await page.click(rect.x, rect.y);
  if (process.env.E2E_SHOTS) {
    await new Promise((resolve) => setTimeout(resolve, 800));
    await page.screenshot(`${process.env.E2E_SHOTS}/rio-marked.png`);
  }
  await page.waitFor(() => window.__e2e.levelsOf('rió')[0] === '1', { message: 'rió learning on the page' });
}
