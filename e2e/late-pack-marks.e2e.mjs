/**
 * A book whose language pack does not come (no connection, or a pack that stops answering) is shown split by the
 * browser, and is split again by the pack once it has come, after Try again or when the pack is turned on. The pack splits some words otherwise: in Chinese 小明 is 小 + 明
 * and 第一章 is 第一 + 章, in Japanese 第一章 is 第 + 一章. A word the reader marked before the pack came stays the one
 * word they marked, with its level (src/app/marked-without-pack.ts, splitByThePack); the words they did not mark are
 * split by the pack. A Japanese verb stem marked apart from its ending (通 of 通っていた) gives its level to the verb
 * the pack reads there (通る).
 */
import assert from 'node:assert/strict';
import { cutRequests } from './lib/network.mjs';

export const knownDefects = {};
export const timeouts = { aChineseWordMarkedBeforeThePackStaysOneWord: 180_000, aJapaneseWordMarkedBeforeThePackStaysOneWord: 180_000, aJapaneseVerbStemMarkedBeforeThePackMarksTheVerb: 180_000 };

const PACK_TIMEOUT = { timeout: 120_000 };
const wordsShown = () => window.__e2e.words().map((span) => span.dataset.word);
const levelOf = (word) => window.__e2e.words().find((span) => span.dataset.word === word)?.dataset.level ?? null;

/** Open `book` with no connection for the language's pack, mark `marked` Known, then let the pack come with Try again. */
async function markBeforeThePack(ctx, { language, book, packPart, marked, splitByPack }) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.evaluate((code) => localStorage.setItem('hilight-analysers', JSON.stringify({ [code]: 'yes' })), language);
  await page.reload();
  // The browser's own cache stays out of it (see download-cut.e2e.mjs).
  await page.session.send('Network.enable');
  await page.session.send('Network.setCacheDisabled', { cacheDisabled: true });
  const cut = cutRequests(page, packPart);
  await page.openBook(book, { timeout: 60_000 });
  await page.waitFor(() => document.querySelector('.error-toast') || null, { timeout: 60_000, message: 'the message that the pack could not be downloaded' });
  await page.waitFor(() => !document.querySelector('.hl-loading-overlay.first') || null, { timeout: 30_000, message: 'the book shown without the pack' });
  assert.ok((await page.evaluate(wordsShown)).includes(marked), `${marked} is one word as the browser splits it`);
  await page.markWord(marked, 'Known');
  await page.key('Escape');
  cut.restore();
  await page.clickButton('Try again', { within: '.error-toast' });
  await page.waitFor(`window.__e2e.words().some((span) => span.dataset.word === ${JSON.stringify(splitByPack)}) || null`, { ...PACK_TIMEOUT, message: 'the book split by the pack' });
  await page.settled({ atLeast: 1000 });
  return page;
}

export async function aChineseWordMarkedBeforeThePackStaysOneWord(ctx) {
  // 一本 is one word as the browser splits it, 一 + 本 as the pack does: it was not marked.
  const page = await markBeforeThePack(ctx, { language: 'zh', book: ctx.books.chinese, packPart: 'lindera', marked: '小明', splitByPack: '本' });
  const shown = await page.evaluate(wordsShown);
  assert.ok(shown.includes('小明'), `小明 is still one word: ${shown.slice(0, 20).join('|')}`);
  assert.ok(!shown.includes('明'), 'its characters are not words of their own');
  assert.equal(await page.evaluate(levelOf, '小明'), '2', 'with the level the reader gave it');
  await page.close();
}

export async function aJapaneseWordMarkedBeforeThePackStaysOneWord(ctx) {
  // 乗って is 乗 + って as the browser splits it, and 乗る, its dictionary form, as the pack reads it.
  const page = await markBeforeThePack(ctx, { language: 'ja', book: ctx.books.japanese, packPart: 'ipadic', marked: '第一章', splitByPack: '乗る' });
  const shown = await page.evaluate(wordsShown);
  assert.ok(shown.includes('第一章'), `第一章 is still one word: ${shown.slice(0, 20).join('|')}`);
  assert.ok(!shown.includes('一章'), 'not cut in two');
  assert.equal(await page.evaluate(levelOf, '第一章'), '2', 'with the level the reader gave it');
  await page.close();
}

export async function aJapaneseVerbStemMarkedBeforeThePackMarksTheVerb(ctx) {
  // The browser cut 通っていた into 通 + って + い + た; the pack reads it as one word, 通る. The reader marked 通.
  const page = await markBeforeThePack(ctx, { language: 'ja', book: ctx.books.japanese, packPart: 'ipadic', marked: '通', splitByPack: '乗る' });
  const shown = await page.evaluate(wordsShown);
  assert.ok(shown.includes('通る'), `通っていた is read as 通る: ${shown.slice(0, 30).join('|')}`);
  assert.equal(await page.evaluate(levelOf, '通る'), '2', 'with the level the reader gave its stem');
  await page.close();
}
