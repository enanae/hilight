/**
 * Layout slips the simulated readers of round R21 met, each checked where the reader met it:
 *
 * - A key's chip on a main button (Sort's "Review before saving" Save) is drawn in the button's own text colour, not
 *   the page's ink on the button's ink (daniel-6, inspect-12).
 * - The answer's message line in Practice ("casa: Knew it", Undo) covers neither the answer buttons nor the last line
 *   of the sentence: the page keeps the line's height free at its end (priya-6, kasia-19).
 * - Settings > Reading on a phone: "Levels and how they look" wraps beside its "Aa" samples instead of running under
 *   them (hana-14, priya-15, inspect-12).
 */
import assert from 'node:assert/strict';
import { openSettingsAt } from './lib/settings.mjs';
import { openFullReader, openPlace, PHONE, settle } from './lib/full-reader.mjs';

/** Written for the settings tests started with before 7 Dec 2026 (a tap changes the level): see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

const DESKTOP = { width: 1280, height: 800, mobile: false };

const overlaps = (a, b) => a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5;

async function openSpanish(ctx, size) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book' });
  return page;
}

export async function desktopKeyChipOnSaveIsReadable(ctx) {
  const page = await openSpanish(ctx, DESKTOP);
  await page.openPlace('Sort words');
  await page.waitFor(() => document.querySelector('.sort')?.innerText.includes('Which words'), { message: 'the start screen' });
  await page.clickButton('In the next pages', { partial: true });
  await page.key('Enter');
  await page.waitFor(() => document.querySelector('.sort')?.innerText.includes('Know it'), { message: 'the first card' });
  for (const key of ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight']) await page.key(key);
  await page.waitFor(() => document.querySelector('.sort')?.innerText.includes('Review before saving'), { message: 'the check' });
  const chips = await page.evaluate(() =>
    // Its colours, whether or not this Chrome counts as having a mouse (the chip shows only with one).
    [...document.querySelectorAll('.sort .btn-primary .key-chip')].map((chip) => ({ chip: getComputedStyle(chip).color, button: getComputedStyle(chip.closest('.btn-primary')).color, text: chip.textContent })),
  );
  assert.ok(chips.length > 0, 'a key chip on the main button');
  for (const c of chips) assert.equal(c.chip, c.button, `the "${c.text}" chip is in the button's own text colour`);
  await page.close();
}

export async function phoneAnswerLineCoversNothing(ctx) {
  // The well-used reader, whose cards carry the book's long sentences, at the size of Priya's phone. A card whose
  // three choices stand in the band leaves its sentence little room, so the line has nothing empty to sit over.
  const page = await openFullReader(ctx, { width: 393, height: 659 });
  await openPlace(page, 'Practice', '.practice-content[open]');
  await page.evaluate(() => document.querySelector('.practice-content .btn-primary').click());
  await page.waitFor(() => document.querySelector('.practice-dots'), { message: 'a session' });
  await settle(page);
  for (let i = 0; i < 20; i++) {
    if (await page.evaluate(() => document.querySelector('.practice-end-title'))) break;
    if (await page.evaluate(() => document.querySelectorAll('.practice-choice').length > 0)) {
      await page.key('1');
      await page.waitFor(() => document.querySelector('.practice-choice.right'), { message: 'the right meaning shown' });
      await page.key('Enter');
    } else {
      await page.clickButton('Show the', { within: '.practice', partial: true }).catch(() => page.key(' '));
      await page.clickButton('Knew it', { within: '.practice', partial: true });
    }
    await page.waitFor(() => document.querySelector('.slip-area .message-line'), { message: "the answer's message line" });
    await page.settled({ atLeast: 300 });
    const seen = await page.evaluate(() => {
      const box = (el) => (el ? (({ left, right, top, bottom }) => ({ left, right, top, bottom }))(el.getBoundingClientRect()) : null);
      // The page scrolled to its end, as a reader looking for the sentence's last line would.
      for (const el of document.querySelectorAll('.practice-content, .practice-content *')) if (el.scrollHeight > el.clientHeight + 1 && getComputedStyle(el).overflowY !== 'visible') el.scrollTop = el.scrollHeight;
      const line = box(document.querySelector('.slip-area .message-line'));
      const buttons = [...document.querySelectorAll('.practice-content .practice-actions button')].map(box);
      const sentence = document.querySelector('.practice-content .practice-sentence');
      let last = null;
      if (sentence) {
        const range = document.createRange();
        range.selectNodeContents(sentence);
        const rects = [...range.getClientRects()].filter((r) => r.width > 0);
        last = rects.length ? box({ getBoundingClientRect: () => rects.at(-1) }) : null;
      }
      return { line, buttons, last };
    });
    if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/r21-answer-line-${i}.png`);
    seen.choices = await page.evaluate(() => document.querySelectorAll('.practice-choice').length);
    assert.ok(seen.line, 'the message line is shown');
    for (const b of seen.buttons) assert.ok(!overlaps(seen.line, b), `the message line leaves the answer buttons clear: ${JSON.stringify(seen)}`);
    if (seen.last) assert.ok(!overlaps(seen.line, seen.last), `the message line leaves the sentence's last line clear: ${JSON.stringify(seen)}`);
  }
  await page.close();
}

export async function phoneLevelsRowNameBesideItsSamples(ctx) {
  // The well-used reader has six levels, so six "Aa" samples.
  const page = await openFullReader(ctx, PHONE);
  await openSettingsAt(page, 'reading');
  const row = await page.waitFor(() => {
    const samples = document.querySelector('.settings-level-samples');
    const label = samples?.closest('.settings-row-page')?.querySelector('.settings-row-label');
    if (!label) return null;
    const range = document.createRange();
    range.selectNodeContents(label);
    const words = [...range.getClientRects()].filter((r) => r.width > 0).map(({ left, right, top, bottom }) => ({ left, right, top, bottom }));
    const s = samples.getBoundingClientRect();
    return { words, samples: { left: s.left, right: s.right, top: s.top, bottom: s.bottom }, text: label.textContent };
  }, { message: 'the levels row' });
  assert.match(row.text, /Levels and how they look/);
  for (const w of row.words) assert.ok(!overlaps(w, row.samples), `"${row.text}" stays clear of its samples: ${JSON.stringify(row)}`);
  await page.close();
}
