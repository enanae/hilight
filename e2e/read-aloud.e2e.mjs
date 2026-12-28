/**
 * "Read words and phrases aloud when you open them" (Settings → Opening a word; Ane, 17 Dec: as in Vocab
 * Tracker, to tie a Chinese character to its sound). Off for a new reader; once ticked, each word the panel opens on is
 * read aloud, the word Next word steps to included. The browser's voice is replaced by a recorder, so the test hears what would be said,
 * and the browser lists a Spanish voice of its own, so Listen uses it rather than offering HiLight's built-in voice.
 */
import assert from 'node:assert/strict';
import { closeSettings, openSettingsAt } from './lib/settings.mjs';
import { pointsAlong } from './lib/points.mjs';
import { startFromTitlePage } from './lib/before-reading.mjs';

export const knownDefects = {};

const LABEL = 'Read words and phrases aloud when you open them';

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
  await openSettingsAt(page, 'opening');
  const box = await page.evaluate((label) => {
    const name = [...document.querySelectorAll('.book-switch-label')].find((one) => one.textContent === label);
    const input = name && document.getElementById(name.htmlFor);
    return input ? { checked: input.checked, ...window.__e2e.rect(input) } : null;
  }, LABEL);
  assert.ok(box, `Settings → Opening a word has "${LABEL}"`);
  assert.equal(box.checked, false, 'it is off for a new reader');
  await page.click(box.x, box.y);
  assert.equal(await page.evaluate(() => localStorage.getItem('hilight-read-aloud')), 'on', 'the choice is kept');
  await closeSettings(page);

  await tapWord(page, 0);
  const first = await page.evaluate(() => window.__e2e.words()[0].textContent.trim());
  const heard = await page.evaluate(() => window.__said);
  assert.equal(heard.length, 1, `one word read aloud: ${JSON.stringify(heard)}`);
  assert.equal(heard[0].text, first, 'the word as it is printed');
  assert.match(heard[0].lang, /^es/, 'in the book’s language');

  await page.clickButton('Next word', { within: '.hl-popup', partial: true });
  await page.waitFor(() => window.__said.length === 2, { message: 'the next word read aloud' });
}

/*
 * A phrase is read aloud as a word is (Ane, 27 Dec 2026): once, when the reader lets go, and not while words are still
 * being picked.
 */

const LAPTOP = { width: 1280, height: 800, mobile: false };

/** A Spanish book open on a device, with the setting as the reader has it. */
async function openSpanishWith(ctx, { size, readsAloud = true } = {}) {
  const page = await ctx.newPage(size);
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: `${RECORD_SPEECH}; localStorage.setItem('hilight-read-aloud', '${readsAloud ? 'on' : 'off'}');` });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  return page;
}

/** The centres of "casa", "pequeña" and "junto", next to each other in the story (the first "casa" is in the chapter's heading). */
const threeWords = (page) =>
  page.evaluate(() => {
    const words = window.__e2e.words();
    const first = words.findIndex((word, at) => word.textContent === 'casa' && words[at + 1]?.textContent === 'pequeña');
    return words.slice(first, first + 3).map((word) => window.__e2e.rect(word));
  });

const phraseShown = (page, phrase) => page.waitFor((label) => window.__e2e.popupLabel() === label, { message: `the card of "${phrase}"` }, `Phrase: ${phrase}`);

export async function onAPhoneAPhraseIsReadOnceWhenTheFingerIsLifted(ctx) {
  const page = await openSpanishWith(ctx);
  const [first, , last] = await threeWords(page);
  await page.holdFinger(first);
  await page.moveFinger(pointsAlong(first, last).slice(1));
  assert.deepEqual(await said(page), [], 'nothing is read while the finger is still down');
  await page.touch('touchEnd', []);
  await phraseShown(page, 'casa pequeña junto');
  await page.settled();
  assert.deepEqual(await said(page), ['casa pequeña junto'], 'the phrase is read once');
}

export async function onALaptopAPhraseIsReadOnceWhenTheMouseButtonIsLetGo(ctx) {
  const page = await openSpanishWith(ctx, { size: LAPTOP });
  const [first, , last] = await threeWords(page);
  await page.dragMouse(pointsAlong(first, last));
  await phraseShown(page, 'casa pequeña junto');
  await page.settled();
  assert.deepEqual(await said(page), ['casa pequeña junto'], 'the phrase is read once');
}

export async function aPhrasePickedWithShiftAndTheArrowsIsReadOnceShiftIsLetGo(ctx) {
  const page = await openSpanishWith(ctx, { size: LAPTOP });
  const [first] = await threeWords(page);
  await page.longPress(first.x, first.y);
  await page.waitFor(() => window.__said.length === 1, { message: 'the word read as it is opened' });
  await page.key('ArrowRight', { shift: true });
  await page.key('ArrowRight', { shift: true });
  await phraseShown(page, 'casa pequeña junto');
  assert.deepEqual(await said(page), ['casa'], 'the phrase is not read while Shift is held');
  await page.session.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Shift', code: 'ShiftLeft', windowsVirtualKeyCode: 16 });
  await page.waitFor(() => window.__said.length === 2, { message: 'the phrase read once Shift is let go' });
  assert.equal((await said(page))[1], 'casa pequeña junto');
}

export async function aPhraseIsNotReadAloudWhenTheSettingIsOff(ctx) {
  const page = await openSpanishWith(ctx, { size: LAPTOP, readsAloud: false });
  const [first, , last] = await threeWords(page);
  await page.dragMouse(pointsAlong(first, last));
  await phraseShown(page, 'casa pequeña junto');
  await page.settled();
  assert.deepEqual(await said(page), [], 'nothing is read aloud unless the reader asked for it');
}

export async function aPhraseMadeLongerByItsEndIsReadOnceWhenTheEndIsLetGo(ctx) {
  const page = await openSpanishWith(ctx, { size: LAPTOP });
  const [first, second, last] = await threeWords(page);
  await page.dragMouse(pointsAlong(first, second));
  await phraseShown(page, 'casa pequeña');
  const end = await page.waitFor(() => {
    const handle = window.__e2e.root().querySelector('.hl-end-handle-end');
    return handle ? window.__e2e.rect(handle) : null;
  }, { message: 'the handle at the end of the phrase' });
  await page.dragMouse(pointsAlong(end, { x: last.x, y: end.y }));
  await phraseShown(page, 'casa pequeña junto');
  await page.settled();
  assert.deepEqual(await said(page), ['casa pequeña', 'casa pequeña junto'], 'each phrase is read once');
}

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';

/** Safari on an iPhone lets a page speak only once the reader has pressed something: "Start reading" counts, a sliding finger does not. */
export async function onAnIPhoneTheFirstPressReadiesTheSound(ctx) {
  const page = await ctx.newPage({ width: 402, height: 714, mobile: true, titlePage: true });
  await page.session.send('Emulation.setUserAgentOverride', { userAgent: IPHONE });
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: `${RECORD_SPEECH} localStorage.setItem('hilight-read-aloud', 'on');` });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await startFromTitlePage(page);
  assert.deepEqual(await said(page), [''], 'something without a word is said, within the press');
}
