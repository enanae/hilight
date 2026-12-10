/**
 * A word's parts on its History tab carry the definition that fits the word they build (Ane, 10 Dec: debajo showed
 * de + bajo "short", where bajo here means "under"). The history is kept on the device, as the page's reading of it,
 * and the dictionary answers come from e2e/fixtures/wiktionary.json. With E2E_SHOTS=<dir>, it leaves a picture of the
 * tab in dark mode, for a before-and-after.
 */
import assert from 'node:assert/strict';

/** These tests use the settings from before 7 Dec 2026 (a tap changes the level), see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

export async function phoneDebajoIsBuiltFromBajoUnder(ctx) {
  const page = await ctx.newPage({ width: 393, height: 852, mobile: true });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => {
    localStorage.setItem('hilight-fetch-ahead', 'off');
    localStorage.setItem('hilight-theme', 'dark');
    const history = { first: 'From de + bajo.', more: true, steps: [], parts: [{ word: 'de' }, { word: 'bajo' }] };
    localStorage.setItem('hilight-word-histories-4', JSON.stringify({ 'es\ndebajo': [{ history, partsOfSpeech: ['Adverb'] }] }));
  });
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanishUnder);
  const rect = await page.wordRect('debajo', 0, { scroll: true });
  assert.ok(rect, '"debajo" is on the page');
  await page.click(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.levelsOf('debajo')[0] === '1', { message: 'debajo marked' });
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel .vb-row[data-key="debajo"] .vb-row-btn') || null, { timeout: 15_000, message: 'debajo in the list' });
  await page.evaluate(() => document.querySelector('#vocab-panel .vb-row[data-key="debajo"] .vb-row-btn').click());
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-word-top') || null, { message: 'the page of debajo' });
  await page.settled({ atLeast: 600 });
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/debajo-open.png`);
  await page.clickButton('History', { within: '#vocab-panel .vt-tabs' });
  const parts = await page.waitFor(
    () => {
      const drawn = [...document.querySelectorAll('#vocab-panel .vt-history-part')].map((p) => [
        p.querySelector('.vt-history-part-word')?.textContent,
        p.querySelector('.vt-history-part-gloss')?.textContent ?? '',
      ]);
      return drawn.length === 2 && drawn[1][1] ? drawn : null;
    },
    { message: 'the parts drawn with their definitions' },
  );
  assert.deepEqual(parts[1], ['bajo', 'under'], 'bajo as it is in debajo, not its first definition "short"');
  await page.settled({ atLeast: 400 });
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/debajo-history.png`);
  // The part opens bajo's page on the definition drawn under it, "under", not bajo's first, "short" (Ane, 10 Dec).
  await page.evaluate(() => [...document.querySelectorAll('#vocab-panel .vt-history-part')].find((p) => p.textContent.startsWith('bajo')).click());
  const head = await page.waitFor(
    () => {
      const line = document.querySelector('#vocab-panel .vt-word-def')?.textContent?.replace(/\s+/g, ' ').trim();
      return line && document.querySelector('#vocab-panel .vt-word-word')?.textContent.includes('bajo') ? line : null;
    },
    { message: "bajo's page" },
  );
  assert.equal(head, 'under · preposition', 'bajo opens on "under"');
  const chosen = await page.evaluate(() => document.querySelector('#vocab-panel .vt-define .meanings-pick[aria-pressed="true"]')?.textContent);
  assert.equal(chosen, 'under (in both literal and figurative senses)', 'Define shows "under" chosen');
  await page.settled({ atLeast: 400 });
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/bajo-from-debajo.png`);
}
