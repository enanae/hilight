/**
 * Opening the settings book (src/app/components/settings/) the way a reader
 * does: the toolbar's More menu, then Settings, then a page's tab along the
 * bottom edge and, inside "Try on your book", one of its tabs.
 */

const PAGE_TABS = { contents: 'Overview', try: 'Try on', study: 'Study', fix: 'Fix', data: 'Data' };
const TRY_TABS = { page: 'Text', marks: 'Levels', taps: 'Taps', sound: 'Sound' };

/** Open Settings from the reader's More menu, at `page` (and `tab` inside Try on). */
export async function openSettingsAt(page, at = 'contents', tab = null) {
  await page.openDesk();
  await page.waitFor(() => document.querySelector('#desk'), { message: 'the More menu open' });
  await page.clickButton('Settings', { within: '#desk' });
  await page.waitFor(() => document.querySelector('.modal .book-tabs'), { message: 'the settings book open' });
  await turnSettingsTo(page, at, tab);
}

/** In the open settings book, turn to `at` (and `tab` inside Try on). */
export async function turnSettingsTo(page, at, tab = null) {
  if (at !== 'contents') {
    await page.clickButton(PAGE_TABS[at], { within: '.book-tabs' });
    await page.waitFor((name) => document.querySelector(`.book-page[data-page="${name}"]`), { message: `the ${at} page` }, at);
  }
  if (tab) {
    // On a short screen the tabs can sit below the fold of the page: scrolled to first, as a reader would.
    await page.clickButton(TRY_TABS[tab], { within: '.try-tabs', reveal: true });
    await page.waitFor((name) => document.querySelector(`#try-tab-${name}[aria-selected="true"]`), { message: `the ${tab} tab` }, tab);
  }
}

/** Close the settings book with its close button. */
export async function closeSettings(page) {
  await page.clickButton('Close', { within: '.modal' });
  await page.waitFor(() => document.querySelector('.modal') === null, { message: 'Settings closed' });
}
