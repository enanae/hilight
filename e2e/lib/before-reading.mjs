/**
 * The pages before reading (story SP5): the setup page "Before you start" (src/app/sort-first.tsx), a dialog over the
 * book, and the title page above the first paragraph of a book opened for the first time, in its own shadow root.
 */

/** The setup page's text, or '' while it is not open. */
export const setupText = (page) => page.evaluate(() => document.querySelector('dialog.before-page[open]')?.textContent ?? '');

/** Wait for the setup page. */
export const waitForSetup = (page) => page.waitFor(() => document.querySelector('dialog.before-page[open]'), { message: 'the setup page' });

/** A button on the setup page, by the start of its words: its middle, place and whether it is chosen. */
export const setupButton = (page, name) =>
  page.evaluate((n) => {
    const b = [...(document.querySelector('dialog.before-page[open]')?.querySelectorAll('button') ?? [])].find((x) => x.textContent.trim().startsWith(n));
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, top: r.top, left: r.left, pressed: b.getAttribute('aria-pressed'), disabled: b.disabled };
  }, name);

/** Pick an answer on the setup page ("New to", "I know some"), then Open the book. */
export async function answerSetup(page, answer) {
  await waitForSetup(page);
  await page.evaluate((n) => {
    const b = [...document.querySelector('dialog.before-page[open]').querySelectorAll('button')].find((x) => x.textContent.trim().startsWith(n));
    if (!b) throw new Error(`no ${n} on the setup page`);
    b.click();
  }, answer);
  await page.waitFor(() => document.querySelector('dialog.before-page .before-open')?.disabled === false, { message: 'Open the book ready' });
  await page.evaluate(() => document.querySelector('dialog.before-page .before-open').click());
  await page.waitFor(() => !document.querySelector('dialog.before-page[open]'), { message: 'the setup page closed' });
}

/** The title page above the first paragraph, or null. */
export const titlePage = () => window.__e2e.root().querySelector('.hl-lead-row')?.shadowRoot?.querySelector('.hl-title-page') ?? null;

/** Wait for the title page, press Start reading, and wait until it is gone. */
export async function startFromTitlePage(page) {
  await page.waitFor(titlePage, { message: 'the title page' });
  await page.evaluate(`(${titlePage})().querySelector('.hl-title-page-start').click()`);
  await page.waitFor(`!(${titlePage})()`, { message: 'the title page gone' });
}
