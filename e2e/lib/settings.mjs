/**
 * Opening Settings (src/app/components/settings/) the way a reader does: the toolbar's More menu, then Settings,
 * then a tab in its bottom band (Reading, Practice, Language, Data) and, for a page one step in, its row.
 *
 * Older names still work: 'contents' is Reading, 'fix' is Language, and 'try' with a tab is the page that tab became
 * ('page' → Page and text, where the book card is; 'taps' → Opening a word; 'marks' → Levels; 'sound' → Reading).
 */

const TABS = { reading: 'Reading', practice: 'Practice', edits: 'Language', data: 'Data' };
/** The pages one or more steps in: the tab they are under and the start of each row pressed on the way. */
const INNER = {
  text: ['reading', /^Page and text/],
  opening: ['reading', /^Opening a word/],
  marking: ['reading', /^Marking words/],
  levels: ['reading', /^Levels and how they look/],
  move: ['data', /^Move to another device/],
  restore: ['data', /^Restore from backup/],
  'backup-options': ['data', /^Backup options/],
  storage: ['data', /^Storage/],
  'kept-files': ['data', /^Storage/, /^HiLight and your words/],
  privacy: ['data', /^Privacy/],
  changes: ['data', /^Undo recent changes/],
  reset: ['data', /^Reset or delete/],
  'delete-everything': ['data', /^Reset or delete/, /^Delete everything/],
};
const OLD = { contents: 'reading', fix: 'edits' };
const TRY = { page: 'text', marks: 'levels', taps: 'opening', sound: 'reading' };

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
  const [tabName, ...rows] = INNER[to] ?? [to];
  while (await page.evaluate(() => document.querySelector('.book-tabs') === null)) {
    // One or more steps in: Escape goes back one, as "‹ Settings" does.
    const from = await page.evaluate(() => document.querySelector('.book-page').dataset.page);
    await page.key('Escape');
    await page.waitFor((name) => document.querySelector('.book-page').dataset.page !== name, { message: 'back one step' }, from);
  }
  await page.clickButton(TABS[tabName], { within: '.book-tabs' });
  await page.waitFor((name) => document.querySelector(`.book-page[data-page="${name}"]`), { message: `the ${tabName} tab` }, tabName);
  for (const row of rows) {
    // A row may come a moment after its page (the sizes of what is stored are measured first).
    const index = await page.waitFor((source) => {
      const re = new RegExp(source);
      const found = [...document.querySelectorAll('.modal .settings-row-page')].findIndex((b) => re.test(b.textContent.trim()));
      return found < 0 ? null : { found };
    }, { message: `the row ${row.source}` }, row.source).then(({ found }) => found);
    const before = await page.evaluate(() => document.querySelector('.book-page').dataset.page);
    await page.evaluate((i) => document.querySelectorAll('.modal .settings-row-page')[i].scrollIntoView({ block: 'center' }), index);
    const rect = await page.evaluate((i) => window.__e2e.rect(document.querySelectorAll('.modal .settings-row-page')[i]), index);
    await page.click(rect.x, rect.y);
    await page.waitFor((name) => document.querySelector('.book-page').dataset.page !== name, { message: 'the next page' }, before);
  }
  if (rows.length > 0) await page.waitFor((name) => document.querySelector(`.book-page[data-page="${name}"]`), { message: `the ${to} page` }, to);
}

/** Close the settings book with its close button. */
export async function closeSettings(page) {
  await page.clickButton('Close', { within: '.modal' });
  await page.waitFor(() => document.querySelector('.modal') === null, { message: 'Settings closed' });
}

/** Open Backups (story KW5) the way a reader does from a book: the More menu, then its row. */
export async function openCopies(page) {
  await page.openDesk();
  await page.waitFor(() => document.querySelector('#desk'), { message: 'the More menu open' });
  await page.evaluate(() => window.__e2e.button('Backups', '#desk')?.scrollIntoView({ block: 'nearest' }));
  await page.clickButton('Backups', { within: '#desk' });
  await page.waitFor(() => document.querySelector('.copies-place .copies-actions'), { message: 'Backups open' });
}

/** In Copies of your words, open a copy file and add from it (story KW3): what it would do is shown first. */
export async function addFromCopy(page, file) {
  await page.setInputFiles('.copies-place .backup-open-input', [file]);
  await page.waitFor(() => window.__e2e.button('Add from this backup') !== null, { message: 'what the copy would do' });
  await page.clickButton('Add from this backup', { within: '.copies-place', reveal: true });
  return page.waitFor(() => document.querySelector('.copies-place .data-row-message')?.textContent ?? null, { message: 'what opening the copy did' });
}
