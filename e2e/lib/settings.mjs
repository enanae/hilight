/**
 * Opening Settings (src/app/components/settings/) the way a reader does: the toolbar's More menu, then Settings,
 * then a tab in its bottom band (Reading, Study, Edits, Data) and, for a page one step in, its row.
 *
 * Older names still work: 'contents' is Reading, 'fix' is Edits, and 'try' with a tab is the page that tab became
 * ('page' and 'taps' → Text, where the book card is; 'marks' → Levels; 'sound' → Reading).
 */

const TABS = { reading: 'Reading', study: 'Study', edits: 'Edits', data: 'Data' };
/** The pages one step in: the tab they are under and the start of the row that opens them. */
const INNER = { text: ['reading', /^Text/], levels: ['reading', /^Levels and how they look/], privacy: ['data', /^Words you look up go to/] };
const OLD = { contents: 'reading', fix: 'edits' };
const TRY = { page: 'text', marks: 'levels', taps: 'text', sound: 'reading' };

function placeOf(at, tab) {
  if (at === 'try') return TRY[tab ?? 'page'];
  return OLD[at] ?? at;
}

/** Open Settings from the reader's More menu, at `at` (see above). */
export async function openSettingsAt(page, at = 'reading', tab = null) {
  await page.openDesk();
  await page.waitFor(() => document.querySelector('#desk'), { message: 'the More menu open' });
  // In a short window the menu scrolls: Settings, near its far end, is brought into view first.
  await page.evaluate(() => window.__e2e.button('Settings', '#desk')?.scrollIntoView({ block: 'nearest' }));
  await page.clickButton('Settings', { within: '#desk' });
  await page.waitFor(() => document.querySelector('.modal .book-tabs'), { message: 'Settings open' });
  await turnSettingsTo(page, at, tab);
}

/** In open Settings, go to `at`: a tab, or a page one step in from its tab. */
export async function turnSettingsTo(page, at, tab = null) {
  const to = placeOf(at, tab);
  const [tabName, row] = INNER[to] ?? [to, null];
  if (await page.evaluate(() => document.querySelector('.book-tabs') === null)) {
    // One step in: Escape goes back to the tabs, as "‹ Settings" does.
    await page.key('Escape');
    await page.waitFor(() => document.querySelector('.book-tabs'), { message: 'back to the tabs' });
  }
  await page.clickButton(TABS[tabName], { within: '.book-tabs' });
  await page.waitFor((name) => document.querySelector(`.book-page[data-page="${name}"]`), { message: `the ${tabName} tab` }, tabName);
  if (row) {
    const index = await page.evaluate((source) => {
      const re = new RegExp(source);
      return [...document.querySelectorAll('.modal .settings-row-page')].findIndex((b) => re.test(b.textContent.trim()));
    }, row.source);
    await page.evaluate((i) => document.querySelectorAll('.modal .settings-row-page')[i].scrollIntoView({ block: 'center' }), index);
    const rect = await page.evaluate((i) => window.__e2e.rect(document.querySelectorAll('.modal .settings-row-page')[i]), index);
    await page.click(rect.x, rect.y);
    await page.waitFor((name) => document.querySelector(`.book-page[data-page="${name}"]`), { message: `the ${to} page` }, to);
  }
}

/** Close the settings book with its close button. */
export async function closeSettings(page) {
  await page.clickButton('Close', { within: '.modal' });
  await page.waitFor(() => document.querySelector('.modal') === null, { message: 'Settings closed' });
}

/** Open Copies of your words (story KW5) the way a reader does from a book: Settings, Data, then its button. */
export async function openCopies(page) {
  await openSettingsAt(page, 'data');
  await page.clickButton('Copies of your words', { within: '.modal', reveal: true });
  await page.waitFor(() => document.querySelector('.copies-place .copies-actions'), { message: 'Copies of your words open' });
}

/** In Copies of your words, open a copy file and add from it (story KW3): what it would do is shown first. */
export async function addFromCopy(page, file) {
  await page.setInputFiles('.copies-place .backup-open-input', [file]);
  await page.waitFor(() => window.__e2e.button('Add from this copy') !== null, { message: 'what the copy would do' });
  await page.clickButton('Add from this copy', { within: '.copies-place', reveal: true });
  return page.waitFor(() => document.querySelector('.copies-place .data-row-message')?.textContent ?? null, { message: 'what opening the copy did' });
}
