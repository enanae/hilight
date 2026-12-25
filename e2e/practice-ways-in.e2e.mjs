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
  // Practice has one door on the reading screen, the desk (story DD5): the panel has no Practice button.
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
  assert.match(menu, /opens the menu: Vocabulary, Practice/, 'Help says where Practice is: in the menu');
  await page.evaluate(() => document.querySelector('dialog.modal[open] .frame-back').click());
  await page.clickButton('Keyboard', { within: 'dialog.modal[open]' });
  await page.waitFor(() => document.querySelector('dialog.modal[open] .help-keys'), { message: 'the keys' });
  const help = await page.evaluate(() => document.querySelector('dialog.modal[open]').textContent);
  assert.match(help, /Practise your saved words/, 'Help lists the key');
}
