/**
 * Listen, with the voices a browser really has (Ane, 27 Dec 2026): a Mac's list of voices comes a moment after the page
 * asks for it, and a device with no voice for the language is offered one to download. The browser's voices are
 * replaced by a list that comes late, and the voice's files are held back, so nothing is downloaded.
 */
import assert from 'node:assert/strict';
import { UNREACHABLE } from './lib/network.mjs';

export const knownDefects = {};

const LAPTOP = { width: 1280, height: 800, mobile: false, clickMarks: false };

/** A browser that names `voices` only a moment after it was first asked, and keeps what it is asked to say in window.__said. */
const lateVoices = (voices) => `
  window.__said = [];
  let listed = null;
  const speech = window.speechSynthesis;
  speech.getVoices = () => {
    if (listed) return listed;
    setTimeout(() => {
      listed = ${JSON.stringify(voices)};
      speech.dispatchEvent(new Event('voiceschanged'));
    }, 120);
    return [];
  };
  speech.speak = (utterance) => window.__said.push([utterance.text, utterance.voice?.name ?? null]);
  speech.cancel = () => {};
  window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; this.lang = ''; this.voice = null; } };
  // When a message with a button was first on screen, and when the last press ended.
  addEventListener('click', () => (window.__pressedAt = performance.now()), true);
  new MutationObserver(() => {
    if (!document.querySelector('.action-toast')) window.__messageAt = null;
    else window.__messageAt ??= performance.now();
  }).observe(document, { childList: true, subtree: true });
`;
const voice = (name, lang) => ({ name, lang, localService: true, default: false, voiceURI: name });
const MAC = [voice('Albert', 'en-US'), voice('Eddy (Spanish (Spain))', 'es-ES'), voice('Mónica', 'es-ES'), voice('Paulina', 'es-MX')];

async function openWord(ctx, size, voices) {
  const page = await ctx.newPage(size);
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: lateVoices(voices) });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  const at = await page.evaluate(() => window.__e2e.rect(window.__e2e.words()[0]));
  await page.click(at.x, at.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-low'), { message: 'the word panel' });
  return page;
}

const message = (page) => page.evaluate(() => document.querySelector('.action-toast')?.textContent ?? null);

export async function aMacsOwnVoiceIsUsedThoughItsListComesLate(ctx) {
  const page = await openWord(ctx, LAPTOP, MAC);
  const word = await page.evaluate(() => window.__e2e.words()[0].textContent.trim());
  await page.clickButton('Listen', { within: '.hl-popup' });
  const said = await page.waitFor(() => (window.__said.length > 0 ? window.__said : null), { message: 'the word read aloud' });
  assert.deepEqual(said, [[word, 'Mónica']], 'by the natural Spanish voice, not a machine voice listed before it');
  assert.equal(await message(page), null, 'no voice is offered to a device that has one');
}

async function theDownloadAnswersEachPress(ctx, size) {
  const page = await openWord(ctx, size, [voice('Samantha', 'en-US')]);
  page.holdRequests('hilight-voices');
  page.answerOutside((request) => (request.url.includes('hilight-voices') ? UNREACHABLE : null));
  await page.clickButton('Listen', { within: '.hl-popup' });
  await page.waitFor(() => /There is no Spanish voice on this device/.test(document.querySelector('.action-toast')?.textContent ?? ''), { message: 'the offer of a voice' });
  const waited = await page.evaluate(() => window.__messageAt - window.__pressedAt);
  // It waited a second with nothing pressed, as a message that comes up on its own does (unasked.ts).
  assert.ok(waited < 900, `the offer came ${Math.round(waited)} ms after the press`);

  await page.clickButton('Download', { within: '.action-toast' });
  assert.ok(await page.evaluate(() => window.__e2e.popup() !== null), 'the word, with its Listen, stays open');
  await page.waitFor(() => /Downloading the Supertonic Spanish voice \(0%\)/.test(document.querySelector('.action-toast')?.textContent ?? ''), { timeout: 800, message: 'the download shown at once' });

  // Listen pressed again meanwhile: the download goes on, and is not offered a second time.
  await page.clickButton('Listen', { within: '.hl-popup' });
  await page.settled({ atLeast: 300 });
  assert.match(await message(page), /Downloading the Supertonic Spanish voice/);

  await page.clickButton('Stop', { within: '.action-toast' });
  await page.waitFor(() => document.querySelector('.action-toast') === null, { message: 'the download stopped' });
  assert.deepEqual(await page.evaluate(() => window.__said), [], 'nothing is read in the voice of another language');
}

export async function theVoiceDownloadAnswersEachPressOnALaptop(ctx) {
  await theDownloadAnswersEachPress(ctx, LAPTOP);
}

export async function theVoiceDownloadAnswersEachPressOnAPhone(ctx) {
  await theDownloadAnswersEachPress(ctx, { width: 375, height: 812, mobile: true });
}

