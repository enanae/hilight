/**
 * Chinese words printed in Traditional and in Simplified characters share a level without the language pack (Ane,
 * 22 Dec 2026, S-3): a reader who marks 書 sees 书 marked too (and 電話 with 电话), at once and after a reload, while a lone 隻 and 只 ("a
 * measure word" and "only") stay apart.
 */
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { epub, paragraphs } from './fixtures/books.mjs';

export const knownDefects = {};

function book() {
  return epub({
    id: 'e2e-zh-both-scripts',
    title: '兩本書',
    author: '测试',
    lang: 'zh',
    toc: [{ label: '第一章', href: 'c1.xhtml' }],
    sections: [{ file: 'c1.xhtml', title: '第一章', body: `<h2>第一章</h2>\n${paragraphs(['書，電話。', '书，电话。', '貓，隻。', '貓，只。'])}` }],
  });
}

async function opened(ctx) {
  const path = join(tmpdir(), 'e2e-zh-both-scripts.epub');
  writeFileSync(path, book());
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-analysers', JSON.stringify({ zh: 'no' })));
  await page.reload();
  await page.openBook(path);
  return { page, path };
}

const levelOf = async (page, word) => (await page.wordRect(word))?.level;

export async function aWordMarkedInTraditionalShowsItsLevelInSimplified(ctx) {
  const { page } = await opened(ctx);
  const before = await levelOf(page, '书');
  await page.markWord('書', 'Known');
  await page.waitFor(() => window.__e2e.words('书')[0]?.dataset.level === window.__e2e.words('書')[0]?.dataset.level, { message: '书 shows the level of 書' });
  assert.notEqual(await levelOf(page, '书'), before, '书 changed with 書');

  await page.markWord('电话', 'Learning');
  await page.waitFor(() => window.__e2e.words('電話')[0]?.dataset.level === window.__e2e.words('电话')[0]?.dataset.level, { message: '電話 shows the level of 电话' });
  assert.notEqual(await levelOf(page, '電話'), before, '電話 changed with 电话');

  await page.markWord('隻', 'Known');
  await page.settled({ atLeast: 300 });
  assert.notEqual(await levelOf(page, '只'), await levelOf(page, '隻'), 'a lone 只 ("only") keeps its own level');

  await page.reload();
  await page.waitFor(() => window.__e2e.words('书').length > 0, { message: 'the book open again' });
  await page.settled({ atLeast: 300 });
  assert.equal(await levelOf(page, '书'), await levelOf(page, '書'), '书 still shows the level of 書 after a reload');
}
