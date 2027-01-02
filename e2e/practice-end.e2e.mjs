/**
 * Practice's end for a reader with many words due (R21 D, priya-1): a session of the words due today ends with
 * "Practise 5 more" while words are still due, and that button starts them; nothing on the start page or in the menu
 * counts the words waiting. With the well-used reader (fixtures/full-book.mjs), whose due pile is larger than one
 * session.
 */
import assert from 'node:assert/strict';
import { fitProblems } from './lib/fit.mjs';
import { openFullReader, openPlace, PHONE, settle } from './lib/full-reader.mjs';
import { answerToTheEnd } from './lib/practice-session.mjs';
import { chooseDueOrNew } from './lib/practice-start.mjs';

export const knownDefects = {};

export const timeouts = { phonePractiseMoreWhileWordsAreDue: 240_000 };

const shot = (page, name) => (process.env.E2E_SHOTS ? page.screenshot(`${process.env.E2E_SHOTS}/${name}.png`) : null);

const endState = (page) =>
  page.evaluate(() => ({
    title: document.querySelector('.practice-end-title')?.textContent ?? null,
    main: document.querySelector('.practice-end-actions .btn-primary')?.textContent ?? null,
    more: document.querySelector('.practice-end-actions .practice-more-name')?.textContent ?? null,
    moveAll: document.querySelector('.practice-move-all')?.textContent ?? null,
  }));

/** Where the foot of the button is that the reader presses to go on: Next, Show the definition, or the end's main one. */
const footOfMainButton = (page) =>
  page.evaluate(() => Math.round([...document.querySelectorAll('.practice-content .practice-actions > .btn-primary')].at(-1).getBoundingClientRect().bottom));

export async function phonePractiseMoreWhileWordsAreDue(ctx) {
  const page = await openFullReader(ctx, PHONE);
  // Move all is offered with "Let Practice move words between levels" off; on (the default), Practice moves them itself.
  await page.evaluate(() => localStorage.setItem('hilight-practice-moves-levels', 'off'));
  await page.reload();
  await page.waitForBook({ timeout: 30_000 });
  await settle(page, 800);
  await openPlace(page, 'Practice', '.practice-content[open]');
  await chooseDueOrNew(page);
  await page.clickButton('Start with', { within: '.practice', partial: true });
  await page.waitFor(() => document.querySelector('.practice-content .practice-actions > .btn-primary'), { message: 'a card' });
  const onTheCards = await footOfMainButton(page);
  await answerToTheEnd(page);
  await settle(page, 600);
  assert.equal(await footOfMainButton(page), onTheCards, 'the main button at the end stands where Next was');
  const first = await endState(page);
  await shot(page, 'practice-end-more');
  // The page scrolls, and the phone's scroll bar runs in its margin, over nothing (Ane, 10 Dec: "75% → 80%" under it).
  assert.ok(await page.evaluate(() => { const end = document.querySelector('.practice-end'); return end.scrollHeight > end.clientHeight; }), 'the end page scrolls');
  assert.deepEqual((await fitProblems(page, { within: '.practice-content' })).filter((p) => p.kind === 'underbar'), [], 'nothing under the scroll bar');
  assert.match(first.title ?? '', /^\d+ words( and \d+ phrases?)? practised today$/, `words are still due (${JSON.stringify(first)})`);
  assert.equal(first.main, 'Continue reading');
  assert.match(first.more ?? '', /^Practise [1-5] more$/, `the end offers more (${JSON.stringify(first)})`);
  // Move all up: one press, and the message line's Undo names how many words it puts back.
  assert.match(first.moveAll ?? '', /^Move all \d+ up$/, `the end offers to move all (${JSON.stringify(first)})`);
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
  await page.clickButton(first.more, { within: '.practice', partial: true });
  await page.waitFor(() => document.querySelector('.practice-dots'), { message: 'the next session' });
  const cards = await page.evaluate(() => document.querySelectorAll('.practice-dots .practice-dot').length);
  assert.equal(String(cards), first.more.replace(/\D/g, ''), 'the button gives as many cards as it says');
  await page.close();
}
