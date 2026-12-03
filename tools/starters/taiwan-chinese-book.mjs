/**
 * Builds public/starters/zh.epub, the Chinese starter book: the same 29
 * graded African Storybook stories as the Norwegian book (norwegian-book.mjs),
 * in the Mandarin translations Global Storybooks publishes (Storybooks
 * Minnesota), easiest first, written in Traditional characters with Taiwan
 * wording. Gutenberg's Chinese books are a century old (魯迅's 吶喊 of 1923
 * was the starter until December 2026), which a learner of today's Mandarin
 * should not start on.
 *
 * The site's Mandarin is in Simplified characters. OpenCC (opencc-js, preset
 * cn → twp) writes it in Traditional characters and Taiwan's words for things
 * (軟件 → 軟體); CC BY allows that change, and the last page says it was made.
 * Only the stories under a CC BY licence are taken, as in the Norwegian book.
 * The credits are in Chinese too, so that no English words are read as unknown
 * Chinese ones; the writers' names stay as the site gives them.
 *
 * Usage: node tools/starters/taiwan-chinese-book.mjs <folder of fetched pages>
 * Each story is its web page, saved as <id>.html from
 *   https://global-asp.github.io/storybooks-minnesota/stories/zh/<id>/
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as OpenCC from 'opencc-js';
import { escape, page, writeEpub } from './epub.mjs';
import { STORIES, readStory } from './norwegian-book.mjs';

const TITLE = '非洲故事集';
// The title page shows the author: in Chinese, so that no English words are read as unknown Chinese ones.
const AUTHOR = '非洲故事書';
const OUTPUT = 'public/starters/zh.epub';
const SITE = 'https://global-asp.github.io/storybooks-minnesota/stories/zh/';

/** Simplified Chinese in Traditional characters, with Taiwan's words. */
const toTaiwan = OpenCC.Converter({ from: 'cn', to: 'twp' });

const chinesePage = (title, body) => page(title, body, 'zh-TW');

/** Folk tales have no writer: the site names their origin in English, the book in Chinese. */
const FOLK_TALES = {
  'Zulu folktale': '祖魯族民間故事',
  'Southern African Folktale': '南部非洲民間故事',
  'Ghanaian folktale': '迦納民間故事',
};

const origin = (story) => FOLK_TALES[story.writer] ?? `作者：${story.writer}`;

/** A story with its title and pages in Traditional characters. */
function inTaiwanChinese(story) {
  return { ...story, title: toTaiwan(story.title), pages: story.pages.map(toTaiwan) };
}

function storyPage(story) {
  const paragraphs = story.pages.map((text) => `<p>${escape(text)}</p>`);
  return chinesePage(story.title, `<h1>${escape(story.title)}</h1>\n<p class="center">第 ${story.level} 級</p>\n${paragraphs.join('\n')}`);
}

function credits(stories) {
  const rows = stories.map(
    (story) =>
      `<li>${escape(story.title)}。${escape(origin(story))}；譯者：${escape(story.translator)}。來源：${escape(story.source)}。授權：${story.licence}（${story.licenceUrl}）。</li>`,
  );
  return `<h1>關於這本書</h1>
<p>這些故事來自 African Storybook（https://africanstorybook.org/），由 Global Storybooks 譯成中文（${SITE}）。這本書只收文字，沒有圖片。</p>
<p>原譯文是簡體字。HiLight 用 OpenCC 把它改成繁體字和台灣用語。</p>
<p>每個故事都採用創用 CC 授權，任何人都可以分享和修改，只要註明作者和譯者。</p>
<ul>
${rows.join('\n')}
</ul>`;
}

export function buildBook(folder) {
  const stories = STORIES.map((id) => inTaiwanChinese(readStory(id, readFileSync(join(folder, `${id}.html`), 'utf8'))));
  const chapters = stories.map((story, i) => ({ id: `story${i + 1}`, file: `story${i + 1}.xhtml`, title: story.title, html: storyPage(story) }));
  const book = {
    identifier: 'hilight-starter-zh-tw-global-storybooks',
    title: TITLE,
    author: AUTHOR,
    language: 'zh-TW',
    source: SITE,
    rights: 'Stories from African Storybook, translated for Global Storybooks, under CC BY 3.0 or CC BY 4.0 (each named on the last page); written in Traditional characters by HiLight',
    contentsTitle: '目錄',
    modified: '2026-12-03T00:00:00Z',
  };
  return writeEpub(book, [...chapters, { id: 'credits', file: 'credits.xhtml', title: '關於這本書', html: chinesePage('關於這本書', credits(stories)) }]);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const folder = process.argv[2];
  if (!folder) throw new Error('Usage: node tools/starters/taiwan-chinese-book.mjs <folder of fetched pages>');
  writeFileSync(OUTPUT, buildBook(folder));
  console.log(`Wrote ${OUTPUT}`);
}
