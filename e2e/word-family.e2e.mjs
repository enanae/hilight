/**
 * The Family page of a word (Ane, 29 Dec 2026, number 17), in the case that began it: 西区 in a book that has many words
 * with 区 "district". The words already read come first, those later in the book are behind their own button, a pressed
 * word is shown on a card over the parts with nothing below it moving, and every circle is in sight in a short window.
 *
 * E2E_SHOTS=<folder> keeps a picture of each state; E2E_THEME=light|sepia|dark picks the colours.
 */
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { epub, paragraphs } from './fixtures/books.mjs';
import { pressWordOfFamily, showFamilyGroup, wordsInCircles } from './lib/word-family.mjs';

export const knownDefects = {};

const shot = (page, name) => (process.env.E2E_SHOTS ? page.screenshot(`${process.env.E2E_SHOTS}/${name}.png`) : null);

/** Chapter one has 西区, 市区 and 区别; chapter two, not read yet, has 山区 and 东区. */
function districts() {
  const path = join(tmpdir(), 'e2e-zh-districts.epub');
  const chapter = (file, title, lines) => ({ file, title, body: `<h2>${title}</h2>\n${paragraphs(lines)}` });
  writeFileSync(
    path,
    epub({
      id: 'e2e-zh-districts',
      title: '城市',
      author: '测试',
      lang: 'zh',
      toc: [{ label: '第一章', href: 'c1.xhtml' }, { label: '第二章', href: 'c2.xhtml' }],
      sections: [
        chapter('c1.xhtml', '第一章', ['他住在市区。', '两个地方有什么区别？', '她想去西区。']),
        chapter('c2.xhtml', '第二章', ['山区很冷。', '东区很热闹。']),
      ],
    }),
  );
  return path;
}

/** The Family page of 西区, from a hold in the book. */
async function openFamily(ctx, size) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.evaluate((theme) => {
    localStorage.setItem('hilight-analysers', JSON.stringify({ zh: 'yes' }));
    localStorage.setItem('hilight-chinese-variant', 'cn');
    if (theme) localStorage.setItem('hilight-theme', theme);
  }, process.env.E2E_THEME ?? null);
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(districts());
  await page.waitFor(() => document.querySelector('.language-pack-progress, [data-hl-finishing]') === null, { message: 'the language pack loaded', timeout: 60_000 });
  const rect = await page.waitFor(() => {
    const box = window.__e2e.words('西区').find((s) => window.__e2e.inView(s))?.getBoundingClientRect();
    const at = box && { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    return at && document.elementFromPoint(at.x, at.y)?.closest('.book-cover') == null ? at : null;
  }, { message: '西区 on the page' });
  await page.longPress(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the word panel of 西区' });
  await page.settled({ atLeast: 400 });
  await page.clickButton('Open in Vocabulary', { within: '.hl-popup' });
  await page.waitFor(() => [...document.querySelectorAll('.vt-tabs [role="tab"]')].some((tab) => tab.textContent.trim() === 'Family'), { message: 'the Family tab' });
  await page.clickButton('Family', { within: '.vt-tabs' });
  await page.waitFor(() => document.querySelector('.vb-tree-relatives .vb-node') !== null, { message: 'the circles' });
  await page.clickButton('区', { within: '.vb-parts', partial: true });
  await page.settled({ atLeast: 300 });
  return page;
}

/** How much of the lowest circle lies under the buttons at the foot of the page, and whether the page scrolls. */
const lowestCircle = (page) =>
  page.evaluate(() => {
    const foot = document.querySelector('.vb-family-groups').getBoundingClientRect().top;
    const lowest = Math.max(...[...document.querySelectorAll('.vb-node')].map((node) => node.getBoundingClientRect().bottom));
    return Math.round(lowest - foot);
  });

/** Where the circles and the three buttons are. */
const placesBelowTheTop = (page) =>
  page.evaluate(() => [...document.querySelectorAll('.vb-node, .vb-family-groups button')].map((el) => Math.round(el.getBoundingClientRect().top)));

export async function theWordsReadComeFirstAndThoseLaterInTheBookHaveTheirOwnButton(ctx) {
  const page = await openFamily(ctx);
  assert.deepEqual(await wordsInCircles(page), ['市区', '区别'], 'the words read, the districts first');
  await shot(page, 'family-read');
  const before = await placesBelowTheTop(page);
  assert.ok(await pressWordOfFamily(page, '市区'));
  await page.waitFor(() => document.querySelector('.vb-family-card-sentence')?.textContent.includes('他住在市区'), { message: 'the sentence read' });
  await page.settled({ atLeast: 300 });
  await shot(page, 'family-card');
  assert.deepEqual(await placesBelowTheTop(page), before, 'nothing below the card moved');
  assert.match(await page.evaluate(() => document.querySelector('.vb-family-card').textContent), /市.*Chapter 1|市.*第一章/u);

  await showFamilyGroup(page, 'Later in this book');
  assert.deepEqual(await wordsInCircles(page), ['山区', '东区'], 'as they come in the book, also a word the family lists do not have');
  assert.ok(await pressWordOfFamily(page, '东区'));
  assert.match(await page.evaluate(() => document.querySelector('.vb-family-card').textContent), /not read yet/);
  await showFamilyGroup(page, 'Not in this book');
  await page.settled({ atLeast: 300 });
  await shot(page, 'family-other');
}

export async function moreWordsComeInTheSameCirclesWithTheButtonUnderTheFinger(ctx) {
  const page = await openFamily(ctx);
  await showFamilyGroup(page, 'Not in this book');
  const more = () => page.evaluate(() => {
    const box = document.querySelector('.vb-node-more').getBoundingClientRect();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2, text: document.querySelector('.vb-node-more').textContent };
  });
  const first = await wordsInCircles(page);
  const start = await more();
  await page.click(start.x, start.y);
  await page.settled({ atLeast: 200 });
  const next = await more();
  assert.deepEqual([next.x, next.y], [start.x, start.y], 'the button stayed where it was pressed');
  const second = await wordsInCircles(page);
  assert.ok(second.length > 0 && second.every((word) => !first.includes(word)), `other words: ${second}`);
}

export async function everyCircleIsInSightInAShortWindow(ctx) {
  for (const [width, height] of [[393, 852], [393, 740], [393, 659], [375, 628]]) {
    const page = await openFamily(ctx, { width, height });
    await showFamilyGroup(page, 'Not in this book');
    await page.settled({ atLeast: 300 });
    await shot(page, `family-${width}x${height}`);
    const hidden = await lowestCircle(page);
    assert.ok(hidden <= 0, `${width}x${height}: ${hidden} px of the lowest circle under the buttons`);
    await page.close();
  }
}
