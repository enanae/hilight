/**
 * Builds public/starters/ko.epub, the Korean starter book: fairy tales by
 * Bang Jeong-hwan (방정환, 1899–1931), in the modern spelling of Korean
 * Wikisource's transcriptions. Project Gutenberg has no Korean book to offer.
 *
 * The tales are public domain (the author died in 1931). Wikisource's own
 * edits to its pages are under CC BY-SA 4.0, so the book credits Wikisource
 * and carries that licence on its last page, in Korean like the rest of
 * the book, so that no English words are read as unknown Korean ones.
 *
 * Usage: node tools/starters/korean-book.mjs <folder of fetched pages>
 * Each page is its wiki text, saved as <name>.wiki from
 *   https://ko.wikisource.org/wiki/<name>?action=raw
 * (a page that only redirects is fetched again from the page it names).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { escape, page, writeEpub } from './epub.mjs';

const TITLE = '방정환 동화';
const AUTHOR = '방정환';
const OUTPUT = 'public/starters/ko.epub';

/** The tales, easiest first: short folk tales told to children. */
export const TALES = [
  '금도끼',
  '호랑이_형님',
  '두더지의_혼인',
  '이상한_샘물',
  '까치의_옷',
  '시골쥐_서울_구경',
  '꼬부랑_할머니',
  '옹기_셈',
  '과거_문제',
  '겁쟁이_도적',
  '무서운_두꺼비',
  '제일_짧은_동화',
];

/** The value of a field of the page's header template ({{머리말 |설명 = …}}), or ''. */
function headerField(wikitext, field) {
  return wikitext.match(new RegExp(`\\|\\s*${field}\\s*=([^\\n|]*)`))?.[1].trim() ?? '';
}

/** Wiki markup inside a line, as XHTML: links to their words, bold kept, entities decoded. */
function inline(text) {
  return escape(
    text
      .replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, '$1')
      .replace(/\[\[([^\]]*)\]\]/g, '$1')
      .replace(/&nbsp;|&#160;/g, ' ')
      .replace(/<ref[^>]*>[\s\S]*?<\/ref>|<ref[^>]*\/>/g, ''),
  )
    .replace(/'''(.+?)'''/g, '<b>$1</b>')
    .replace(/''(.+?)''/g, '<i>$1</i>')
    .trim();
}

/** A tale's body as XHTML: its paragraphs and section headings, the page header and licence notes left out. */
export function taleBody(wikitext) {
  const text = wikitext
    .replace(/\{\{머리말[\s\S]*?\n\}\}/, '')
    .replace(/\n==\s*(라이선스|저작권)\s*==[\s\S]*$/, '')
    .replace(/\[\[(분류|Category):[^\]]*\]\]/g, '')
    .replace(/\{\{center\|([\s\S]*?)\}\}/g, (_, words) => `\n\n%CENTER%${words.replace(/\n/g, ' ')}\n\n`)
    .replace(/\{\{[^{}]*\}\}/g, '')
    .replace(/<\/?div[^>]*>/g, '')
    .replace(/<br\s*\/?>\s*/g, '\n');
  const blocks = [];
  for (const line of text.split('\n')) {
    const heading = line.match(/^=+\s*(.+?)\s*=+\s*$/);
    if (heading) blocks.push(`<h2>${inline(heading[1])}</h2>`);
    else if (line.startsWith('%CENTER%')) blocks.push(`<p class="center">${inline(line.slice(8))}</p>`);
    else if (inline(line)) blocks.push(`<p>${inline(line)}</p>`);
  }
  return blocks.join('\n');
}

const koreanPage = (title, body) => page(title, body, 'ko');

function credits(tales) {
  const rows = tales.map((tale) => `<li>${escape(tale.title)}: ${escape(tale.source)}</li>`);
  return `<h1>이 책에 대하여</h1>
<p>방정환(1899–1931)이 잡지 《어린이》에 발표한 동화를 모았습니다. 이 동화들은 저작권 보호 기간이 끝난 공유 저작물입니다.</p>
<p>본문은 한국어 위키문헌(https://ko.wikisource.org/wiki/저자:방정환)의 현대 표기 판을 따랐습니다. 위키문헌의 편집은 크리에이티브 커먼즈 저작자표시-동일조건변경허락 4.0 라이선스(https://creativecommons.org/licenses/by-sa/4.0/deed.ko)로 이용할 수 있으며, 이 책도 같은 라이선스로 나누고 고칠 수 있습니다.</p>
<ul>
${rows.join('\n')}
</ul>`;
}

export function buildBook(folder) {
  const tales = TALES.map((name) => {
    const wikitext = readFileSync(join(folder, `${name}.wiki`), 'utf8');
    // "두더지의 혼인(婚姻)": the title without the Chinese characters added for readers of the time.
    const title = headerField(wikitext, '제목').replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim() || name.replace(/_/g, ' ');
    return { title, source: headerField(wikitext, '설명'), body: taleBody(wikitext) };
  });
  const chapters = tales.map((tale, i) => ({ id: `tale${i + 1}`, file: `tale${i + 1}.xhtml`, title: tale.title, html: koreanPage(tale.title, `<h1>${escape(tale.title)}</h1>\n${tale.body}`) }));
  const book = {
    identifier: 'hilight-starter-ko-bang-jeonghwan',
    title: TITLE,
    author: AUTHOR,
    language: 'ko',
    source: 'https://ko.wikisource.org/wiki/저자:방정환',
    rights: 'Public domain text; Wikisource transcription under CC BY-SA 4.0',
    contentsTitle: '목차',
    modified: '2026-12-02T00:00:00Z',
  };
  return writeEpub(book, [...chapters, { id: 'credits', file: 'credits.xhtml', title: '이 책에 대하여', html: koreanPage('이 책에 대하여', credits(tales)) }]);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const folder = process.argv[2];
  if (!folder) throw new Error('Usage: node tools/starters/korean-book.mjs <folder of fetched pages>');
  writeFileSync(OUTPUT, buildBook(folder));
  console.log(`Wrote ${OUTPUT}`);
}
