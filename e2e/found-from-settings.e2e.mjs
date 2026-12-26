/**
 * Three snags that simulated readers met while they looked for settings (25 Dec 2026): "Ignored words" in Vocabulary's
 * ⋯ left them in the middle of the word list, a new level's name had to be cleared by hand before their own, and
 * Practice's Start rose off the foot of the screen when a choice above it made the page shorter.
 */
import assert from 'node:assert/strict';
import { openFullReader, openPlace, PHONE, settle } from './lib/full-reader.mjs';
import { closeSettings, openCopies, openSettingsAt } from './lib/settings.mjs';

export async function ignoredWordsAreShown(ctx) {
  const page = await openFullReader(ctx, PHONE);
  const at = await page.evaluate(() => window.__e2e.rect(window.__e2e.words().find((w) => window.__e2e.inView(w) && !w.closest('.hl-chunk'))));
  await page.click(at.x, at.y);
  await page.waitFor(() => window.__e2e.popup(), { message: 'the word panel' });
  await page.clickButton('Ignore', { within: '.hl-popup', partial: true });
  await page.escapeOut({ message: 'the word panel closed' });
  await openPlace(page, 'Vocabulary', '#vocab-panel.open .vocab-list li');
  await page.clickButton('More', { within: '#vocab-panel' });
  await page.clickButton('Ignored words', { partial: true });
  await settle(page, 1000);
  const { list, view } = await page.evaluate(() => {
    const box = (s) => document.querySelector(s).getBoundingClientRect().toJSON();
    return { list: box('.vocab-aside-list li'), view: box('.vocab-scroll') };
  });
  assert.ok(list.top >= view.top && list.top < view.bottom, `an ignored word is in view (at ${list.top}, the list shows ${view.top} to ${view.bottom})`);
}

export async function aNewLevelIsOpenedReadyForItsName(ctx) {
  const page = await ctx.newPage(PHONE);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await openSettingsAt(page, 'try', 'marks');
  await page.evaluate(() => window.__e2e.button('+ Add a level before Known').scrollIntoView({ block: 'center' }));
  await page.clickButton('+ Add a level before Known');
  // Its card is opened at once, whole and in view under the pinned book card, with the cursor in its name (25 Dec 2026).
  await page.waitFor(() => document.activeElement?.matches('.level-name'), { message: 'the cursor in the name of the new level' });
  await settle(page, 600);
  const seen = await page.evaluate(() => {
    const box = (s) => document.querySelector(s).getBoundingClientRect();
    const card = document.activeElement.closest('.level-card').getBoundingClientRect();
    return { from: card.top - box('.try-pinned').bottom, to: box('.modal .frame-last').top - card.bottom };
  });
  assert.ok(seen.from >= 0 && seen.to >= 0, `the new level's card is whole in view (${JSON.stringify(seen)})`);
  await page.session.send('Input.insertText', { text: 'Half known' });
  await page.waitFor(() => [...document.querySelectorAll('.level-card-name')].some((name) => name.textContent === 'Half known'), { message: 'the level called Half known' });
}

export async function startStaysAtTheFoot(ctx) {
  const page = await openFullReader(ctx, PHONE);
  await openPlace(page, 'Practice', '.practice-content[open]');
  await page.clickButton('Practice settings', { reveal: true });
  // To the end, where the page can only get shorter from below.
  await page.evaluate(() => document.querySelector('.practice-content .modal-body').scrollTo({ top: 1e6 }));
  await settle(page);
  const startAt = () => page.evaluate(() => document.querySelector('.practice-start').getBoundingClientRect().top);
  const before = await startAt();
  await page.evaluate(() => [...document.querySelectorAll('#practice-settings label')].find((label) => label.textContent.includes('move words between levels')).click());
  await settle(page, 800);
  assert.ok(Math.abs((await startAt()) - before) <= 1, `Start stays at the foot (${before}, then ${await startAt()})`);
}

/** Backups → Backup options, and one step back twice: the page, then Backups again (25 Dec 2026: 3 of 3 readers looked for the reminder on Backups). */
export async function backupOptionsAreOpenedFromBackupsAndLeadBack(ctx) {
  const page = await ctx.newPage({ width: 390, height: 844 });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await openCopies(page);
  await page.clickButton('Backup options', { within: '.copies-place', reveal: true });
  await page.waitFor(() => document.querySelector('.book-page[data-page="backup-options"]'), { message: 'Backup options' });
  await page.key('Escape');
  await page.waitFor(() => document.querySelector('.book-page[data-page="data"]'), { message: 'the Data tab' });
  await page.key('Escape');
  await page.waitFor(() => document.querySelector('.copies-place'), { message: 'Backups again' });
}

/** Vocabulary's ⋯ leads to the levels, and Close gives Vocabulary back. */
export async function levelsAreOpenedFromVocabulary(ctx) {
  const page = await ctx.newPage({ width: 390, height: 844 });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.openPlace('Vocabulary');
  await page.clickButton('More', { within: '#vocab-panel' });
  await page.waitFor(() => window.__e2e.button('Change levels and colours') !== null, { message: 'the menu' });
  await page.clickButton('Change levels and colours');
  await page.waitFor(() => document.querySelector('.book-page[data-page="levels"]'), { message: 'the levels' });
  await closeSettings(page);
  assert.ok(await page.evaluate(() => document.querySelector('#vocab-panel') !== null), 'Vocabulary is there again');
}
