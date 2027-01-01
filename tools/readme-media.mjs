/**
 * Makes the pictures at the top of README.md, from the real app on a phone-sized screen:
 *   docs/readme/marking.gif  (light) a word's definition opens, it is marked Learning, the next two Known
 *   docs/readme/dark.png     (dark)  the same page afterwards
 *   docs/readme/start.png    the start page with the free starter book
 *   docs/readme/sort.png     Sort words, a few words in
 *   docs/readme/practice.png a Practice card, with its steps (practice-dark.png: the same in dark)
 *   docs/readme/card.png     a word's definition card, the word marked Learning (for the social preview)
 *
 * Needs a built site served by `npx vite preview --port 4173`, ffmpeg, and a network that reaches Wiktionary
 * (the definitions are real). Run: node tools/readme-media.mjs
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// The machine's own Playwright, as the simulated readers' device uses it (e2e/simulated-reader/setups.mjs).
const { chromium, devices } = createRequire(import.meta.url)('playwright');

const APP = 'http://localhost:4173/hilight/';
const OUT = new URL('../docs/readme/', import.meta.url).pathname;
const WIDTH = 480;

/** A phone-sized page on a fresh device, Spanish chosen, with Wiktionary reachable. */
async function newReader(browser, theme, language = 'es') {
  const context = await browser.newContext({ ...devices['iPhone 15'], colorScheme: theme });
  await context.addInitScript(([scheme, code]) => {
    Object.defineProperty(navigator, 'languages', { get: () => ['en-GB', code] });
    localStorage.setItem('hilight-theme', scheme);
  }, [theme, language]);
  // Wiktionary is fetched by Node and handed over, so the browser needs no proxy settings of its own.
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === 'localhost') return route.continue();
    if (!url.hostname.endsWith('wiktionary.org')) return route.abort();
    const started = Date.now();
    // Wiktionary turns away bursts (429): wait and ask again, as a reader's patience would allow.
    let response = await fetch(url);
    for (let attempt = 1; response.status === 429 && attempt <= 4; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 400 * attempt));
      response = await fetch(url);
    }
    if (process.env.DEBUG) console.log(response.status, Date.now() - started, decodeURIComponent(url.href).slice(0, 140));
    return route.fulfill({
      status: response.status,
      headers: { 'content-type': response.headers.get('content-type') ?? 'application/json', 'access-control-allow-origin': '*' },
      body: Buffer.from(await response.arrayBuffer()),
    });
  });
  const page = await context.newPage();
  await page.goto(APP);
  await page.waitForTimeout(1500);
  return page;
}

/** Opens a starter book (Spanish unless told) as a new reader, ready on its first page. */
async function openStarterBook(browser, theme, language = { code: 'es', name: 'Spanish' }) {
  const page = await newReader(browser, theme, language.code);
  await page.getByRole('button', { name: 'Start with a free book' }).click();
  // Japanese, Chinese and Korean books first ask to download their word analyser.
  await page.getByRole('button', { name: 'Download and start reading' }).click({ timeout: 2000 }).catch(() => {});
  await page.waitForTimeout(2500);
  // The "Opened at …" note's close button (the book that needed a download has no such note).
  await page.locator('p, div', { hasText: /^Opened at/ }).last().locator('xpath=..').getByRole('button').last().click({ timeout: 3000 }).catch(() => {});
  await page.waitForTimeout(1500);
  return page;
}

/** Taps through the definition and levels of the first few words. */
async function markWords(page) {
  const tap = async (locator) => {
    await locator.tap();
    await page.waitForTimeout(1500);
  };
  await page.waitForTimeout(800);
  await tap(page.locator('span', { hasText: /^gusta$/ }).nth(1));
  await tap(page.getByRole('button', { name: 'Learning', exact: true }).first());
  await tap(page.getByRole('button', { name: 'Known', exact: true }).first());
  await tap(page.getByRole('button', { name: 'Known', exact: true }).first());
  await tap(page.getByRole('button', { name: 'Close', exact: true }).last());
  await page.waitForTimeout(500);
}

/** Saves the page as a picture WIDTH pixels wide. */
async function saveShot(page, name) {
  const raw = join(mkdtempSync(join(tmpdir(), 'hilight-shot-')), name);
  await page.screenshot({ path: raw });
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', raw, '-vf', `scale=${WIDTH}:-1:flags=lanczos`, join(OUT, name)]);
}

/** Sort words from the starter book, as a reader who knows some Spanish, a few words in. */
async function shootSort(browser) {
  const page = await newReader(browser, 'light');
  await page.getByRole('button', { name: 'Start with a free book' }).click();
  await page.getByRole('button', { name: 'Menu', exact: true }).tap();
  await page.getByText('Sort words', { exact: true }).tap();
  await page.getByText('In the next pages').tap();
  await page.getByRole('button', { name: /^Sort 5 words/ }).tap();
  await page.waitForTimeout(2500);
  for (const answer of ['Known', 'Learning', 'Known']) {
    await page.getByRole('button', { name: answer, exact: true }).tap();
    await page.waitForTimeout(900);
  }
  await saveShot(page, 'sort.png');
}

/** The word as it stands in the text (not in the chapter's title). */
const wordInText = (page, word) => page.locator('span', { hasText: new RegExp(`^${word}$`) }).last();

/** Marks each word Learning from its definition card, closing the card and the Undo message after each. */
async function markLearning(page, words) {
  for (const word of words) {
    await wordInText(page, word).tap();
    await page.waitForTimeout(1500);
    await page.getByRole('button', { name: 'Learning', exact: true }).first().tap();
    await page.waitForTimeout(600);
    await page.getByRole('button', { name: 'Close', exact: true }).last().tap();
    await page.getByRole('button', { name: 'Dismiss' }).first().click().catch(() => {});
    await page.waitForTimeout(600);
  }
}

/** Words with short, plain definitions, so a Practice card shows three clean choices. */
const PRACTICE_WORDS = ['hermana', 'madre', 'abuela'];

/** The definition card of a word marked Learning, with nothing else on screen. */
async function shootLearningCard(browser, theme, name) {
  const page = await openStarterBook(browser, theme);
  await markLearning(page, PRACTICE_WORDS);
  await wordInText(page, PRACTICE_WORDS[0]).tap();
  await page.waitForTimeout(1500);
  await saveShot(page, name);
}

const JAPANESE = { code: 'ja', name: 'Japanese' };

/** The small definition card of a Japanese word just marked Learning: mark it, then step back to it. */
/** Words on the first Japanese page a reader is still learning; the rest of the page they know. */
const JAPANESE_LEARNING = ['暮方', '雨やみ', '丹塗', '円柱', 'きりぎりす', '朱雀', '烏帽子', '地震', '饑饉'];
const JAPANESE_CARD_WORD = '下人';

/** The open definition card's word. */
const cardWord = (page) => page.locator('.word-panel-low-word').first().innerText().then((text) => text.trim());

/**
 * The small definition card of a Japanese word just marked Learning, on a page mostly known: steps through the
 * page's words from the first one, then marks the card's word and steps back to it.
 */
async function shootJapaneseCard(browser, theme, name) {
  const page = await openStarterBook(browser, theme, JAPANESE);
  await page.locator('span', { hasText: /^或$/ }).first().tap();
  await page.waitForTimeout(1200);
  for (let i = 0; i < 90; i += 1) {
    const word = await cardWord(page);
    if (word.startsWith('災')) break;
    const choice = word === JAPANESE_CARD_WORD ? 'Next word' : JAPANESE_LEARNING.includes(word) ? 'Learning' : 'Known';
    await page.getByRole('button', { name: choice, exact: true }).first().tap();
    await page.waitForTimeout(350);
  }
  await page.getByRole('button', { name: 'Close', exact: true }).last().tap();
  await page.waitForTimeout(800);
  await page.locator('span', { hasText: new RegExp(`^${JAPANESE_CARD_WORD}$`) }).first().tap();
  await page.waitForTimeout(2500);
  await page.getByRole('button', { name: 'Learning', exact: true }).first().tap();
  await page.waitForTimeout(800);
  await page.getByRole('button', { name: 'Previous word' }).tap();
  await page.waitForTimeout(1000);
  await page.getByRole('button', { name: 'Show definition' }).tap().catch(() => {});
  await page.waitForTimeout(3000);
  // The Undo message, so the card stands alone.
  await page.getByRole('button', { name: /^Undo / }).locator('xpath=..').getByRole('button', { name: 'Dismiss' }).tap({ timeout: 2000 });
  await page.waitForTimeout(800);
  await saveShot(page, name);
}

/** The first Practice card for the words above, from all saved words. */
async function shootPractice(browser, theme, name) {
  const page = await openStarterBook(browser, theme);
  await markLearning(page, PRACTICE_WORDS);
  await page.getByRole('button', { name: 'Menu' }).tap();
  await page.getByRole('button', { name: 'Practice', exact: true }).tap();
  await page.getByRole('button', { name: /to practise today/ }).tap();
  await page.getByRole('button', { name: /^Start with/ }).tap();
  await page.waitForTimeout(3500);
  await saveShot(page, name);
}

/** Runs `act` while taking screenshots back to back, then joins them into a GIF that keeps their real timing. */
async function recordGif(page, act, file) {
  const folder = mkdtempSync(join(tmpdir(), 'hilight-gif-'));
  const frames = [];
  let recording = true;
  const recorder = (async () => {
    while (recording) {
      const path = join(folder, `${String(frames.length).padStart(4, '0')}.png`);
      const takenAt = Date.now();
      await page.screenshot({ path });
      frames.push({ path, takenAt });
    }
  })();
  await act();
  recording = false;
  await recorder;
  const list = frames.map((frame, i) => {
    const seconds = ((frames[i + 1]?.takenAt ?? frame.takenAt + 1500) - frame.takenAt) / 1000;
    return `file '${frame.path}'\nduration ${seconds}\n`;
  });
  writeFileSync(join(folder, 'frames.txt'), `${list.join('')}file '${frames.at(-1).path}'\n`);
  const filter = `fps=15,scale=${WIDTH}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle`;
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', join(folder, 'frames.txt'), '-vf', filter, file]);
}

const browser = await chromium.launch();
const light = await openStarterBook(browser, 'light');
await recordGif(light, () => markWords(light), join(OUT, 'marking.gif'));
const dark = await openStarterBook(browser, 'dark');
await markWords(dark);
await saveShot(dark, 'dark.png');
await saveShot(await newReader(browser, 'light'), 'start.png');
await shootSort(browser);
await shootPractice(browser, 'light', 'practice.png');
await shootPractice(browser, 'dark', 'practice-dark.png');
await shootJapaneseCard(browser, 'light', 'card.png');
await browser.close();
console.log(`Wrote the pictures in ${OUT}`);
