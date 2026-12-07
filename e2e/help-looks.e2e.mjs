/**
 * Help's card on a marked word lists every look a word can have (R19 Q7): each of the reader's levels in its own
 * colours, an ignored word, a saved phrase and a phrase met in another shape, on words of the book's language.
 */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';

const PHONE = {};
const LAPTOP = { width: 1280, height: 800, mobile: false };

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

async function helpLooks(ctx, size, book, shotName) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  // No Japanese word list download in the test.
  await page.evaluate(() => localStorage.setItem('hilight-analysers', JSON.stringify({ ja: 'no' })));
  await page.openBook(book);
  await page.waitFor(() => !window.__e2e.busy(), { message: 'the book' });
  await page.openPlace('Help');
  await page.clickButton('What the marks mean', { within: '.help-content' });
  await page.waitFor(() => document.querySelector('.help-looks'), { message: 'the looks of a word' });
  const looks = await page.evaluate(() =>
    [...document.querySelectorAll('.help-looks > li')].map((li) => ({
      name: li.querySelector('b')?.textContent ?? '',
      sample: li.querySelector('.help-look-sample')?.textContent ?? '',
      lang: li.querySelector('.help-look-sample')?.getAttribute('lang') ?? '',
      line: getComputedStyle(li.querySelector('.help-look-sample > *')).textDecorationLine,
      style: getComputedStyle(li.querySelector('.help-look-sample > *')).textDecorationStyle,
    })),
  );
  mkdirSync('e2e/.artifacts/help-looks', { recursive: true });
  await page.evaluate(() => document.querySelector('.help-looks').scrollIntoView({ block: 'center' }));
  await page.screenshot(`e2e/.artifacts/help-looks/${shotName}.png`);
  await page.close();
  return looks;
}

export async function phoneHelpListsEveryLookInTheBooksLanguage(ctx) {
  const looks = await helpLooks(ctx, PHONE, ctx.books.spanish, 'phone-es');
  assert.deepEqual(
    looks.map((l) => l.name),
    ['Unknown', 'Learning', 'Known', 'Ignored', 'A saved phrase', 'Another form of a saved phrase'],
  );
  assert.ok(looks.every((l) => l.lang === 'es'), 'the samples are words of the book\'s language');
  assert.equal(looks[0].sample, 'zorro');
  assert.equal(looks[0].line, 'underline', 'Unknown is underlined');
  assert.equal(looks[3].style, 'dotted', 'an ignored word is dotted');
  assert.equal(looks[4].sample, 'zorro perro', 'a phrase of two words');
  assert.equal(looks[5].style, 'dotted', 'a phrase in another shape is dotted');
}

export async function laptopHelpListsEveryLook(ctx) {
  const looks = await helpLooks(ctx, LAPTOP, ctx.books.japanese, 'laptop-ja');
  assert.equal(looks.length, 6);
  assert.equal(looks[4].sample, '狐犬', 'Japanese runs a phrase together with no space');
}
