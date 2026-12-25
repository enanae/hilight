#!/usr/bin/env node
/**
 * The check of the live site right after a deploy (deploy.yml, docs/keeping-words-safe.md threat 1). In a fresh
 * browser, as a new reader:
 *
 *   1. waits until the site serves the commit just deployed (its version.json), at most 10 minutes;
 *   2. opens the site: the start page is drawn and the safe start screen is not;
 *   3. starts the starter book, which opens with its words marked;
 *   4. reloads: the book opens again, still without the safe start screen.
 *
 * Exits 1 when the live site is broken, so that the workflow puts the last good version back. Exits 2 when the
 * check could not be made (no browser, or the site never served this commit, so the earlier version is still live):
 * that fails the workflow without a roll back.
 *
 *   node tools/live-check.mjs --url https://enanae.github.io/hilight/ --commit <sha> [--shots <dir>]
 * Needs Playwright (`npm install --no-save playwright-core`) and Chrome: CHROME_PATH, or Playwright's own Chromium.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const args = process.argv.slice(2);
const value = (name, fallback = null) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const url = value('--url');
const commit = value('--commit');
const shots = value('--shots');
if (!url || !commit) {
  console.error('usage: node tools/live-check.mjs --url <site> --commit <sha> [--shots <dir>]');
  process.exit(2);
}

/** The check could not be made: no roll back. */
class CouldNotCheck extends Error {}

const SERVE_WAIT_MS = 10 * 60_000;
const STEP_MS = 60_000;

async function servedCommit() {
  try {
    const response = await fetch(new URL(`version.json?check=${Date.now()}`, url), { cache: 'no-store' });
    return response.ok ? (await response.json()).commit : null;
  } catch {
    return null;
  }
}

async function waitUntilServed() {
  const deadline = Date.now() + SERVE_WAIT_MS;
  let served = null;
  while (Date.now() < deadline) {
    served = await servedCommit();
    if (served === commit) return;
    await sleep(10_000);
  }
  throw new CouldNotCheck(`the site still serves ${served ?? 'no version.json'}, not ${commit}, after ${SERVE_WAIT_MS / 60_000} minutes`);
}

async function main() {
  await waitUntilServed();
  console.log(`The site serves ${commit}.`);
  const { chromium } = await import('playwright-core').catch((error) => {
    throw new CouldNotCheck(`no Playwright: ${error.message}`);
  });
  const browser = await chromium
    .launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {})
    .catch((error) => {
      throw new CouldNotCheck(`no browser: ${error.message}`);
    });
  const errors = [];
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    const shot = async (name) => {
      if (!shots) return;
      mkdirSync(shots, { recursive: true });
      await page.screenshot({ path: join(shots, `${name}.png`) });
    };
    const noSafeStart = async (when) => {
      if (await page.locator('#safe-start-screen').count()) {
        await shot(`safe-start-${when}`);
        throw new Error(`the safe start screen showed ${when}`);
      }
    };

    // Past the browser's and the site's caches: this commit's page.
    await page.goto(new URL(`?live-check=${commit}`, url).href, { waitUntil: 'load', timeout: STEP_MS });
    // Whichever comes first: the start page, or the safe start screen of a version that could not start.
    await page.locator('#upload-area button:has-text("Start with a free book"), #safe-start-screen').first().waitFor({ timeout: STEP_MS });
    await noSafeStart('on the start page');
    await shot('start-page');
    console.log('The start page is drawn.');

    await page.locator('#upload-area').getByRole('button', { name: 'Start with a free book' }).click();
    await page.locator('.reader-area.open').waitFor({ timeout: STEP_MS });
    await page.waitForFunction(() => document.querySelector('.epub-scroller > div')?.shadowRoot?.querySelector('.hl-word'), null, { timeout: STEP_MS });
    await noSafeStart('with the book open');
    await shot('book-open');
    console.log('The starter book opens with its words.');

    await page.reload({ waitUntil: 'load', timeout: STEP_MS });
    await page.locator('.reader-area.open').waitFor({ timeout: STEP_MS });
    await sleep(3000);
    await noSafeStart('after a reload');
    await shot('reopened');
    console.log('The book opens again after a reload.');
    if (errors.length) throw new Error(`errors on the page: ${errors.join(' | ')}`);
  } finally {
    await browser.close();
  }
}

main().then(
  () => console.log('Live check passed.'),
  (error) => {
    if (error instanceof CouldNotCheck) {
      console.error(`Live check COULD NOT RUN: ${error.message}`);
      process.exit(2);
    }
    console.error(`Live check FAILED: ${error.message}`);
    process.exit(1);
  },
);
