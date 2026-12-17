/**
 * Makes public/preview.png, the picture a link to HiLight shows when it is shared (Open Graph, 1200 × 630):
 * the real reading screen, light scheme, with the Spanish starter book and a few words marked, so the picture
 * shows the three looks a word can have (known: plain, learning: highlighted, unknown: underlined).
 *
 * Run against a built site served by `npx vite preview --port 4173`:  node tools/preview-image.mjs
 */
import { createRequire } from 'node:module';

// The machine's own Playwright, as the browser tests use it (e2e/simulated-reader-setups.mjs).
const { chromium } = createRequire(import.meta.url)('playwright');

const APP = 'http://localhost:4173/hilight/';
const OUT = new URL('../public/preview.png', import.meta.url).pathname;
/** Each word and how many clicks it gets: 1 marks it Learning, 2 marks it Known. */
const MARKS = [['Me', 2], ['gusta', 1], ['leer', 2], ['Para', 2], ['quién', 1], ['puedo', 2], ['Mi', 2]];

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1, colorScheme: 'light' });
await context.addInitScript(() => {
  Object.defineProperty(navigator, 'languages', { get: () => ['en-GB', 'es'] });
  localStorage.setItem('hilight-theme', 'light');
});
// Only the app itself: no dictionary or visit count.
await context.route('**/*', (route) => (new URL(route.request().url()).hostname === 'localhost' ? route.continue() : route.abort()));
const page = await context.newPage();

await page.goto(APP);
await page.getByRole('button', { name: 'Start with this book' }).click();
await page.getByRole('button', { name: 'New to Spanish' }).click();
// The offline message lies over the setup page's button on a short window: dismiss it first.
await page.waitForTimeout(1000);
for (const close of await page.locator('.message-line [aria-label="Dismiss"], .message-line [aria-label="Close"]').all()) await close.click().catch(() => {});
// "Before you start" (sort-first.tsx), then the book's title page.
await page.locator('.before-open').click();
await page.getByRole('button', { name: 'Start reading' }).click().catch(() => {});
for (const [word, clicks] of MARKS) {
  // The second match, in the text itself.
  const element = page.locator('span', { hasText: new RegExp(`^${word}$`) }).nth(1);
  for (let i = 0; i < clicks; i++) {
    await element.click();
    await page.waitForTimeout(300);
  }
}
// Close the opening note and the offline message once they have appeared, and let them fade.
await page.mouse.click(1150, 300);
await page.waitForTimeout(1000);
for (const close of await page.locator('[aria-label="Close"], [aria-label="Dismiss"]').all()) await close.click().catch(() => {});
await page.waitForTimeout(1000);
// The chapter from its heading: marking the words scrolls the page on to the chapter's end.
await page.evaluate(() => document.querySelector('.epub-scroller')?.scrollTo(0, 0));
await page.waitForTimeout(800);
await page.screenshot({ path: OUT });
await browser.close();
console.log(`Wrote ${OUT}`);
