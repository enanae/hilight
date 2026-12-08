/**
 * Scratch tool (thread "Fix Something went wrong in the Korean book", 8 Dec 2026): walk the Korean starter
 * book in WebKit at iPhone size against a HiLight site, tapping and marking words, and print every page
 * error, console error and the "Something went wrong" message with what led up to it.
 *
 *   node tools/ko-error-repro/webkit-walk.mjs [siteUrl]     (default https://enanae.github.io/hilight/)
 * Needs Playwright's WebKit: `npx playwright install webkit`.
 */
import { webkit, devices } from 'playwright';
import { fileURLToPath } from 'node:url';

const SITE = process.argv[2] ?? 'https://enanae.github.io/hilight/';
const BOOK = fileURLToPath(new URL('../../public/starters/ko.epub', import.meta.url));
const WORDS_CH1 = ['나무꾼', '금도끼', '연못가에서', '도끼를', '물귀신이', '탄식을', '어여쁜'];
const WORDS_CH2 = ['지혜', '나무꾼', '호랑이', '담배', '숲속에서', '듯이', '벌리고', '나무꾼이', '형님', '소리에'];

const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const browser = await webkit.launch();
const context = await browser.newContext({ ...devices['iPhone 15 Pro'] });
const page = await context.newPage();
page.on('pageerror', (e) => log('PAGEERROR', e.name, e.message, '\n', e.stack));
page.on('console', (m) => {
  if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) log('CONSOLE', m.text());
});
const wentWrong = async () => (await page.locator('text=Something went wrong').count()) > 0;
const step = async (what) => log(what, (await wentWrong()) ? '  <<< SOMETHING WENT WRONG SHOWING' : '');

await page.goto(SITE);
await page.evaluate(() => localStorage.setItem('hilight-analysers', JSON.stringify({ ko: 'yes' })));
await page.reload();
await page.locator('input[type="file"][accept*=".epub"]').setInputFiles(BOOK);
await page.locator('.hl-word').first().waitFor({ timeout: 60_000 });
await page.waitForFunction(() => !document.querySelector('.language-pack-progress'), null, { timeout: 180_000 });
await page.waitForTimeout(2000);
await step('book open, words split');

async function tapAndMark(text) {
  const word = page.locator('.hl-word', { hasText: text }).first();
  if (!(await word.count())) return log('no word', text);
  await word.scrollIntoViewIfNeeded();
  await word.tap();
  await page.waitForTimeout(2500);
  await step(`tapped ${text}`);
  const unknown = page.locator('[role=dialog] button[aria-label*="Unknown"]').first();
  if (await unknown.count()) {
    await unknown.tap();
    await page.waitForTimeout(2500);
    await step(`marked ${text} Unknown`);
  }
  const close = page.locator('[role=dialog] button[aria-label="Close"]').first();
  if (await close.count()) await close.tap().catch(() => {});
  await page.waitForTimeout(800);
}

for (const w of WORDS_CH1) await tapAndMark(w);
await page.locator('text=Next chapter').first().tap();
await page.waitForTimeout(3000);
await step('next chapter');
for (const w of WORDS_CH2) await tapAndMark(w);
// The word's page in Vocabulary, with its tabs, for the last few words.
await page.screenshot({ path: '/tmp/ko-webkit-end.png' });
await step('end');
await browser.close();
