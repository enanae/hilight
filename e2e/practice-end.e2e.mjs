/**
 * Practice's end for a reader with many words due (R21 D, priya-1): a session of the words due today ends with
 * "Practise 5 more" while words are still due, and that button starts them; nothing on the start page or in the menu
 * counts the words waiting. With the well-used reader (fixtures/full-book.mjs), whose due pile is larger than one
 * session.
 */
import assert from 'node:assert/strict';
import { fitProblems } from './lib/fit.mjs';
import { openFullReader, openPlace, PHONE, settle } from './lib/full-reader.mjs';

export const knownDefects = {};

export const timeouts = { phonePractiseMoreWhileWordsAreDue: 240_000 };

const shot = (page, name) => (process.env.E2E_SHOTS ? page.screenshot(`${process.env.E2E_SHOTS}/${name}.png`) : null);

/** Answer every card of the session as known, until its end. */
async function answerToTheEnd(page) {
  for (let i = 0; i < 40; i++) {
    const kind = await page.waitFor(
      () => {
        if (document.querySelector('.practice-end')) return 'end';
        if (document.querySelector('.practice-card .hl-placeholder')) return null;
        if (document.querySelector('.practice-choice')) return 'choice';
        return document.querySelector('.practice-show, .practice-knew') ? 'recall' : null;
      },
      { timeout: 30_000, message: 'a card or the end' },
    );
    if (kind === 'end') return;
    if (kind === 'choice') {
      await page.key('1');
      await page.waitFor(() => document.querySelector('.practice-choice.right, .practice-choice.wrong'), { message: 'the pick shown' });
      await page.key('Enter');
    } else {
      await page.key(' ');
      await page.waitFor(() => document.querySelector('.practice-knew'), { message: 'the answer shown' });
      await page.key('2');
    }
    await settle(page, 150);
  }
}

const endState = (page) =>
  page.evaluate(() => ({
    title: document.querySelector('.practice-end-title')?.textContent ?? null,
    main: document.querySelector('.practice-end-actions .btn-primary')?.textContent ?? null,
    moveAll: document.querySelector('.practice-move-all')?.textContent ?? null,
  }));

export async function phonePractiseMoreWhileWordsAreDue(ctx) {
  const page = await openFullReader(ctx, PHONE);
  // Move all is offered with "Let Practice move words between levels" off; on (the default), Practice moves them itself.
  await page.evaluate(() => localStorage.setItem('hilight-practice-moves-levels', 'off'));
  await page.reload();
  await page.waitForBook({ timeout: 30_000 });
  await settle(page, 800);
  await openPlace(page, 'Practice', '.practice-content[open]');
  await page.clickButton('Words due today', { within: '.practice', partial: true });
  await page.clickButton('Start with', { within: '.practice', partial: true });
  await answerToTheEnd(page);
  await settle(page, 600);
  const first = await endState(page);
  await shot(page, 'practice-end-more');
  // The page scrolls, and the phone's scroll bar runs in its margin, over nothing (Ane, 10 Dec: "75% → 80%" under it).
  assert.ok(await page.evaluate(() => { const end = document.querySelector('.practice-end'); return end.scrollHeight > end.clientHeight; }), 'the end page scrolls');
  assert.deepEqual((await fitProblems(page, { within: '.practice-content' })).filter((p) => p.kind === 'underbar'), [], 'nothing under the scroll bar');
  assert.equal(first.title, 'Done for now', `words are still due (${JSON.stringify(first)})`);
  assert.match(first.main ?? '', /^Practise [1-5] more$/, `the end offers more (${JSON.stringify(first)})`);
  // Move all up a level: one press, and the message line's Undo names how many words it puts back.
  assert.match(first.moveAll ?? '', /^Move all \d+ up a level$/, `the end offers to move all (${JSON.stringify(first)})`);
  const offered = Number(first.moveAll.replace(/\D/g, ''));
  // Above the words it moves (Ane, 10 Dec).
  assert.ok(await page.evaluate(() => document.querySelector('.practice-move-all').getBoundingClientRect().bottom <= document.querySelector('.practice-end-rows > li').getBoundingClientRect().top), 'Move all is above the list');
  await page.evaluate(() => document.querySelector('.practice-move-all').scrollIntoView({ block: 'center' }));
  await page.clickButton(first.moveAll, { within: '.practice' });
  const undo = await page.waitFor(
    () => [...document.querySelectorAll('button')].map((b) => b.textContent.trim()).find((t) => /^Undo \d+ words$/.test(t)) ?? null,
    { message: 'the named Undo' },
  );
  assert.equal(undo, `Undo ${offered} words`);
  assert.equal(await page.evaluate(() => document.querySelector('.practice-move-all').disabled), true, 'greyed out once all moved');
  await settle(page, 300);
  // The message line keeps its own room: the button just pressed is not under it (style guide part 9).
  const [button, line] = await page.evaluate(() =>
    ['.practice-move-all', '.undo-toast'].map((s) => {
      const r = document.querySelector(s).getBoundingClientRect();
      return { top: Math.round(r.top), bottom: Math.round(r.bottom) };
    }),
  );
  assert.ok(button.bottom <= line.top, `Move all is clear of the message line (${JSON.stringify({ button, line })})`);
  await shot(page, 'practice-end-moved');
  await page.clickButton(first.main, { within: '.practice' });
  await page.waitFor(() => document.querySelector('.practice-dots'), { message: 'the next session' });
  const cards = await page.evaluate(() => document.querySelectorAll('.practice-dots .practice-dot').length);
  assert.equal(String(cards), first.main.replace(/\D/g, ''), 'the button gives as many cards as it says');
  await page.close();
}
