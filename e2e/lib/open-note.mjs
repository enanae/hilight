/**
 * Open the note of the word in the panel: the note is on the word's page in Vocabulary, at the top of Define (Ane,
 * 10 Dec: the word panel is the low panel only). Opens that page with the panel's Open in Vocabulary, then "Add a note"
 * when there is none yet, and waits for the field.
 */
export async function openNote(page) {
  if (await page.evaluate(() => window.__e2e.popup() !== null)) await page.clickButton('Open in Vocabulary', { within: '.hl-popup' });
  // A kept note is read a moment after the page opens: only then is it clear whether the field or "Add a note" comes.
  const shown = await page.waitFor(
    () => {
      const define = document.querySelector('#vocab-panel .vt-define');
      if (define?.querySelector('.note-tab-field')) return 'field';
      return [...(define?.querySelectorAll('button') ?? [])].some((button) => button.textContent.trim() === 'Add a note') ? 'button' : null;
    },
    { message: "the word's page, on Define, with its note or Add a note" },
  );
  if (shown === 'button') {
    await page.settled();
    if (!(await page.evaluate(() => document.querySelector('#vocab-panel .vt-define .note-tab-field')))) await page.clickButton('Add a note', { within: '#vocab-panel .vt-define' });
  }
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-define .note-tab-field'), { message: 'the note field' });
}

/** The note field openNote opened. */
export const NOTE_FIELD = '#vocab-panel .vt-define .note-tab-field';
