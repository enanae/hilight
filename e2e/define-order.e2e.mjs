/**
 * The word page's Define tab after its reader test (thread "Show all definitions on the word page", 10 Dec): the word
 * type Spanish text uses most comes first (bajo opens on the preposition "under", not the adjective "short"), a choice
 * that changes the definition fades a fill over the line under the word and the tabs that follow it, and a long group
 * (pasar, 22 definitions as a verb) shows five, with "Show 17 more", on a small phone. Dictionary answers come from
 * e2e/fixtures/wiktionary.json. With E2E_SHOTS=<dir>, it leaves pictures in dark mode, for a before-and-after.
 */
import assert from 'node:assert/strict';

export const knownDefects = {};

const shot = (page, name) => (process.env.E2E_SHOTS ? page.screenshot(`${process.env.E2E_SHOTS}/${name}.png`) : null);

async function openWordPage(page, word) {
  await page.openPlace('Vocabulary');
  await page.waitFor((key) => document.querySelector(`#vocab-panel .vb-row[data-key="${key}"] .vb-row-btn`) || null, { timeout: 15_000, message: `${word} in the list` }, word);
  await page.evaluate((key) => document.querySelector(`#vocab-panel .vb-row[data-key="${key}"] .vb-row-btn`).click(), word);
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-define .meanings-pick') || null, { message: `the page of ${word}` });
  await page.settled({ atLeast: 600 });
}

async function markBoth(ctx, size, motion = false) {
  const page = await ctx.newPage({ ...size, mobile: true, motion });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => {
    localStorage.setItem('hilight-fetch-ahead', 'off');
    localStorage.setItem('hilight-theme', 'dark');
    // The beginner's message ("Lots of underlined words?") is not under test. The word page is opened here by a click
    // in the page's script, which is no reader's press, so the message stayed and covered "Show 17 more" on a small
    // phone once Back took its own row above Close (PR 1135).
    localStorage.setItem('hilight-beginner-slip-shown', JSON.stringify(['es']));
  });
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanishBajoPasar);
  for (const [text, word] of [['Bajo', 'bajo'], ['pasar', 'pasar']]) {
    await page.markWord(text);
    await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', { message: `${word} marked` }, word);
  }
  return page;
}

const headLine = (page) => page.evaluate(() => document.querySelector('#vocab-panel .vt-word-def')?.textContent?.replace(/\s+/g, ' ').trim());

export async function phoneBajoOpensOnItsMostUsedTypeAndShowsAChange(ctx) {
  // With motion on, as most phones have it: the fill is motion.
  const page = await markBoth(ctx, { width: 393, height: 852 }, true);
  await openWordPage(page, 'bajo');
  await shot(page, 'bajo-open');
  const kinds = await page.evaluate(() => [...document.querySelectorAll('#vocab-panel .vt-define-kind')].map((h) => h.textContent));
  assert.deepEqual(kinds, ['Preposition', 'Adjective', 'Adverb'], 'the preposition first, as Spanish text uses bajo most');
  assert.equal(await headLine(page), 'under · preposition');
  // Choosing "low" (the adverb): the line under the word and the tabs that follow it take a fill that fades.
  await page.evaluate(() => [...document.querySelectorAll('#vocab-panel .vt-define .meanings-pick')].find((b) => b.textContent === 'low').click());
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-word-def .vt-changed') || null, { message: 'the fill on the line' });
  // The picture holds the fill at its strongest (the first 0.24 s), however long the screenshot takes.
  if (process.env.E2E_SHOTS) {
    await page.evaluate(() => document.getAnimations().filter((a) => a.animationName === 'hl-changed-fade').forEach((a) => (a.pause(), (a.currentTime = 100))));
    await shot(page, 'bajo-chosen-low');
    await page.evaluate(() => document.getAnimations().filter((a) => a.animationName === 'hl-changed-fade').forEach((a) => a.play()));
  }
  const filled = await page.evaluate(() => [...document.querySelectorAll('#vocab-panel [role="tab"]')].filter((t) => t.querySelector('.vt-changed')).map((t) => t.textContent));
  assert.ok(filled.includes('Forms'), `Forms shows the change (${filled})`);
  assert.equal(await headLine(page), 'low · adverb');
  await page.settled({ atLeast: 1200 });
  const opacity = await page.evaluate(() => getComputedStyle(document.querySelector('#vocab-panel .vt-word-def .vt-changed')).opacity);
  assert.equal(opacity, '0', 'the fill has faded');
}

export async function smallPhonePasarShowsFiveThenMore(ctx) {
  const page = await markBoth(ctx, { width: 320, height: 568 });
  await openWordPage(page, 'pasar');
  await shot(page, 'pasar-open-320');
  if (process.env.E2E_SHOTS) {
    await page.evaluate(() => (document.querySelector('#vocab-panel .vt-word-page').scrollTop = 330));
    await page.settled({ atLeast: 200 });
    await shot(page, 'pasar-scrolled-320');
    await page.evaluate(() => (document.querySelector('#vocab-panel .vt-word-page').scrollTop = 0));
  }
  const rows = await page.evaluate(() => document.querySelectorAll('#vocab-panel .vt-define .meanings-pick').length);
  assert.equal(rows, 5, 'five definitions at first');
  await page.clickButton('Show 17 more', { within: '#vocab-panel .vt-define', reveal: true });
  await page.waitFor(() => document.querySelectorAll('#vocab-panel .vt-define .meanings-pick').length === 22, { message: 'all 22 after "Show 17 more"' });
  await shot(page, 'pasar-more-320');
  assert.equal(await page.evaluate(() => document.querySelector('#vocab-panel .vt-define-more')), null, 'the button is gone');
}
