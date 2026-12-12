/**
 * Practice's Produce step with Norwegian words (12 Dec, story N6): forms (gikk, husene, større, barna), a compound
 * (landsveien) and a saved expression (gikk seg vill). The gap names the form in words ("past", not a chip that reads
 * as a person); a compound with no entry of its own is asked by its parts' meanings ("country + road") instead of
 * staying at Remember with no definition; a saved expression gets its definition from the expressions list ("to get
 * lost"). PROBE_SHOTS=dir saves pictures of each card, in dark mode.
 */
import assert from 'node:assert/strict';
import { join } from 'node:path';

export const startsWithOldSettings = true;
export const knownDefects = {};

const entry = (definition, partOfSpeech = 'Noun') => ({ nb: [{ partOfSpeech, language: 'Norwegian Bokmål', definitions: [{ definition, examples: [] }] }] });
const WORDS = ['gikk', 'Husene', 'større', 'Barna', 'landsveien'];

export async function norwegianWordsAtProduce(ctx) {
  const dir = process.env.PROBE_SHOTS;
  const definitions = ctx.fixtures.definitions;
  const added = { gå: entry('to go, to walk', 'Verb'), hus: entry('house'), stor: entry('big, large', 'Adjective'), barn: entry('child'), land: entry('country'), vei: entry('road') };
  Object.assign(definitions, added);
  try {
    const page = await ctx.newPage({ formTables: 'real' });
    await page.goto(ctx.appUrl);
    await page.evaluate(() => localStorage.setItem('hilight-theme', 'dark'));
    await page.reload();
    await page.openBook(ctx.books.norwegianPractice);
    for (const word of WORDS) {
      const rect = await page.wordRect(word, 0, { scroll: true });
      if (!rect) throw new Error(`${word} not on the page`);
      await page.click(rect.x, rect.y);
      await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', { message: `${word} Learning` }, word.toLowerCase());
    }
    const saved = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('hilight-practice') ?? '{}').nb ?? {}));
    console.log('practice keys before', saved);
    const keys = await page.evaluate(() => window.__e2e.savedKeys?.() ?? null);
    console.log('saved keys', keys);
    const records = Object.fromEntries(['gå', 'hus', 'stor', 'barn', 'landsvei', 'gikk', 'husene', 'større', 'barna', 'landsveien'].map((k) => [k, { box: 1, due: 0, step: 2, level: 1 }]));
    await page.evaluate((r) => localStorage.setItem('hilight-practice', JSON.stringify({ nb: r })), records);
    await page.evaluate(() => document.querySelector('#btn-practice')?.click());
    if (!(await page.evaluate(() => document.querySelector('.practice-content')))) await page.key('l');
    await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column) .practice-sources'), { message: 'the start screen' });
    await page.clickButton('Words due today', { within: '.practice', partial: true });
    if (dir) await page.screenshot(join(dir, '0-start.png'));
    console.log('start', await page.evaluate(() => document.querySelector('.practice').textContent.slice(0, 300)));
    await page.evaluate(() => document.querySelector('.practice-start').click());
    const fronts = [];
    for (let i = 0; i < 6; i++) {
      const card = await page.waitFor(() => document.querySelector('.practice-end') || document.querySelector('.practice-card .practice-meaning:not(.hl-placeholder)'), { timeout: 15_000, message: 'a card' });
      if (await page.evaluate(() => !!document.querySelector('.practice-end'))) break;
      await page.settled();
      const front = await page.evaluate(() => document.querySelector('.practice-card').innerText);
      fronts.push({
        front: front.replace(/\s+/gu, ' ').trim(),
        persons: await page.evaluate(() => [...document.querySelectorAll('.practice-person')].map((chip) => chip.textContent)),
        form: await page.evaluate(() => document.querySelector('.practice-blank-form')?.textContent ?? null),
        step: await page.evaluate(() => [...document.querySelectorAll('.practice button')].some((b) => b.textContent.includes('Show the word')) ? 'Produce' : 'other'),
      });
      console.log(`\n--- card ${i + 1} front ---\n${front}`);
      if (dir) await page.screenshot(join(dir, `${i + 1}-front.png`));
      const show = await page.evaluate(() => [...document.querySelectorAll('.practice button')].map((b) => b.textContent));
      if (show.some((t) => t.includes('Show the word'))) {
        await page.clickButton('Show the word', { within: '.practice' });
        await page.settled();
        console.log(`--- shown ---\n${await page.evaluate(() => document.querySelector('.practice-card').innerText)}`);
        if (dir) await page.screenshot(join(dir, `${i + 1}-shown.png`));
        await page.clickButton('Knew it', { within: '.practice', partial: true });
      } else {
        console.log('buttons', show);
        await page.key('1');
        await page.key('Enter');
      }
      await page.waitFor((t) => document.querySelector('.practice-end') || document.querySelector('.practice-card')?.innerText !== t, { message: 'next' }, front);
    }
    const asked = Object.fromEntries(fronts.map((card) => [card.front.split(' ')[0] === 'country' ? 'landsveien' : card.front, card]));
    const byMeaning = (meaning) => fronts.find((card) => card.front.startsWith(meaning));
    for (const [meaning, form] of [['to go', 'past'], ['house', 'plural definite'], ['big', 'comparative'], ['child', 'plural definite'], ['country + road', 'singular definite']]) {
      const card = byMeaning(meaning);
      assert.ok(card, `a card asked by "${meaning}" (${JSON.stringify(asked)})`);
      assert.equal(card.step, 'Produce', `${meaning} at Produce`);
      assert.deepEqual(card.persons, [], `no person chip for ${meaning}`);
      assert.equal(card.form, form, `the gap for ${meaning} asks for the ${form}`);
    }
    await page.close();
  } finally {
    for (const word of Object.keys(added)) delete definitions[word];
  }
}

/** A saved Norwegian expression with no translation of its own, at Produce: what the card asks by. */
export async function aSavedExpressionIsAskedByItsDefinition(ctx) {
  const dir = process.env.PROBE_SHOTS;
  const page = await ctx.newPage({ formTables: 'real' });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-theme', 'dark'));
  await page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('hilight-phrases', 1);
        open.onupgradeneeded = () => {
          const store = open.result.createObjectStore('phrases', { keyPath: ['language', 'id'] });
          store.createIndex('by_language', 'language');
        };
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction('phrases', 'readwrite');
          tx.objectStore('phrases').put({ language: 'nb', id: 'gikk seg vill', text: 'gikk seg vill', words: ['gikk', 'seg', 'vill'], translation: null, sentence: 'De gikk seg vill i skogen.', book: null, level: 1, saved: '2026-12-12T10:00:00.000Z' });
          tx.oncomplete = () => (open.result.close(), resolve(true));
        };
      }),
  );
  await page.evaluate(() => localStorage.setItem('hilight-practice-phrase-records', JSON.stringify({ nb: { 'gikk seg vill': { box: 1, due: 0, step: 2, level: 1 } } })));
  await page.reload();
  await page.openBook(ctx.books.norwegianPractice);
  // The saved phrase fills itself in from the expressions list in the background (fill-in.ts).
  await page.waitFor(
    () =>
      new Promise((resolve) => {
        const open = indexedDB.open('hilight-phrases');
        open.onsuccess = () => {
          const get = open.result.transaction('phrases').objectStore('phrases').get(['nb', 'gikk seg vill']);
          get.onsuccess = () => (open.result.close(), resolve(get.result?.definition ? JSON.stringify(get.result.definition) : null));
        };
      }),
    { timeout: 20_000, message: 'the phrase filled in' },
  ).then((d) => console.log('filled in', d));
  await page.evaluate(() => document.querySelector('#btn-practice')?.click());
  if (!(await page.evaluate(() => document.querySelector('.practice-content')))) await page.key('l');
  await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column) .practice-sources'), { message: 'the start screen' });
  await page.clickButton('Words due today', { within: '.practice', partial: true });
  await page.clickButton('Phrases', { within: '.practice' });
  await page.evaluate(() => document.querySelector('.practice-start').click());
  await page.waitFor(() => document.querySelector('.practice-card'), { message: 'a phrase card' });
  await page.settled({ atLeast: 1500 });
  const phraseFront = await page.evaluate(() => document.querySelector('.practice-card').innerText);
  console.log(`--- phrase front ---\n${phraseFront}`);
  assert.match(phraseFront, /to get lost/, 'the phrase is asked by its definition');
  if (dir) await page.screenshot(join(dir, 'phrase-front.png'));
  const buttons = await page.evaluate(() => [...document.querySelectorAll('.practice button')].map((b) => b.textContent));
  console.log('buttons', buttons);
  if (buttons.some((t) => t.includes('Show the'))) {
    await page.evaluate(() => [...document.querySelectorAll('.practice button')].find((b) => b.textContent.includes('Show the'))?.click());
    await page.settled();
    console.log(`--- phrase shown ---\n${await page.evaluate(() => document.querySelector('.practice-card').innerText)}`);
    if (dir) await page.screenshot(join(dir, 'phrase-shown.png'));
  }
  await page.close();
}
