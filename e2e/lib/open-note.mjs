/**
 * Open the note of the word in the panel: the note is on the word's page in Vocabulary, at the top of Define (Ane,
 * 10 Dec: the word panel is the low panel only). Opens that page with the panel's Open in Vocabulary, then "Add a note"
 * when there is none yet, and waits for the field.
 */
export async function openNote(page) {
  if (await page.evaluate(() => window.__e2e.popup() !== null)) await page.clickButton('Open in Vocabulary', { within: '.hl-popup' });
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-define'), { message: "the word's page, on Define" });
  // A word with a note shows the field, a moment after its page: "Add a note" never comes for it.
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-define .note-tab-field') || window.__e2e.button('Add a note', '#vocab-panel .vt-define'), { message: 'the note, or a way to add one' });
  if (!(await page.evaluate(() => document.querySelector('#vocab-panel .vt-define .note-tab-field')))) await page.clickButton('Add a note', { within: '#vocab-panel .vt-define' });
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-define .note-tab-field'), { message: 'the note field' });
}

/** The note field openNote opened. */
export const NOTE_FIELD = '#vocab-panel .vt-define .note-tab-field';
