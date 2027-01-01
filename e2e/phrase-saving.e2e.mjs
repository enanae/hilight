/** A phrase chosen and saved: with a finger, and with the number keys. */
import assert from 'node:assert/strict';
import { DESKTOP, open, shot, slide } from './lib/open-counting-lookups.mjs';

export const knownDefects = {};

export async function savePhraseByTouch(ctx) {
  for (const theme of ['light', 'dark']) {
    const page = await open(ctx, { settings: { 'hilight-theme': theme, 'hilight-word-mode-move-on': 'off' } });
    await slide(page, 'vivía', 3);
    const label = () => page.evaluate(() => window.__e2e.popupLabel());
    assert.equal(await label(), 'Phrase: vivía en una');
    // No "Save phrase" button: a level saves it (story R12: none pressed until then); the ends move by their handles on the page.
    assert.equal(await page.buttonCenter('Save phrase', { within: '.hl-popup' }), null, 'no "Save phrase" button');
    assert.equal(await page.evaluate(() => document.querySelectorAll('.hl-popup [aria-label="Phrase level"] [aria-pressed="true"]').length), 0, 'no level pressed until one saves it');
    assert.ok(await page.buttonCenter('Previous', { within: '.hl-popup', partial: true }), 'Previous in the phrase panel');
    assert.ok(await page.buttonCenter('Next', { within: '.hl-popup', partial: true }), 'Next in the phrase panel');
    await shot(page, `phone-05-phrase-sheet-${theme}`);
    if (theme === 'dark') {
      await page.close();
      continue;
    }
    const learning = await page.evaluate(() => window.__e2e.rect([...document.querySelectorAll('.hl-popup [aria-label="Phrase level"] button')].find((b) => b.getAttribute('aria-label') === 'Learning')));
    await page.click(learning.x, learning.y);
    await page.waitFor(() => window.__e2e.popup()?.querySelector('.level-band button[aria-pressed="true"]')?.getAttribute('aria-label') === 'Learning', { message: 'saved as Learning' });
    await shot(page, 'phone-05-phrase-saved-state-line');
    // 13: closing the sheet raises no toast, and none sits on the vocabulary panel's footer.
    await page.tapOutsidePopup();
    await page.settled({ atLeast: 300 });
    assert.equal(await page.evaluate(() => document.querySelectorAll('.undo-toast').length), 0, 'no undo toast after the sheet closed');
    await page.openPlace('Vocabulary');
    await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'the panel' });
    await page.settled({ atLeast: 500 });
    assert.equal(await page.evaluate(() => document.querySelectorAll('.undo-toast, .notice-toast').length), 0, 'no toast over the panel');
    await shot(page, 'phone-13-vocab-panel-no-toast');
    await page.clickButton('Close', { within: '#footline' });
    await page.close();
  }
}

export async function savePhraseWithNumberKeys(ctx) {
  const page = await open(ctx, { size: DESKTOP, settings: { 'hilight-word-mode-move-on': 'off' } });
  await page.key('Tab');
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'word by word' });
  await page.key('ArrowRight', { shift: true });
  await page.key('ArrowRight', { shift: true });
  await page.waitFor(() => (window.__e2e.popupLabel() ?? '').startsWith('Phrase: '), { message: 'a phrase of three words' });
  const chips = await page.evaluate(() => [...document.querySelectorAll('.hl-popup [aria-label="Phrase level"] .key-chip')].map((c) => c.textContent));
  assert.deepEqual(chips, ['1', '2', '3', 'I'], 'number chips on the phrase\'s levels, and I for Ignore at the end of the same row');
  await shot(page, 'desktop-05-phrase-sheet-keys');
  await page.key('3');
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.level-band button[aria-pressed="true"]')?.getAttribute('aria-label') === 'Known', { message: '3 saves it as Known' });
  await page.key('2');
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.level-band button[aria-pressed="true"]')?.getAttribute('aria-label') === 'Learning', { message: '2 makes it Learning' });
  await shot(page, 'desktop-05-phrase-saved-by-key');
}
