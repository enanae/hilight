/**
 * What a reader sees after a wrong answer in Practice (Ane, 28 Dec 2026): a cross on the answer that was pressed, and
 * over the answers the word it belongs to (“a dog” is perro). Nothing moves when they come, and a definition that fills
 * three lines keeps clear of the round corners of its button (it touched them on phones of 320 and 375 px).
 *
 * E2E_SHOTS=<dir> also writes a picture of each screen there; E2E_THEME=sepia|dark takes them in that colour scheme.
 */
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { chooseDueOrNew } from './lib/practice-start.mjs';

export const knownDefects = {};

const noun = (definition) => ({ es: [{ partOfSpeech: 'Noun', language: 'Spanish', definitions: [{ definition, examples: [] }] }] });

/** Three nouns whose definitions each fill three lines on a narrow phone. */
const LONG = {
  casa: noun('house, home (the building where a person or a family lives, and everything that is in it)'),
  perro: noun('dog (an animal that barks, and is kept as a friend or to look after sheep), hound'),
  // One long phrase, which the line over the answers shortens.
  ventana: noun('an opening in a wall or a roof with glass in it to let in light and fresh air'),
};
const LINES = {
  casa: '“house” is casa.',
  perro: '“dog” is perro.',
  ventana: '“an opening in a wall or…” is ventana.',
};

async function withDefinitions(ctx, definitions, run) {
  const all = ctx.fixtures.definitions;
  const before = Object.fromEntries(Object.keys(definitions).map((word) => [word, all[word]]));
  Object.assign(all, definitions);
  try {
    await run();
  } finally {
    for (const [word, definition] of Object.entries(before)) {
      if (definition === undefined) delete all[word];
      else all[word] = definition;
    }
  }
}

/** The three nouns saved as Learning, and their first card, which asks to pick a definition. */
async function cardWithLongDefinitions(page, ctx) {
  await page.goto(ctx.appUrl);
  if (process.env.E2E_THEME) {
    await page.evaluate((theme) => localStorage.setItem('hilight-theme', theme), process.env.E2E_THEME);
    await page.reload();
  }
  await page.openBook(ctx.books.spanish);
  for (const word of Object.keys(LONG)) await page.markWord(word, 'Learning');
  await page.openPlace('Practice');
  await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column) .practice-sources'), { message: 'the start screen' });
  await chooseDueOrNew(page);
  await page.clickButton('Start with', { within: '.practice', partial: true });
  await page.waitFor(() => document.querySelectorAll('.practice-choice:not(:disabled)').length === 3, { message: 'three definitions to pick from', timeout: 15_000 });
  await page.settled({ atLeast: 300 });
}

/** The place of every button and part of the card, and of the text in each answer. */
const places = () =>
  [...document.querySelectorAll('.practice-word, .practice-sentence, .practice-choice, .practice-choice-text, .practice-prev, .practice-not-known, .practice-next')].map((el) => {
    const { left, top, width, height } = el.getBoundingClientRect();
    // Next comes in the place of "I don’t know".
    return [el.className.replace(/ (right|wrong)$/, '').replace(/btn-(primary|secondary) practice-(next|not-known)/, 'on'), ...[left, top, width, height].map(Math.round)].join(' ');
  });

/** How far, in px, the nearest corner of the letters in each answer is inside the round corner of its button. */
const roomAtCorners = () =>
  [...document.querySelectorAll('.practice-choice')].map((button) => {
    const box = button.getBoundingClientRect();
    const radius = Math.min(parseFloat(getComputedStyle(button).borderTopLeftRadius), box.height / 2);
    const text = button.querySelector('.practice-choice-text');
    const range = document.createRange();
    range.selectNodeContents(text);
    const size = parseFloat(getComputedStyle(text).fontSize);
    const rows = [...range.getClientRects()].filter((row) => row.bottom <= text.getBoundingClientRect().bottom + 1);
    const nearest = rows.map((row) => {
      // The letters stand in the middle of their row, about 0.75 em high.
      const middle = (row.top + row.bottom) / 2;
      const x = row.left - box.left;
      const y = Math.min(middle - size * 0.375 - box.top, box.bottom - middle - size * 0.375);
      return x >= radius || y >= radius ? radius : radius - Math.hypot(radius - x, radius - y);
    });
    return { rows: new Set(rows.map((row) => Math.round(row.top))).size, room: Math.min(...nearest) };
  });

const shot = (page, name) => (process.env.E2E_SHOTS ? page.screenshot(join(process.env.E2E_SHOTS, `${process.env.E2E_THEME ?? 'light'}-${name}.png`)) : Promise.resolve());

async function wrongDefinitionAt(ctx, size) {
  await withDefinitions(ctx, LONG, async () => {
    const page = await ctx.newPage(size);
    await cardWithLongDefinitions(page, ctx);
    const answers = await page.evaluate(roomAtCorners);
    if (size.width < 400) assert.ok(answers.some(({ rows }) => rows >= 3), 'a definition fills three lines here, as this test needs');
    for (const { room } of answers) {
      assert.ok(room >= 4, `the letters are ${room.toFixed(1)} px inside the round corner`);
    }
    await shot(page, `${size.width}-before`);
    const before = await page.evaluate(places);
    const asked = await page.evaluate(() => document.querySelector('.practice-word').textContent.trim());
    const wrong = asked === 'ventana' ? 'perro' : 'ventana';
    const start = LONG[wrong].es[0].definitions[0].definition.slice(0, 12);
    await page.clickButton(start, { within: '.practice-choices', partial: true });
    await page.waitFor(() => document.querySelector('.practice-choice.wrong .practice-choice-cross'), { message: 'the cross on the answer pressed' });
    await page.settled({ atLeast: 200 });
    await shot(page, `${size.width}-wrong`);
    assert.equal(await page.evaluate(() => document.querySelector('.reason-line').textContent), LINES[wrong]);
    assert.equal(await page.evaluate(() => document.querySelectorAll('.practice-choice-cross').length), 1, 'one cross');
    assert.deepEqual(await page.evaluate(places), before, 'nothing moved');
    const clear = await page.evaluate(() => document.querySelector('.practice-choice').getBoundingClientRect().top - document.querySelector('.practice-wrong-line').getBoundingClientRect().bottom);
    assert.ok(await page.evaluate(() => { const card = document.querySelector('.practice-card'); // The letters, not the foot of their row, which this smallest screen cuts by a few px.
      return document.querySelector('.practice-word .panel-word').getBoundingClientRect().bottom <= card.getBoundingClientRect().bottom + 8; }), 'the word asked can still be seen');
    assert.ok(clear > 0, `the line ends above the answers: ${clear} px`);
  });
}

export async function aWrongDefinitionOnANarrowPhone(ctx) {
  await wrongDefinitionAt(ctx, { width: 320, height: 640 });
}

export async function aWrongDefinitionOnAPhone(ctx) {
  await wrongDefinitionAt(ctx, { width: 375, height: 812 });
}

export async function aWrongDefinitionOnALaptop(ctx) {
  await wrongDefinitionAt(ctx, { width: 1280, height: 800 });
}
