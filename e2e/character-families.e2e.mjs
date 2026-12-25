/**
 * Chinese and Japanese character families on the Family tab (story WF6): a word's characters as a pick-one row, each
 * with its reading in the word; the tree of the words written with the chosen character, each with its reading; and
 * under the tree what the family shares. The family files are the real ones (public/families/zh.json.gz, ja.json.gz),
 * built from Wiktionary by tools/build-character-families.mjs.
 *
 * CHARACTER_FAMILY_SHOTS=<folder> keeps a screenshot of each tree; E2E_THEME=light|sepia|dark picks the colours.
 */
import assert from 'node:assert/strict';
import { usableVerticalFont } from './lib/vertical-font.mjs';

export const knownDefects = {};

const wait = (page, ms) => page.evaluate((t) => new Promise((r) => setTimeout(r, t)), ms);

async function shot(page, name) {
  if (!process.env.CHARACTER_FAMILY_SHOTS) return;
  await page.evaluate(() => ((window.__e2e.popup() ?? document).querySelector('.vb-tree') ?? document.querySelector('.vb-tree'))?.scrollIntoView({ block: 'center' }));
  await wait(page, 300);
  await page.screenshot(`${process.env.CHARACTER_FAMILY_SHOTS}/${name}.png`);
}

/** A page with the book open, in E2E_THEME's colours when given. */
async function openBook(ctx, book, language, size, stored = {}) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  // The language pack that finds where each word begins, already chosen.
  await page.evaluate((lang) => localStorage.setItem('hilight-analysers', JSON.stringify({ [lang]: 'yes' })), language);
  await page.evaluate((pairs) => pairs.forEach(([key, value]) => localStorage.setItem(key, value)), Object.entries(stored));
  if (process.env.E2E_THEME) await page.evaluate((theme) => localStorage.setItem('hilight-theme', theme), process.env.E2E_THEME);
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(book);
  // The language pack loads over the text first.
  await page.waitFor(() => document.querySelector('.language-pack-progress, [data-hl-finishing]') === null, { message: 'the language pack loaded', timeout: 60_000 });
  return page;
}

/** What the Family tab shows, wherever it is (the phone's word page, the laptop's Vocabulary column). */
const familyTab = (page) =>
  page.evaluate(() => {
    const root = window.__e2e.popup() ?? document;
    const family = root.querySelector('.vb-family') ?? document.querySelector('.vb-family');
    if (!family) return null;
    const box = family.getBoundingClientRect();
    return {
      parts: [...family.querySelectorAll('.vb-parts > button')].map((button) => ({ text: button.textContent, pressed: button.getAttribute('aria-pressed'), disabled: button.disabled })),
      centre: family.querySelector('.vb-node-centre .vb-node-word')?.textContent ?? null,
      relatives: [...family.querySelectorAll('.vb-tree-relatives .vb-node')].map((node) => ({
        word: node.querySelector('.vb-node-word')?.textContent ?? '',
        bold: node.querySelector('.vb-node-word b')?.textContent ?? null,
        reading: node.querySelector('.vb-node-reading')?.textContent ?? null,
      })),
      shared: family.querySelector('.vb-tp-shared')?.textContent ?? null,
      note: family.querySelector('.vb-tp-note')?.textContent ?? '',
      inside: [...family.querySelectorAll('.vb-node')].every((node) => {
        const r = node.getBoundingClientRect();
        return r.left >= box.left - 1 && r.right <= box.right + 1;
      }),
      partsFit: [...family.querySelectorAll('.vb-parts > button')].every((button) => button.scrollWidth <= button.clientWidth + 1),
    };
  });

/** Opens the word's page in Vocabulary from a hold in the book, then its Family tab. */
async function openFamily(page, word, { laptop = false } = {}) {
  await usableVerticalFont(page);
  const rect = await page.evaluate((w) => {
    const span = window.__e2e.words(w).find((s) => window.__e2e.inView(s));
    if (!span) return null;
    const box = span.getBoundingClientRect();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }, word);
  assert.ok(rect, `${word} on screen`);
  // Until the book's cover has slid away, it lies over the text.
  await page.waitFor((r) => document.elementFromPoint(r.x, r.y)?.closest('.book-cover') == null, { message: 'the text uncovered' }, rect);
  await page.longPress(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: `the word panel of ${word}` });
  await wait(page, 400);
  await page.clickButton('Open in Vocabulary', { within: '.hl-popup' });
  // On a phone too, the word's page in Vocabulary (word panel tabs round, 9 Dec: the full panel has no Family tab).
  await page.waitFor(() => [...document.querySelectorAll('[role="tab"]')].some((tab) => tab.textContent.trim() === 'Family'), { message: `the word page in Vocabulary${laptop ? '' : ' on a phone'}` });
  await page.clickButton('Family');
  await page.waitFor(() => (window.__e2e.popup() ?? document).querySelector('.vb-tree-relatives .vb-node') != null || document.querySelector('.vb-tree-relatives .vb-node') != null, {
    message: 'the family tree',
  });
  await wait(page, 400);
  return familyTab(page);
}

function checkLibrary(tab) {
  assert.ok(tab, 'the Family tab');
  assert.deepEqual(
    tab.parts.map((part) => part.text.slice(0, 1)),
    ['図', '書', '館'],
    'a row of the word\'s three characters',
  );
  assert.match(tab.parts[0].text, /^図と/u, "each with its reading in this word first (図 read と)");
  assert.equal(tab.parts.filter((part) => part.pressed === 'true').length, 1, 'one character chosen');
  assert.ok(tab.relatives.length >= 5, `a full tree, got ${tab.relatives.length}`);
  const chosen = tab.parts.find((part) => part.pressed === 'true').text.slice(0, 1);
  for (const relative of tab.relatives.filter((r) => !/more/.test(r.word))) {
    assert.equal(relative.bold, chosen, `${relative.word}: the shared character in bold`);
    assert.match(relative.reading ?? '', /^[\p{Script=Hiragana}ー]+$/u, `${relative.word}: its reading in kana`);
  }
  assert.match(tab.note, new RegExp(`^Every word here is written with ${chosen}`, 'u'));
  assert.ok(tab.inside, 'every circle inside the panel');
  assert.ok(tab.partsFit, 'every character button fits its reading and meaning');
}

export async function aPhoneShowsAJapaneseWordsCharactersAndTheirFamilies(ctx) {
  const page = await openBook(ctx, ctx.books.japanese, 'ja');
  const tab = await openFamily(page, '図書館');
  checkLibrary(tab);
  await shot(page, 'ja-phone-family');
  // The last character, 館: the words written with it (美術館, 旅館…), the library itself left out.
  const last = await page.evaluate(() => {
    const button = [...((window.__e2e.popup() ?? document).querySelectorAll('.vb-parts > button'))].at(-1);
    button.scrollIntoView({ block: 'center' });
    const r = button.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await wait(page, 300);
  await page.click(last.x, last.y);
  await wait(page, 400);
  const after = await familyTab(page);
  assert.equal(after.parts.at(-1).pressed, 'true', '館 chosen');
  assert.ok(after.relatives.some((r) => r.word === '美術館' || r.word === '博物館'), `museums share 館: ${after.relatives.map((r) => r.word)}`);
  assert.ok(!after.relatives.some((r) => r.word === '図書館'), 'the word itself is not one of its relatives');
  await shot(page, 'ja-phone-family-kan');
}

export async function aLaptopShowsAChineseFamilyInTheReadersScript(ctx) {
  // A reader who chose Traditional characters in Settings sees Traditional words in the families of a book printed in
  // Simplified: one script on the page. The choice is stored, as only a reader with no choice has it set by the first
  // Chinese book they open (promise F-042, PR 1118), which this Simplified book would make Simplified.
  const page = await openBook(ctx, ctx.books.chinese, 'zh', { width: 1280, height: 800, mobile: false }, { 'hilight-chinese-variant': 'tw' });
  const tab = await openFamily(page, '老人', { laptop: true });
  assert.ok(tab, 'the Family tab');
  assert.deepEqual(
    tab.parts.map((part) => part.text.slice(0, 1)),
    ['老', '人'],
  );
  assert.match(tab.parts[0].text, /^老lǎo/u, 'the character with its pinyin');
  const words = tab.relatives.map((r) => r.word).filter((w) => !/more/.test(w));
  assert.ok(words.length >= 5, `a full tree: ${words}`);
  for (const relative of tab.relatives.filter((r) => !/more/.test(r.word))) assert.match(relative.reading ?? '', /\p{L}/u, `${relative.word}: its pinyin`);
  // 老师 "teacher" is written 老師 in Traditional: only that one shows.
  assert.ok(!words.includes('老师'), `no Simplified spelling among ${words}`);
  assert.ok(tab.inside, 'every circle inside the panel');
  await shot(page, 'zh-laptop-family');
}

export async function aChineseCompoundWithNoHistoryOnItsPageShowsItsCharactersInTheHistoryTab(ctx) {
  // Wiktionary tells no history for most everyday Chinese compounds (媽媽, 喜歡): the History tab draws the characters.
  const page = await openBook(ctx, ctx.books.chinese, 'zh');
  await openFamily(page, '老人');
  await page.clickButton('Origin');
  await page.waitFor(() => document.querySelector('.vt-history .vb-parts > button, .vt-history button') != null, { message: 'the characters in the History tab' });
  const drawn = await page.evaluate(() => ({
    characters: [...document.querySelectorAll('.vt-history button')].map((button) => button.textContent),
    line: document.querySelector('.vt-history-line')?.textContent ?? null,
  }));
  assert.deepEqual(drawn.characters.map((text) => [...text].find((c) => /\p{Script=Han}/u.test(c))), ['老', '人'], `the characters: ${drawn.characters}`);
  assert.equal(drawn.line, null, 'no sentence where the page tells none');
  if (process.env.CHARACTER_FAMILY_SHOTS) await page.screenshot(`${process.env.CHARACTER_FAMILY_SHOTS}/zh-phone-history.png`);
}

export async function aSinoKoreanWordShowsItsHanjaInTheFamilyAndHistoryTabs(ctx) {
  // 보통 普通 "usually": Wiktionary also has an entry for it without Hanja, so before 14 Dec 2026 it had no family and
  // no History tab. The Korean Learners' Dictionary gives every entry of it Hanja (tools/build-families.mjs).
  // For a reader who has chosen to see hanja: they stay off until the question in the word panel is answered.
  const page = await openBook(ctx, new URL('../tests/fixtures/bang-jeonghwan.epub', import.meta.url).pathname, 'ko', { width: 1280, height: 900, mobile: false }, { 'hilight-show-hanja': 'yes' });
  await page.waitFor(() => window.__e2e.words('보통').some((s) => window.__e2e.inView(s)), { message: '보통 on the first page', timeout: 20_000 });
  const tab = await openFamily(page, '보통', { laptop: true });
  assert.ok(tab, 'the Family tab');
  assert.deepEqual(tab.parts.map((part) => [...part.text].find((c) => /\p{Script=Han}/u.test(c))), ['普', '通'], `a button for each syllable's Hanja: ${tab.parts.map((p) => p.text)}`);
  assert.ok(tab.relatives.length >= 5, `a full tree, got ${tab.relatives.length}`);
  await shot(page, 'ko-laptop-family');
  await page.clickButton('Origin');
  await page.waitFor(() => document.querySelector('.vt-history button') != null, { message: 'the Hanja in the History tab' });
  const drawn = await page.evaluate(() => [...document.querySelectorAll('.vt-history button')].map((button) => button.textContent));
  assert.deepEqual(drawn.map((text) => [...text].find((c) => /\p{Script=Han}/u.test(c))), ['普', '通'], `the Hanja: ${drawn}`);
  if (process.env.CHARACTER_FAMILY_SHOTS) await page.screenshot(`${process.env.CHARACTER_FAMILY_SHOTS}/ko-laptop-history.png`);
}
