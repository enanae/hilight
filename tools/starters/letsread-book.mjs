/**
 * Builds a starter book, public/starters/<language>.epub, from picture-book stories in today's language from Let's Read
 * (https://www.letsreadasia.org/), The Asia Foundation's library, easiest first: Thai (letsread-th.mjs) and Indonesian
 * (letsread-id.mjs), which Global Storybooks does not have.
 *
 * Only stories under CC BY 4.0 are taken (Let's Read also has many under CC BY-NC, left out), so the whole book can
 * be shared and changed freely as long as the writers and translators are credited. The book does so on its last
 * page, in its own language like the rest of the book. The pictures are left out, and so are the pages that are not the
 * story: the funders' notices, the original publisher's description, the back-cover blurb and an answer key.
 *
 * Some more stories are kept out of the book on purpose (`heldOut`): fresh text that no tool has been tuned on, for
 * checking how well HiLight reads the language. `--held-out <folder>` writes their text there, one file each.
 *
 * Usage: node tools/starters/letsread-book.mjs <th|id> <folder of EPUB files> [--held-out <folder>]
 * Each story is Let's Read's own EPUB of it, saved as <id>.epub. The file's address is the book's `epubUrl` in
 * https://www.letsreadasia.org/api/book/<id> (on storage.googleapis.com).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { strFromU8, unzipSync } from 'fflate';
import { escape, page, writeEpub } from './epub.mjs';
import { INDONESIAN } from './letsread-id.mjs';
import { LICENCE } from './letsread-licence.mjs';
import { THAI } from './letsread-th.mjs';

/** The books, by language. */
const BOOKS = { [THAI.language]: THAI, [INDONESIAN.language]: INDONESIAN };

/** Let's Read accounts listed among the translators that are not people's names. */
const NOT_A_NAME = /^(?:ben second account|Translator One|ben\.lokshin)$/u;

/** Character references, decoded twice: some EPUB files escape them again ("&amp;nbsp;", "&amp;quot;"). */
const ENTITIES = { quot: '"', apos: "'", '#39': "'", nbsp: ' ', '#160': ' ', lt: '<', gt: '>', amp: '&' };
const unescape = (text) => text.replace(/&(quot|apos|#39|nbsp|#160|lt|gt|amp);/gu, (_, name) => ENTITIES[name]);

const decode = (html) => unescape(unescape(html.replace(/<br\s*\/?>/gu, '\n').replace(/<[^>]*>/gu, ' ')));

/**
 * The lines of some XHTML's text, each with its spaces tidied: Let's Read's text often has a space inside curly quotes
 * (“ อาม้า). Straight quotes are left as they are, since a space after one may end the quote ("…" ลูกหมูพูด).
 */
const lines = (html) =>
  decode(html)
    .split('\n')
    .map((line) => line.replace(/[ \t ]+/gu, ' ').replace(/([“‘(]) /gu, '$1').replace(/ ([”’)])/gu, '$1').trim())
    .filter(Boolean);

const pageNumber = (name) => Number(/Page_(\d+)\.xhtml$/u.exec(name)?.[1]);

/** The line after a heading of the EPUB's attribution page ("Author: Kanchan Bannerjee."), without its full stop. */
function attribution(text, heading) {
  return (new RegExp(`^${heading}:? (.*)$`, 'mu').exec(text)?.[1] ?? '').replace(/[.,]\s*$/u, '').trim();
}

/** Names in a list, each once, in the order given ("Kanchan Bannerjee , Kanchan Bannerjee" is one writer). */
const uniqueNames = (list) => [...new Set(list.split(/\s*,\s*(?:and\s+)?|\s+and\s+/u).map((name) => name.trim()).filter((name) => name && !NOT_A_NAME.test(name)))];

/** A story's title, level, credits and paragraphs, read from Let's Read's EPUB of it, for one of the BOOKS. */
export function readStory({ letsReadNumber, notStory, creditLine }, { id, master, level }, bytes) {
  const files = unzipSync(bytes);
  const text = (name) => strFromU8(files[name]);
  const opf = text(Object.keys(files).find((name) => name.endsWith('.opf')));
  const meta = (tag) => decode(new RegExp(`<dc:${tag}[^>]*>([\\s\\S]*?)</dc:${tag}>`, 'u').exec(opf)?.[1] ?? '').trim();
  const credits = lines(text('OEBPS/Copyright.xhtml').replace(/[\s\S]*<body/u, '<body')).join('\n');
  // The licence of the translation, the last one the attribution page names ("This work is a modified version of the
  // original story. © The Asia Foundation, 2017. Some rights reserved. Released under CC BY 4.0.").
  const licence = [...credits.matchAll(/Released under (CC[- ][A-Z-]+[- ][\d.]+\d)/gu)].at(-1)?.[1].replace(/-/gu, ' ');
  if (licence !== LICENCE) throw new Error(`Story ${id} is under ${licence ?? 'no licence'}, which the book cannot carry`);
  const title = meta('title');
  const blurb = new RegExp(`^${title.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')}\\s*(?:-|\\()`, 'u');
  const pages = Object.keys(files)
    .filter((name) => pageNumber(name) > 0)
    .sort((a, b) => pageNumber(a) - pageNumber(b))
    .map((name) => [...text(name).matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gu)].flatMap((match) => lines(match[1])))
    .filter((page) => page.length > 0 && !notStory.test(page.join('\n')) && !blurb.test(page[0]));
  const publisher = attribution(credits, 'Published by');
  return {
    id,
    title,
    level,
    authors: uniqueNames(attribution(credits, 'Author')).join(', '),
    publisher: /Let's Read/u.test(publisher) ? '' : publisher,
    translators: uniqueNames(attribution(credits, 'Contributing translators')).join(', '),
    source: `https://www.letsreadasia.org/read/${master}?bookLang=${letsReadNumber}`,
    // A page of its own repeating the title, as some books start, is left out too: the chapter's heading gives it.
    paragraphs: pages.flat().filter((line) => line !== title && !creditLine.test(line)),
  };
}

const readStories = (settings, list, folder) => list.map((story) => readStory(settings, story, readFileSync(join(folder, `${story.id}.epub`))));

export function buildBook(settings, folder) {
  const { language, name, text } = settings;
  const stories = readStories(settings, settings.stories, folder);
  const chapters = stories.map((story, i) => ({
    id: `story${i + 1}`,
    file: `story${i + 1}.xhtml`,
    title: story.title,
    html: page(
      story.title,
      `<h1>${escape(story.title)}</h1>\n<p class="center">${text.level} ${story.level}</p>\n${story.paragraphs.map((line) => `<p>${escape(line)}</p>`).join('\n')}`,
      language,
    ),
  }));
  const credits = `<h1>${escape(text.about)}</h1>
${text.intro.map((line) => `<p>${escape(line)}</p>`).join('\n')}
<ul>
${stories.map((story) => `<li>${escape(text.credit(story))}</li>`).join('\n')}
</ul>`;
  const book = {
    identifier: `hilight-starter-${language}-lets-read`,
    title: text.title,
    author: text.author,
    language,
    source: 'https://www.letsreadasia.org/',
    rights: `Stories from Let's Read (The Asia Foundation), translated into ${name}, under CC BY 4.0 (each named on the last page)`,
    contentsTitle: text.contents,
    modified: settings.modified,
  };
  return { stories, bytes: writeEpub(book, [...chapters, { id: 'credits', file: 'credits.xhtml', title: text.about, html: page(text.about, credits, language) }]) };
}

/** The held-out stories as plain text, one file each (<number>-<title>.txt), with a README naming their sources. */
export function writeHeldOut(settings, folder, output) {
  mkdirSync(output, { recursive: true });
  const stories = readStories(settings, settings.heldOut, folder);
  stories.forEach((story, i) => writeFileSync(join(output, `${String(i + 1).padStart(2, '0')}-${story.id.slice(0, 8)}.txt`), `${story.title}\n\n${story.paragraphs.join('\n')}\n`));
  const readme = [
    `# ${settings.name} held-out stories`,
    '',
    `CC BY 4.0 stories from Let's Read kept out of HiLight's ${settings.name} starter book (tools/starters/letsread-${settings.language}.mjs, HELD_OUT), for checking how well HiLight reads ${settings.name} on text no tool was tuned on. Once a check has used one, say so here.`,
    '',
    ...stories.map((story, i) => `${i + 1}. ${story.title} (level ${story.level}). Written by ${story.authors}${story.publisher ? ` (${story.publisher})` : ''}; translated by ${story.translators || 'The Asia Foundation'}. ${story.source}`),
    '',
  ].join('\n');
  writeFileSync(join(output, 'README.md'), readme);
  return stories;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [language, folder, flag, heldOut] = process.argv.slice(2);
  const settings = BOOKS[language];
  if (!settings || !folder || (flag && flag !== '--held-out') || (flag && !heldOut)) {
    throw new Error('Usage: node tools/starters/letsread-book.mjs <th|id> <folder of EPUB files> [--held-out <folder>]');
  }
  const output = `public/starters/${language}.epub`;
  const { stories, bytes } = buildBook(settings, folder);
  writeFileSync(output, bytes);
  console.log(`Wrote ${output}: ${stories.length} stories`);
  if (heldOut) console.log(`Wrote ${writeHeldOut(settings, folder, heldOut).length} held-out stories to ${heldOut}`);
}
