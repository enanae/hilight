/**
 * The Vocabulary word page of a Chinese character (Ane, 17 Dec 2026, 河): its usual sense first ("river", not
 * Wiktionary's first "Yellow River"), measure words without dialect letters, no pointer to a usage note the app does
 * not show, no reconstructed Old Chinese in its Origin, the Origin tab with its own icon, waiting greyed out in its place
 * while the history comes, and no second page fetched for its line "short for 河粉". The dictionary is a stand-in with
 * Wiktionary's own markup for 河.
 *
 * E2E_SHOTS=<folder> keeps a phone screenshot of Define, Family and Origin; E2E_THEME=light|sepia|dark picks the colours.
 */
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { epub, paragraphs } from './fixtures/books.mjs';

export const knownDefects = {};

const wait = (page, ms) => page.evaluate((t) => new Promise((r) => setTimeout(r, t)), ms);
const shot = (page, name) => (process.env.E2E_SHOTS ? page.screenshot(`${process.env.E2E_SHOTS}/${name}.png`) : null);

function book() {
  return epub({
    id: 'e2e-zh-river',
    title: '河',
    author: '测试',
    lang: 'zh',
    toc: [{ label: '第一章', href: 'c1.xhtml' }],
    sections: [{ file: 'c1.xhtml', title: '第一章', body: `<h2>第一章</h2>\n${paragraphs(['我们走到河。', '小明说：“河很长。”'])}` }],
  });
}

const tag = (letter, dialect) => `<span style="border-bottom: 1px dotted; cursor:help" title="${dialect}"><i>${letter}</i></span>`;
const label = (text) => `<span class="usage-label-sense"><span class="ib-brac label-brac">(</span><span class="ib-content label-content">${text}</span><span class="ib-brac label-brac">)</span></span> `;
const HE = {
  zh: [
    {
      partOfSpeech: 'Definitions',
      language: 'Chinese',
      definitions: [
        'Yellow River, Huang He (a major river in northern China)',
        `${label('by extension')}river, especially a smaller river. See usage note. <span><span>(<i>Classifier</i>: <span lang="zh-Hant">條</span><span>／</span><span lang="zh-Hans">条</span> ${tag('m', 'Mandarin')} ${tag('c', 'Cantonese')};<span>&nbsp;</span><span>道</span> ${tag('m', 'Mandarin')})</span></span>`,
        `${label('literary, figurative')}Milky Way`,
        `${label('chiefly Cantonese')}<span class="form-of-definition use-with-mention">short for <span class="form-of-definition-link"><a href="/wiki/河粉">河粉</a></span> (héfěn)</span>`,
        'a surname, He and Ho',
      ].map((definition) => ({ definition, examples: [] })),
    },
  ],
};
const HISTORY = `<div class="mw-parser-output"><div class="mw-heading mw-heading2"><h2>Chinese</h2></div><div class="mw-heading mw-heading3"><h3>Etymology</h3></div><p>Originally particularly used for the Yellow River, with other rivers known as 水 (OC *qʰʷljil?). More was said here.</p><div class="mw-heading mw-heading3"><h3>Definitions</h3></div></div>`;

export async function aChineseCharactersWordPageReadsAsItsUsualSense(ctx) {
  const path = join(tmpdir(), 'e2e-zh-river.epub');
  writeFileSync(path, book());
  const page = await ctx.newPage();
  const asked = [];
  let releaseHistory;
  const historyHeld = new Promise((resolve) => (releaseHistory = resolve));
  page.answerOutside(async (request) => {
    const url = new URL(request.url);
    if (!url.hostname.endsWith('wiktionary.org')) return null;
    if (request.method === 'OPTIONS') return [204, ''];
    const word = url.searchParams.get('page') ?? decodeURIComponent(url.pathname.split('/').pop());
    asked.push(word);
    if (url.pathname.includes('/page/definition/')) return word === '河' ? [200, JSON.stringify(HE)] : [404, JSON.stringify({ title: 'Not found.' })];
    if (word !== '河') return [200, JSON.stringify({ error: { code: 'missingtitle' } })];
    // The history, held back until the tabs are checked, as on a slow phone network.
    await historyHeld;
    if (url.searchParams.get('prop') === 'sections') return [200, JSON.stringify({ parse: { title: '河', pageid: 1, sections: [{ toclevel: 1, level: '2', line: 'Chinese', number: '1', index: '1', anchor: 'Chinese' }] } })];
    return [200, JSON.stringify({ parse: { title: '河', pageid: 1, text: { '*': HISTORY } } })];
  });
  await page.goto(ctx.appUrl);
  await page.evaluate((theme) => {
    localStorage.setItem('hilight-analysers', JSON.stringify({ zh: 'yes' }));
    if (theme) localStorage.setItem('hilight-theme', theme);
  }, process.env.E2E_THEME ?? null);
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(path);
  await page.waitFor(() => document.querySelector('.language-pack-progress, [data-hl-finishing]') === null && !window.__e2e.busy(), { message: 'the book', timeout: 60_000 });
  const rect = await page.waitFor(() => {
    const span = window.__e2e.words('河').find((s) => window.__e2e.inView(s));
    const box = span?.getBoundingClientRect();
    return box && document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)?.closest('.book-cover') == null ? { x: box.x + box.width / 2, y: box.y + box.height / 2 } : null;
  }, { message: '河 on the page' });
  await page.longPress(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the word panel of 河' });
  await wait(page, 400);
  await page.clickButton('Open in Vocabulary', { within: '.hl-popup' });
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-word-top .vt-word-def:not(:has(.vb-quiet))') || null, { message: "河's definition", timeout: 15_000 });

  const tabs = () => page.evaluate(() => [...document.querySelectorAll('#vocab-panel .vt-tabs [role="tab"]')].map((t) => ({ name: t.textContent.trim(), waiting: t.getAttribute('aria-disabled') === 'true', x: Math.round(t.getBoundingClientRect().x), icon: t.querySelector('svg')?.innerHTML ?? '' })));
  const before = await tabs();
  assert.deepEqual(before.map((t) => [t.name, t.waiting]), [['Define', false], ['Context', false], ['Forms', false], ['Family', false], ['Origin', true]], 'Origin waits in its place');
  const head = await page.evaluate(() => document.querySelector('#vocab-panel .vt-word-def').textContent);
  assert.match(head, /^river/, `the line under the word: ${head}`);
  const senses = await page.evaluate(() => [...document.querySelectorAll('#vocab-panel .meanings-pick')].map((b) => b.textContent));
  assert.equal(senses[0], 'river, especially a smaller river. (measure words: 條／条, 道)', `the first definition: ${senses}`);
  assert.ok(senses.every((s) => !/usage note| m c/.test(s)), `no usage note pointer or dialect letters: ${senses}`);
  assert.equal(await page.evaluate(() => [...document.querySelectorAll('#vocab-panel .vt-word-empty')].length), 0, 'no second "Looking up…"');
  await shot(page, 'zh-river-define');

  releaseHistory();
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-tabs [role="tab"][aria-disabled]') === null || null, { message: 'the history in' });
  const after = await tabs();
  assert.deepEqual(after.map((t) => t.x), before.map((t) => t.x), 'no tab moved when Origin came in');
  assert.notEqual(after[4].icon, after[1].icon, 'Origin has its own icon, not Context\'s');
  assert.ok(!asked.includes('河粉'), `no page fetched for 河粉: ${asked}`);

  await page.clickButton('Family', { within: '#vocab-panel .vt-tabs' });
  const note = await page.waitFor(() => document.querySelector('#vocab-panel .vb-family-note')?.textContent || null, { message: 'what the family shares' });
  assert.match(note, /^Words written with 河, "river"\.$/, note);
  await shot(page, 'zh-river-family');

  await page.clickButton('Origin', { within: '#vocab-panel .vt-tabs' });
  const line = await page.waitFor(() => document.querySelector('#vocab-panel .vt-history-line')?.textContent || null, { message: 'the Origin line' });
  assert.equal(line, 'Originally particularly used for the Yellow River, with other rivers known as 水.');
  await shot(page, 'zh-river-origin');
}
