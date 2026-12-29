/**
 * The offer of the sentence translation for better definitions (Ane, 11 Dec 2026). A reader whose translation needs a
 * download looks a word up; the next chapter end asks once "Download offline translation for Spanish?", and Download fetches
 * it there and says so in the card. With a stand-in for the browser's own translator that needs a download first.
 * SHOT_DIR=<dir> saves the card asking and answered; E2E_THEME=dark takes them in dark.
 */
import assert from 'node:assert/strict';
import { join } from 'node:path';

export const knownDefects = {};

const PHONE = { width: 375, height: 812, mobile: true };

/** A browser translator whose language pair must be downloaded first; it is there once created. */
const TRANSLATOR = `
  let downloaded = false;
  globalThis.Translator = {
    availability: async () => (downloaded ? 'available' : 'downloadable'),
    create: async ({ monitor } = {}) => {
      const target = new EventTarget();
      monitor?.(target);
      for (const loaded of [0.3, 0.7, 1]) {
        await new Promise((resolve) => setTimeout(resolve, 150));
        const event = new Event('downloadprogress');
        event.loaded = loaded;
        target.dispatchEvent(event);
      }
      downloaded = true;
      return { translate: async (text) => text };
    },
  };
`;

const shot = (page, name) => (process.env.SHOT_DIR ? page.screenshot(join(process.env.SHOT_DIR, `${name}.png`)) : null);

export async function phoneChapterEndOffersTheTranslationOnceAfterALookUp(ctx) {
  const page = await ctx.newPage(PHONE);
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: TRANSLATOR });
  await page.goto(ctx.appUrl);
  if (process.env.E2E_THEME) {
    await page.evaluate((theme) => localStorage.setItem('hilight-theme', theme), process.env.E2E_THEME);
    await page.reload();
  }
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book' });
  const word = await page.wordRect('casa', 0, { scroll: true });
  assert.ok(word, '"casa" is in the book');
  await page.longPress(word.x, word.y);
  await page.waitFor(() => document.querySelector('.word-panel-low-line'), { message: 'the low word panel' });
  await page.key('Escape');
  await page.evaluate(() => {
    const s = window.__e2e.scroller();
    s.scrollTop = s.scrollHeight;
  });
  await page.settled({ atLeast: 300 });
  const asked = await page.waitFor(() => window.__e2e.root().querySelector('.hl-request')?.textContent ?? null, { message: 'the offer at the chapter end' });
  assert.match(asked, /Download offline translation for Spanish\?/);
  assert.match(asked, /HiLight then picks the definition that fits the sentence each word is in\./);
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-request').scrollIntoView({ block: 'center' }));
  await page.settled({ atLeast: 300 });
  await shot(page, 'chapter-end-asks');
  const button = await page.evaluate(() => {
    const b = [...window.__e2e.root().querySelectorAll('.hl-request button')].find((x) => x.textContent.trim() === 'Download');
    return b ? window.__e2e.rect(b) : null;
  });
  assert.ok(button, 'the card has Download');
  await page.click(button.x, button.y);
  const said = await page.waitFor(
    () => {
      const text = window.__e2e.root().querySelector('.hl-request-done')?.textContent ?? '';
      return /is downloaded/.test(text) ? text : null;
    },
    { message: 'the card says the translation is downloaded', timeout: 8000 },
  );
  assert.match(said, /Offline translation for Spanish is downloaded\./);
  await page.settled({ atLeast: 300 });
  await shot(page, 'chapter-end-downloaded');
  const stored = await page.evaluate(() => localStorage.getItem('hilight-translation-invite'));
  assert.deepEqual(JSON.parse(stored), { es: 'yes' }, 'it never asks again for Spanish');
  await page.close();
}
