/**
 * Arabic root families on the Family tab (stories WF4-WF5): the root stands over the tree as plain text, not as a
 * pick-one row, with the root's plainest word; every word is written with its vowels, right to left, the root's
 * letters dark inside it. The family file is the real one (public/families/ar.json.gz), built from Wiktionary.
 *
 * ARABIC_FAMILY_SHOTS=<folder> keeps a screenshot of each tree, for the check against the design drawing.
 */
import assert from 'node:assert/strict';

/** These tests open the word panel with a hold, as the settings before 7 Dec 2026 did: see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

const wait = (page, ms) => page.evaluate((t) => new Promise((r) => setTimeout(r, t)), ms);

async function shot(page, name) {
  if (!process.env.ARABIC_FAMILY_SHOTS) return;
  await page.evaluate(() => ((window.__e2e.popup() ?? document).querySelector('.vb-root') ?? document.querySelector('.vb-root')).scrollIntoView({ block: 'start' }));
  await wait(page, 300);
  await page.screenshot(`${process.env.ARABIC_FAMILY_SHOTS}/${name}.png`);
  const tree = await page.evaluate(() => {
    const r = ((window.__e2e.popup() ?? document).querySelector('.vb-family') ?? document.querySelector('.vb-family')).getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: Math.min(r.height, innerHeight - r.y) };
  });
  await page.screenshot(`${process.env.ARABIC_FAMILY_SHOTS}/${name}-tree.png`, { clip: tree });
}

/** What the Family tab shows, wherever it is (the phone's word page, the laptop's Vocabulary column). */
const familyTab = (page) =>
  page.evaluate(() => {
    const root = window.__e2e.popup() ?? document;
    const family = root.querySelector('.vb-family') ?? document.querySelector('.vb-family');
    if (!family) return null;
    const letters = family.querySelector('.vb-root-letters');
    const centre = family.querySelector('.vb-node-centre .vb-node-word');
    return {
      row: family.querySelector('.vb-parts') !== null,
      letters: letters?.textContent ?? null,
      lettersDirection: letters ? getComputedStyle(letters).direction : null,
      as: family.querySelector('.vb-root-as')?.textContent ?? null,
      centre: centre?.textContent ?? null,
      centreDirection: centre ? getComputedStyle(centre).direction : null,
      relatives: [...family.querySelectorAll('.vb-tree-relatives .vb-node-word')].map((node) => ({
        text: node.textContent,
        dark: [...node.querySelectorAll('b')].map((b) => b.textContent).join(''),
        sameWeight: [...node.querySelectorAll('b')].every((b) => getComputedStyle(b).fontWeight === getComputedStyle(node).fontWeight),
        darker: [...node.querySelectorAll('b')].every((b) => {
          const rest = node.querySelector('.vb-rest');
          return !rest || getComputedStyle(b).color !== getComputedStyle(rest).color;
        }),
      })),
      note: family.querySelector('.vb-tpanel')?.textContent ?? '',
      // The tree's circles stay inside the panel: none is cut off at either side.
      inside: (() => {
        const box = family.getBoundingClientRect();
        return [...family.querySelectorAll('.vb-node')].every((node) => {
          const r = node.getBoundingClientRect();
          return r.left >= box.left - 1 && r.right <= box.right + 1;
        });
      })(),
    };
  });

function checkTree(tab) {
  assert.ok(tab, 'the Family tab');
  assert.equal(tab.row, false, 'no pick-one row for one root');
  assert.equal(tab.letters, 'ك ت ب');
  assert.equal(tab.lettersDirection, 'rtl');
  assert.match(tab.as, /^Root, as in كَتَبَ to write$/u);
  assert.equal(tab.centreDirection, 'rtl', 'the words run right to left');
  assert.ok(tab.relatives.length >= 5, `a full tree, got ${tab.relatives.length}`);
  // Each word with its vowels, the root's letters dark: ك ت ب in that order, vowels and all.
  for (const relative of tab.relatives.filter((r) => !/more/.test(r.text))) {
    assert.match(relative.text, /[ً-ْ]/u, `${relative.text} has its vowels`);
    assert.equal(relative.dark.replace(/[ً-ْٰ]/gu, ''), 'كتب', `${relative.text}: the root's letters dark`);
    assert.ok(relative.sameWeight, `${relative.text}: dark by colour only, so that its letters join`);
    assert.ok(relative.darker, `${relative.text}: the root's letters a different colour from the rest`);
  }
  assert.match(tab.note, /The dark letters in each word are the root ك ت ب\./u);
  assert.ok(tab.inside, 'every circle inside the panel');
}

export async function aPhoneShowsTheRootOverTheTree(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.arabic);
  const word = await page.wordRect('كتاب', 0, { scroll: true });
  await page.longPress(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the word panel of كتاب' });
  await wait(page, 400);
  // The line's Open in Vocabulary opens the word's page in Vocabulary, where the family is (word panel tabs round, 9 Dec).
  await page.clickButton('Open in Vocabulary', { within: '.hl-popup' });
  await page.waitFor(() => [...document.querySelectorAll('[role="tab"]')].some((tab) => tab.textContent.trim() === 'Family'), { message: 'a Family tab for Arabic' });
  await page.clickButton('Family');
  await page.waitFor(() => document.querySelector('.vb-root-letters') != null, { message: 'the root over the tree' });
  await wait(page, 400);
  checkTree(await familyTab(page));
  await shot(page, 'phone-family');
}

export async function aWordWithTheArticleFindsItsRoot(ctx) {
  // الكتاب is كتاب with the article: the family is found through the forms the dictionary tries, and the middle keeps
  // the word as the book prints it.
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.arabic);
  const word = await page.wordRect('الكتاب', 0, { scroll: true });
  await page.longPress(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the word panel of الكتاب' });
  await wait(page, 400);
  // The line's Open in Vocabulary opens the word's page in Vocabulary, where the family is (word panel tabs round, 9 Dec).
  await page.clickButton('Open in Vocabulary', { within: '.hl-popup' });
  await page.waitFor(() => [...document.querySelectorAll('[role="tab"]')].some((tab) => tab.textContent.trim() === 'Family'), { message: 'a Family tab for Arabic' });
  await page.clickButton('Family');
  await page.waitFor(() => document.querySelector('.vb-root-letters') != null, { message: 'the root over the tree' });
  const tab = await familyTab(page);
  assert.equal(tab.letters, 'ك ت ب');
  assert.equal(tab.centre, 'الكتاب');
}

export async function aLaptopShowsTheRootInTheVocabularyColumn(ctx) {
  const page = await ctx.newPage({ width: 1280, height: 800, mobile: false });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.arabic);
  const word = await page.wordRect('كتاب', 0, { scroll: true });
  await page.longPress(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the card of كتاب' });
  await page.clickButton('Open in Vocabulary', { within: '.hl-popup' });
  await page.waitFor(() => [...document.querySelectorAll('[role="tab"]')].some((tab) => tab.textContent.trim() === 'Family'), { message: 'the word page in Vocabulary' });
  await page.clickButton('Family');
  await page.waitFor(() => document.querySelector('.vb-root-letters') !== null, { message: 'the root over the tree' });
  await wait(page, 400);
  checkTree(await familyTab(page));
  await shot(page, 'laptop-family');
}

/**
 * The book's sentences outside the page run right to left (readers finding 2): on a word's page in Vocabulary, the
 * sentences; the chapter's heading keeps its count after the Arabic name.
 */
export async function arabicSentencesOutsideThePageRunRightToLeft(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.arabic);
  const word = await page.wordRect('كتاب', 0, { scroll: true });
  await page.longPress(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the word panel of كتاب' });
  await wait(page, 400);
  await page.clickButton('Open in Vocabulary', { within: '.hl-popup' });
  // The word page opens on Define since 10 Dec (thread "Show all definitions on the word page"); the sentences are on Context.
  await page.clickButton('Context', { within: '#vocab-panel .vt-tabs' });
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-sentence') != null, { message: 'the word page with its sentences' });
  const sentences = await page.evaluate(() => {
    const root = document.querySelector('#vocab-panel');
    const head = root.querySelector('.vt-chapter-head');
    return {
      directions: [...root.querySelectorAll('.vt-sentence')].map((s) => getComputedStyle(s).direction),
      headName: head?.querySelector('bdi')?.textContent ?? null,
      head: head?.textContent ?? null,
    };
  });
  assert.ok(sentences.directions.length > 0 && sentences.directions.every((d) => d === 'rtl'), `the sentences run right to left: ${sentences.directions}`);
  assert.ok(sentences.headName && /[؀-ۿ]/u.test(sentences.headName), `the chapter's Arabic name is set apart in the heading: ${sentences.head}`);
  assert.match(sentences.head, /^Chapter 1 · .+ · \d+ sentences?$/u);
}
