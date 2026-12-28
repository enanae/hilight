/**
 * Tables for languages whose words keep one form (interview round on the Languages page, 18 Dec 2026), on a phone:
 * - a doubled word says what the doubling adds in the word panel's row: Chinese 走 走 "走 said twice: a little, give it
 *   a go", and 干干净净, which the analyser cut as 干 | 干净 | 净, one word saved as 干净; Vietnamese lành lạnh (one word,
 *   saved as lạnh); Thai เด็กๆ, whose meaning follows its definition's type;
 * - the Forms tab of a counting word's page lists the nouns counted with it, the one in this book first, wearing its
 *   highlight (Chinese 本: 书 "book");
 * - the Forms tab of a Vietnamese family word shows the family words, its own row marked (anh).
 *
 * The dictionary is a stand-in that knows only the words these need. E2E_SHOTS=<folder> keeps phone screenshots;
 * E2E_THEME=light|sepia|dark picks the colours.
 */
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { epub, paragraphs } from './fixtures/books.mjs';

/** A word's pinyin as a table cell prints it after the characters: letters with tone marks, no spaces. */
const PINYIN = '[a-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü]+';

export const knownDefects = {};

const wait = (page, ms) => page.evaluate((t) => new Promise((r) => setTimeout(r, t)), ms);
const shot = (page, name) => (process.env.E2E_SHOTS ? page.screenshot(`${process.env.E2E_SHOTS}/${name}.png`) : null);

function bookFile(lang, lines) {
  const path = join(tmpdir(), `e2e-word-tables-${lang}.epub`);
  writeFileSync(
    path,
    epub({
      id: `e2e-word-tables-${lang}`,
      title: `Tables ${lang}`,
      author: 'Test',
      lang,
      toc: [{ label: '1', href: 'c1.xhtml' }],
      sections: [{ file: 'c1.xhtml', title: '1', body: `<h2>1</h2>\n${paragraphs(lines)}` }],
    }),
  );
  return path;
}

/** A dictionary that knows `words` (word: [part of speech, definition]) and nothing else. */
function dictionary(page, lang, words) {
  page.answerOutside((request) => {
    const url = new URL(request.url);
    if (!url.hostname.endsWith('wiktionary.org')) return null;
    if (request.method === 'OPTIONS') return [204, ''];
    const word = decodeURIComponent(url.pathname.split('/').pop());
    if (url.pathname.includes('/page/definition/') && words[word]) {
      const [partOfSpeech, definition] = words[word];
      return [200, JSON.stringify({ [lang]: [{ partOfSpeech, language: lang, definitions: [{ definition, examples: [] }] }] })];
    }
    if (url.pathname.includes('/page/definition/')) return [404, JSON.stringify({ title: 'Not found.' })];
    return [200, JSON.stringify({ error: { code: 'missingtitle' } })];
  });
}

async function open(ctx, lang, lines, words, analyser = false) {
  const page = await ctx.newPage();
  dictionary(page, lang, words);
  await page.goto(ctx.appUrl);
  await page.evaluate(
    (theme, lang, analyser) => {
      localStorage.setItem('hilight-fetch-ahead', 'off');
      if (analyser) localStorage.setItem('hilight-analysers', JSON.stringify({ [lang]: 'yes' }));
      if (theme) localStorage.setItem('hilight-theme', theme);
    },
    process.env.E2E_THEME ?? null,
    lang,
    analyser,
  );
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(bookFile(lang, lines), { timeout: 60_000 });
  await page.waitFor(() => document.querySelector('.language-pack-progress, [data-hl-finishing]') === null && !window.__e2e.busy(), { message: 'the book', timeout: 60_000 });
  return page;
}

/** Holds the word's first span until its panel opens; returns the text of the row under the word. */
async function rowOf(page, word) {
  await page.waitFor((w) => window.__e2e.words(w).length > 0, { message: `${word} on the page`, timeout: 30_000 }, word);
  const rect = await page.wordRect(word, 0, { scroll: true });
  await page.longPress(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: `the word panel of ${word}` });
  return page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-low-parts')?.textContent || null, { message: `the row under ${word}`, timeout: 10_000 });
}

async function formsTabOf(page, word) {
  await page.clickButton('Open in Vocabulary', { within: '.hl-popup' });
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-tabs') || null, { message: `the page of ${word}`, timeout: 15_000 });
  await page.clickButton('Forms', { within: '#vocab-panel .vt-tabs' });
}

export async function phoneAChineseVerbSaidTwiceAndTheNounsAMeasureWordCounts(ctx) {
  const words = { 走: ['Verb', 'to walk'], 本: ['Classifier', 'measure word for books'], 书: ['Noun', 'book'], 干净: ['Adjective', 'clean'], 乾淨: ['Adjective', 'clean'] };
  const page = await open(ctx, 'zh', ['我们去走走。', '房间干干净净的。', '他有一本书。'], words, true);
  const row = await rowOf(page, '走');
  // With its pinyin after it since PR 1160 (走zǒu).
  assert.match(row, new RegExp(`走\\s*(?:${PINYIN}\\s*)?said twice: a little, give it a go`, 'u'), row);
  await shot(page, 'zh-doubled-row');
  await page.tapOutsidePopup();
  await wait(page, 400);
  const clean = await rowOf(page, '干干净净');
  assert.match(clean, new RegExp(`干净\\s*(?:${PINYIN}\\s*)?said twice: very, vividly`, 'u'), clean);
  await page.tapOutsidePopup();
  await wait(page, 400);

  await rowOf(page, '本').catch(() => null);
  await formsTabOf(page, '本');
  const nouns = await page.waitFor(() => [...document.querySelectorAll('#vocab-panel .vt-counted-table tr')].map((tr) => tr.textContent) || null, { message: 'the nouns counted with 本', timeout: 15_000 });
  assert.ok(nouns.length >= 12, `a dozen nouns: ${nouns.length}`);
  assert.match(nouns[0], /^(书|書)book$/, `the noun in this book first: ${nouns[0]}`);
  const head = await page.evaluate(() => document.querySelector('#vocab-panel .vt-counted .vt-tense-head')?.textContent);
  assert.match(head, /Nouns counted with 本.*1 in this book/, head);
  assert.match(await page.evaluate(() => document.querySelector('#vocab-panel .vt-counted-table tr .panel-word')?.textContent), /^(书|書)$/, 'the noun in the book wears its highlight');
  await shot(page, 'zh-counted-nouns');
  await page.evaluate(() => document.querySelector('#vocab-panel .vt-counted-all')?.scrollIntoView({ block: 'center' }));
  await wait(page, 300);
  await page.clickButton('Show all', { within: '#vocab-panel', partial: true });
  assert.ok((await page.evaluate(() => document.querySelectorAll('#vocab-panel .vt-counted-table tr').length)) > nouns.length, 'Show all shows the rest');
}

export async function phoneAVietnameseWordSaidTwiceAndTheFamilyWords(ctx) {
  const page = await open(ctx, 'vi', ['Trời lành lạnh.', 'Anh ấy nói với em.'], { lạnh: ['Adjective', 'cold'], anh: ['Pronoun', 'you (an older brother)'] });
  const row = await rowOf(page, 'lành lạnh');
  assert.match(row, /lạnh\s*said twice: a little, somewhat/, row);
  await shot(page, 'vi-doubled-row');
  await page.tapOutsidePopup();
  await wait(page, 400);

  await rowOf(page, 'Anh').catch(() => null);
  await formsTabOf(page, 'anh');
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-address-list') || null, { message: 'the family words', timeout: 15_000 });
  const lead = await page.evaluate(() => document.querySelector('#vocab-panel .vt-address-lead')?.textContent);
  assert.match(lead, /^anh⇄emolder brother/, `its own pair leads, with the word it is answered with: ${lead}`);
  const order = await page.evaluate(() => [...document.querySelectorAll('#vocab-panel .vt-address-list li')].map((li) => li.textContent));
  const you = order.indexOf('You');
  assert.ok(you > order.findIndex((text) => text.startsWith('anh')) && you < order.findIndex((text) => text.startsWith('em')), `older above You, younger below: ${order}`);
  assert.match(await page.evaluate(() => document.querySelector('#vocab-panel .vt-address-current')?.textContent), /^anh⇄em/, 'its row is marked in the list');
  await shot(page, 'vi-family-words');
}

export async function phoneAThaiWordBeforeTheRepeatMarkSaysWhatItAdds(ctx) {
  const page = await open(ctx, 'th', ['เด็กๆ เล่นกัน'], { เด็ก: ['Noun', 'child'] });
  // What a Thai doubling adds follows from the definition's word type: until the definition has come, the row says less.
  const release = page.holdRequests('wiktionary.org');
  const before = await rowOf(page, 'เด็ก');
  assert.match(before, /ๆ\s*said twice$/, before);
  release();
  await page.waitFor(() => /ๆ\s*said twice: more than one, as a group/.test(window.__e2e.popup()?.querySelector('.word-panel-low-parts')?.textContent), { message: 'what the doubling adds, once the definition has come' });
  await shot(page, 'th-doubled-row');
}
