/** Practice opened with a book open: from the menu, from the word panel and with a key. */
import assert from 'node:assert/strict';
import { open, shot } from './lib/open-counting-lookups.mjs';
import { DUE_OR_NEW } from './lib/practice-start.mjs';

export const knownDefects = {};

export async function practiceFromTheDeskThePanelAndAKey(ctx) {
  const page = await open(ctx);
  // A saved word, so that the start screen has counts.
  await page.markWord('Marta');
  await page.openDesk();
  await page.waitFor(() => document.querySelector('#desk'), { message: 'the desk' });
  await shot(page, 'phone-01-desk-practice');
  await page.clickButton('Practice', { within: '#desk' });
  await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column) .practice-sources'), { message: 'the practice dialog from the desk' });
  const start = await page.evaluate(() => document.querySelector('dialog.modal[open]').textContent);
  assert.match(start, DUE_OR_NEW, `the start screen offers any words (${start})`);
  assert.doesNotMatch(start, /\d[\d,]*\s*(words?\s*)?(ready|due|overdue)\b/, 'no count of words ready (design rule 2)');
  await shot(page, 'phone-09-practice-start');
  await page.clickButton('Close', { within: 'dialog.modal[open]' });
  await page.waitFor(() => !document.querySelector('dialog.modal[open]'), { message: 'practice closed' });

  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'the vocabulary panel' });
  await page.settled({ atLeast: 400 });
  // Practice itself has one door on the reading screen, the menu (story DD5). "Practise 1 word" in the panel starts the
  // words shown there (practice-offer.e2e.mjs), so no button there is called Practice.
  assert.equal(await page.evaluate(() => window.__e2e.button('Practice', '#vocab-panel')), null, 'no Practice button in the panel');
  await shot(page, 'phone-01-vocab-panel-practice');
  await page.openPlace('Practice');
  await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column) .practice-sources'), { message: 'the practice dialog from the desk' });
  await page.clickButton('Close', { within: 'dialog.modal[open]' });
  await page.waitFor(() => !document.querySelector('dialog.modal[open]') && !document.querySelector('#vocab-panel.open'), { message: 'practice and the panel closed' });

  await page.key('l');
  await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column) .practice-sources'), { message: 'the practice dialog from L' });
  await page.key('Escape');
  await page.key('?');
  await page.waitFor(() => document.querySelector('dialog.modal[open].help-content'), { message: 'help' });
  await page.clickButton('The reading screen', { within: 'dialog.modal[open]' });
  await page.waitFor(() => document.querySelector('dialog.modal[open] .help-map-note'), { message: 'the map' });
  await page.evaluate(() => document.querySelector('dialog.modal[open] .help-pin-4').click());
  const menu = await page.evaluate(() => document.querySelector('dialog.modal[open] .help-map-note').textContent);
  assert.match(menu, /to open the menu: Vocabulary, Practice/, 'Help says where Practice is: in the menu');
  await page.evaluate(() => document.querySelector('dialog.modal[open] .frame-back').click());
  await page.clickButton('Keyboard', { within: 'dialog.modal[open]' });
  await page.waitFor(() => document.querySelector('dialog.modal[open] .help-keys'), { message: 'the keys' });
  const help = await page.evaluate(() => document.querySelector('dialog.modal[open]').textContent);
  assert.match(help, /Practise your saved words/, 'Help lists the key');
}

/**
 * The bar with Start stays at the panel's foot when a press makes the page above it shorter: the room that keeps the
 * pressed button under the finger was given below the bar, which then stood off the edge for the whole session (iPad,
 * first-hour visits, 25 Dec 2026).
 */
export async function practiceBarStaysAtTheFootWhenThePageGetsShorter(ctx) {
  const page = await open(ctx);
  await page.markWord('Marta');
  await page.openPlace('Practice');
  await page.waitFor(() => document.querySelector('.practice-content .practice-sources'), { message: 'Practice' });
  await page.clickButton('Practice settings', { within: '.practice-content' });
  await page.settled({ atLeast: 400 });
  // The button at the top of the page, whatever the settings below it show (a sample, once the saved word has a definition).
  await page.evaluate(() => {
    const body = document.querySelector('.practice-content > .modal-body');
    body.scrollTop += window.__e2e.button('Practice settings', '.practice-content').getBoundingClientRect().top - body.getBoundingClientRect().top - 20;
  });
  // The settings close again: too little is left below the button to keep it there.
  await page.clickButton('Practice settings', { within: '.practice-content' });
  await page.settled({ atLeast: 800 });
  const foot = await page.evaluate(() => {
    const bottom = (selector) => document.querySelector(selector).getBoundingClientRect().bottom;
    return bottom('.practice-content > .modal-body') - bottom('.practice-content .practice-actions');
  });
  const roomGiven = await page.evaluate(() => document.querySelector('.practice-content .practice-actions').previousElementSibling.style.paddingBottom);
  assert.notEqual(roomGiven, '', 'the press needed room at the foot, else this test shows nothing');
  assert.ok(Math.abs(foot) <= 1, `the bar ends at the page's foot, not ${foot} px above it`);
}
