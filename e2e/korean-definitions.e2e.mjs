/**
 * Korean words whose definitions were wrong or missing in the word panel (Ane, 15 Dec 2026):
 *  - 날아오다 showed "to fly", which is 날다: Wiktionary's line is "to fly (here) (towards a destination)", and the short
 *    line dropped every bracket. A short bracket that is part of the meaning, such as "(here)", now stays.
 *  - 천운 showed "good", read off the sentence's translation, and 부지하다 "No definition found": neither Wiktionary nor
 *    the Korean Learners' Dictionary has them. Kengdic's definitions fill such words (word-glosses.ts).
 * The dictionary is a stand-in: Wiktionary has 날아오다 as it has it, and nothing else, as it has neither of the others.
 * The sentences are written for the test.
 */
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { epub, paragraphs } from './fixtures/books.mjs';

export const knownDefects = {};
export const timeouts = { koreanWordsHaveTheirOwnDefinitions: 240_000 };

const SENTENCES = ['새 한 마리가 우리 쪽으로 날아오고 있었다.', '그는 겨우 목숨만 부지한 채 달아났다.', '그가 살아남은 것은 정말로 천운이었다.'];

function book() {
  return epub({
    id: 'e2e-ko-definitions',
    title: '하루',
    author: 'Test E2E',
    lang: 'ko',
    toc: [{ label: '하나', href: 'c1.xhtml' }],
    sections: [{ file: 'c1.xhtml', title: '하나', body: `<h2>하나</h2>\n${paragraphs(SENTENCES)}` }],
  });
}

/** Wiktionary's definition of 날아오다, as its definition address gives it: "(here)" in the text, the explanation from {{gloss}}. */
const FLY_HERE =
  'to <a rel="mw:WikiLink" href="/wiki/fly" title="fly">fly</a> (here) <span class="gloss-brac">(</span><span class="gloss-content">towards a destination</span><span class="gloss-brac">)</span>';

function dictionary(request) {
  const url = new URL(request.url);
  if (!url.hostname.endsWith('wiktionary.org')) return null;
  if (request.method === 'OPTIONS') return [204, ''];
  const word = decodeURIComponent(url.pathname.split('/').pop());
  if (url.pathname.includes('/page/definition/') && word === '날아오다') {
    return [200, JSON.stringify({ ko: [{ partOfSpeech: 'Verb', language: 'Korean', definitions: [{ definition: FLY_HERE }] }] })];
  }
  return [404, JSON.stringify({ title: 'Not found.' })];
}

/** The definitions on the low panel's lines for the word tapped. */
async function lineOf(page, text, shot) {
  await page.tapOutsidePopup().catch(() => {});
  await page.settled({ atLeast: 300 });
  const word = await page.wordRect(text, 0);
  await page.click(word.x, word.y);
  await page.waitFor(() => (window.__e2e.popup() && !/Looking up/.test(window.__e2e.popup().textContent) ? true : null), { timeout: 20_000, message: `the panel of ${text}` });
  await page.settled({ atLeast: 800 });
  if (process.env.KO_SHOTS) await page.screenshot(join(process.env.KO_SHOTS, `${shot}.png`));
  return page.evaluate(() => [...window.__e2e.popup().querySelectorAll('.word-panel-low-gloss')].map((gloss) => gloss.textContent.trim()).join(' | '));
}

export async function koreanWordsHaveTheirOwnDefinitions(ctx) {
  const path = join(ctx.tempDir(), 'e2e-ko-definitions.epub');
  writeFileSync(path, book());
  const page = await ctx.newPage({ width: 375, height: 812, mobile: true });
  page.answerOutside(dictionary);
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-analysers', JSON.stringify({ ko: 'yes' })));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(path, { timeout: 30_000 });
  await page.waitFor(() => document.querySelector('.language-pack-progress, [data-hl-finishing]') === null, { timeout: 120_000, message: 'the Korean language pack ready' });
  await page.waitFor(() => window.__e2e.words('날아오고').length > 0 || null, { timeout: 30_000, message: 'the words split' });

  const flying = await lineOf(page, '날아오고', '1-nal-a-o-go');
  assert.match(flying, /^to fly \(here\)$/, `날아오다 keeps "(here)": ${flying}`);
  const luck = await lineOf(page, '천운이었다', '2-cheon-un');
  assert.match(luck, /destiny, fortune/, `천운 has its own definition: ${luck}`);
  assert.doesNotMatch(luck, /\bgood\b/, '천운 is not read off the translation');
  const keep = await lineOf(page, '부지한', '3-buji-han');
  assert.match(keep, /to stick it out/, `부지하다 has a definition: ${keep}`);
}
