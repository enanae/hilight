/**
 * Definitions keep coming when Wiktionary's REST definition address stops answering (launch checklist S11, sprint
 * story 2.3): the app reads the word's page through the Action API instead, and leaves the REST address alone for a
 * while once the page has answered (src/dictionary/definition-endpoint.ts). The pages are made from the canned
 * definitions (pageAnswer in lib/network.mjs).
 */
import assert from 'node:assert/strict';
import { pageAnswer, UNREACHABLE } from './lib/network.mjs';

export const knownDefects = {};

const PHONE = { width: 375, height: 812, mobile: true };
const DEFINITION_PATH = '/api/rest_v1/page/definition/';

/** A phone page whose REST definition address is blocked; `asked` counts the requests that tried it. */
async function openWithTheRestAddressBlocked(ctx) {
  const page = await ctx.newPage(PHONE);
  const asked = { rest: 0, page: 0 };
  page.answerOutside((request) => {
    const url = new URL(request.url);
    if (url.hostname !== 'en.wiktionary.org' || request.method !== 'GET') return null;
    if (url.pathname.startsWith(DEFINITION_PATH)) {
      asked.rest++;
      return UNREACHABLE;
    }
    if (url.pathname !== '/w/api.php') return null;
    asked.page++;
    const [status, body] = pageAnswer(url, ctx.fixtures);
    return [status, JSON.stringify(body)];
  });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  return { page, asked };
}

async function definitionOf(page, word, expected) {
  if (await page.evaluate(() => window.__e2e.popup() !== null)) await page.tapOutsidePopup();
  const rect = await page.wordRect(word, 0, { scroll: true });
  assert.ok(rect, `"${word}" is in the book`);
  await page.longPress(rect.x, rect.y);
  await page.waitFor(
    (pattern) => new RegExp(pattern).test(window.__e2e.popup()?.textContent ?? ''),
    { message: `the word panel shows "${expected.source}" for ${word}`, timeout: 8000 },
    expected.source,
  );
}

export async function phoneShowsDefinitionsWithTheRestAddressBlocked(ctx) {
  const { page, asked } = await openWithTheRestAddressBlocked(ctx);
  await definitionOf(page, 'casa', /house/);
  // A form and its dictionary form, which takes a lookup of its own.
  await definitionOf(page, 'hablaba', /speak/);
  assert.ok(asked.page > 0, 'the page was read');
  const restAfterTheFirstWords = asked.rest;
  await definitionOf(page, 'decir', /to say/);
  assert.equal(asked.rest, restAfterTheFirstWords, 'the REST address is left alone once the page has answered in its place');
  await page.close();
}
