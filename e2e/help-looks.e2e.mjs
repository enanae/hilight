/**
 * Help's card on a marked word lists every look a word can have (R19 Q7): each of the reader's levels in its own
 * colours, an ignored word and a saved phrase, on words of the book's language. (The dotted look of a phrase met in
 * another shape went with the pulled-up word panel, PR 748.)
 */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';

const PHONE = {};
const LAPTOP = { width: 1280, height: 800, mobile: false };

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
    ['Unknown', 'Learning', 'Known', 'Ignored', 'A saved phrase'],
  );
  assert.ok(looks.every((l) => l.lang === 'es'), 'the samples are words of the book\'s language');
  assert.equal(looks[0].sample, 'zorro');
  assert.equal(looks[0].line, 'underline', 'Unknown is underlined');
  assert.equal(looks[3].style, 'dotted', 'an ignored word is dotted');
  assert.equal(looks[4].sample, 'zorro perro', 'a phrase of two words');
}

export async function laptopHelpListsEveryLook(ctx) {
  const looks = await helpLooks(ctx, LAPTOP, ctx.books.japanese, 'laptop-ja');
  assert.equal(looks.length, 5);
  assert.equal(looks[4].sample, '狐犬', 'Japanese runs a phrase together with no space');
}
