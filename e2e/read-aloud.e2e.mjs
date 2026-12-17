/**
 * "Read words aloud when you open them" (Settings → Reading; Ane, 17 Dec: as in Vocab Tracker, to tie a Chinese
 * character to its sound). Off for a new reader; once ticked, each word the panel opens on is read aloud, the word
 * Next word steps to included. The browser's voice is replaced by a recorder, so the test hears what would be said,
 * and the browser lists a Spanish voice of its own, so Listen uses it rather than offering HiLight's built-in voice.
 */
import assert from 'node:assert/strict';
import { openSettingsAt } from './lib/settings.mjs';

export const knownDefects = {};

const LABEL = 'Read words aloud when you open them';

/** Every utterance the page asks the browser to say goes in window.__said instead. */
const RECORD_SPEECH = `
  window.__said = [];
  if (window.speechSynthesis) {
    window.speechSynthesis.speak = (utterance) => window.__said.push({ text: utterance.text, lang: utterance.lang });
    window.speechSynthesis.cancel = () => {};
    const spanish = { name: 'Mónica', lang: 'es-ES', localService: true, default: true, voiceURI: 'Mónica' };
    window.speechSynthesis.getVoices = () => [spanish];
    // The browser's own utterance takes only a voice it listed itself: a plain one, so the made-up voice can be set.
    window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; this.lang = ''; this.voice = null; } };
  }
`;

async function openSpanish(ctx) {
  const page = await ctx.newPage();
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: RECORD_SPEECH });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  return page;
}

async function tapWord(page, nth) {
  const at = await page.evaluate((i) => window.__e2e.rect(window.__e2e.words()[i]), nth);
  await page.click(at.x, at.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-low'), { message: 'the low word panel' });
}

const said = (page) => page.evaluate(() => window.__said.map((one) => one.text));

export async function aNewReaderHearsNothingWhenAWordOpens(ctx) {
  const page = await openSpanish(ctx);
  await tapWord(page, 0);
  assert.deepEqual(await said(page), [], 'nothing is read aloud until the reader asks for it');
}

export async function tickedInSettingsEachOpenedWordIsReadAloud(ctx) {
  const page = await openSpanish(ctx);
  await openSettingsAt(page, 'reading');
  const box = await page.evaluate((label) => {
    const name = [...document.querySelectorAll('.book-switch-label')].find((one) => one.textContent === label);
    const input = name && document.getElementById(name.htmlFor);
    return input ? { checked: input.checked, ...window.__e2e.rect(input) } : null;
  }, LABEL);
  assert.ok(box, `Settings → Reading has "${LABEL}"`);
  assert.equal(box.checked, false, 'it is off for a new reader');
  await page.click(box.x, box.y);
  assert.equal(await page.evaluate(() => localStorage.getItem('hilight-read-aloud')), 'on', 'the choice is kept');
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('.modal .book-tabs'), { message: 'Settings closed' });

  await tapWord(page, 0);
  const first = await page.evaluate(() => window.__e2e.words()[0].textContent.trim());
  const heard = await page.evaluate(() => window.__said);
  assert.equal(heard.length, 1, `one word read aloud: ${JSON.stringify(heard)}`);
  assert.equal(heard[0].text, first, 'the word as it is printed');
  assert.match(heard[0].lang, /^es/, 'in the book’s language');

  await page.clickButton('Next word', { within: '.hl-popup', partial: true });
  await page.waitFor(() => window.__said.length === 2, { message: 'the next word read aloud' });
}
