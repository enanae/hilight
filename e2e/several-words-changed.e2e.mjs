/**
 * R21 design A, "see every word": a change of several words at once names the first and the count on the message
 * line ("homme and 3 more: Known"), and "See 4" opens the list of them, each with its level before and after and an
 * Undo of its own (lucia-1, priya-4, stefan-10, hana-6, rosa-6: "Undo 9 words" with no way to see which).
 */
import assert from 'node:assert/strict';

export const knownDefects = {};

const LAPTOP = { width: 1280, height: 800, mobile: false };
const PHONE = {};
const settle = (page, ms = 300) => page.settled({ atLeast: ms });
const shot = (page, name) => (process.env.E2E_SHOTS ? page.screenshot(`${process.env.E2E_SHOTS}/${name}.png`) : null);

async function openBook(ctx, size) {
  const page = await ctx.newPage(size);
  const theme = process.env.E2E_THEME;
  if (theme) await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('hilight-theme', ${JSON.stringify(theme)}); } catch {}` });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book' });
  await settle(page);
  return page;
}

const lineText = (page) =>
  page.evaluate(() => {
    const line = [...document.querySelectorAll('.message-line')].find((el) => window.__e2e.visible(el));
    return line ? window.__e2e.text(line.querySelector('.message-line-text')).replace(/^Aa/, '').trim() : null;
  });

/** The list's rows: each word and whether it still has its Undo. */
const listRows = (page) =>
  page.evaluate(() => [...document.querySelectorAll('.changed-list-row')].map((row) => ({ word: row.querySelector('.changed-list-word').textContent, undo: row.querySelector('.changed-list-undo') !== null })));

async function markChapterAndList(ctx, name, size) {
  {
    const page = await openBook(ctx, size);
    await page.key('k');
    await page.waitFor(() => document.querySelector('.message-line-act'), { message: 'See N on the line' });
    const text = await lineText(page);
    const match = /^(\S+) and (\d+) more: Known$/.exec(text);
    assert.ok(match, `the line names the first word and the count: ${text}`);
    const count = Number(match[2]) + 1;
    const see = await page.evaluate(() => document.querySelector('.message-line-act').textContent.trim());
    assert.equal(see, `See ${count}`, 'one action on the line: See N');
    assert.equal(await page.evaluate(() => document.querySelector('.message-line .undo-button')), null, 'no Undo on the line beside See');
    await settle(page, 200);
    await shot(page, `several-${name}-line`);

    await page.clickButton(`See ${count}`);
    await page.waitFor(() => document.querySelector('.changed-list'), { message: 'the list' });
    await settle(page, 400);
    await shot(page, `several-${name}-list`);
    assert.equal(await page.evaluate(() => document.querySelector('.changed-list-title').textContent), `${count} words changed`);
    const rows = await listRows(page);
    assert.equal(rows.length, count, 'every word is in the list');
    assert.equal(rows[0].word, match[1], 'the first word named comes first');

    // One word taken back on its own.
    const first = rows[0].word;
    await page.clickButton(`Undo ${first}`, { within: '.changed-list' });
    await page.waitFor((w) => window.__e2e.words().filter((s) => s.dataset.word === w).every((s) => s.dataset.level === '0'), { message: `${first} back to Unknown` }, first);
    assert.equal((await listRows(page))[0].undo, false, 'its Undo is gone');
    const second = rows[1].word;
    assert.ok(await page.evaluate((w) => window.__e2e.words().some((s) => s.dataset.word === w && s.dataset.level === '2'), second), 'the others stay Known');

    // The rest at once: the list closes.
    await page.clickButton(`Undo all ${count - 1}`, { within: '.changed-list' });
    await page.waitFor(() => document.querySelector('.changed-list') === null, { message: 'the list closes' });
    await page.waitFor((w) => window.__e2e.words().filter((s) => s.dataset.word === w).every((s) => s.dataset.level === '0'), { message: `${second} back to Unknown` }, second);
    await page.close();
  }
}

export async function laptopMarkingAChapterKnownNamesTheWordsAndListsThem(ctx) {
  await markChapterAndList(ctx, 'laptop', LAPTOP);
}

export async function phoneMarkingAChapterKnownNamesTheWordsAndListsThem(ctx) {
  await markChapterAndList(ctx, 'phone', PHONE);
}
