#!/usr/bin/env node
/**
 * Makes the starter books in public/starters/ from Project Gutenberg's own
 * files in tools/starters/gutenberg/ (sources: tools/starters/SOURCES.md).
 *
 * A new reader should land on the first line of the first story, in the
 * language they chose. Gutenberg's files open on a cover, Gutenberg's notice
 * and licence in English, a title page, contents, and for some books an
 * English preface; some end with an English vocabulary. So each book is cut
 * as tools/starters/books.mjs says:
 *
 * - Gutenberg's header and footer (its notice and licence) go, and so does
 *   every other mention of Project Gutenberg. Its licence allows a changed
 *   copy only when all references to Project Gutenberg are removed (section
 *   1.C); the sources are credited in SOURCES.md, outside the books.
 * - Everything before the first story and after the last one goes.
 * - Each story becomes its own file, so that "Next chapter" goes to the next
 *   story, and the contents list one entry per story.
 * - Links to what was taken out are unwrapped; note markers that lead to
 *   taken-out notes are removed.
 * - A drop cap drawn as a picture of its letter becomes the letter.
 * - The book is labelled with the language it is written in.
 *
 * Title and author stay as Gutenberg gives them: the app knows a book by them.
 *
 * Run from the repository root: node tools/clean-starters.mjs [language ...]
 * It fails when a book still mentions Gutenberg or a cut finds nothing.
 */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { posix } from 'node:path';
import { unzipSync, zipSync, strFromU8, strToU8 } from 'fflate';
import { JSDOM } from 'jsdom';
import { BOOKS } from './starters/books.mjs';

const SOURCE_DIR = 'tools/starters/gutenberg';
const TARGET_DIR = 'public/starters';
/** A story with fewer characters of text than this is a part's title page, and joins the story after it. */
const TITLE_ONLY_CHARS = 200;
const XHTML_NS = 'http://www.w3.org/1999/xhtml';
const MENTIONS_GUTENBERG = /gutenberg/i;

const { window } = new JSDOM('');
const parser = new window.DOMParser();
const serializer = new window.XMLSerializer();

function parse(text, type) {
  const doc = parser.parseFromString(text, type);
  if (doc.getElementsByTagName('parsererror').length > 0) throw new Error(`Not well-formed ${type}`);
  return doc;
}

function escapeXml(text) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function textOf(el) {
  return el.textContent.replace(/\s+/g, ' ').trim();
}

/** The book's package: where its files are, its spine of text files, its metadata. */
function readPackage(files) {
  const container = parse(strFromU8(files['META-INF/container.xml']), 'application/xml');
  const opfPath = container.getElementsByTagName('rootfile')[0].getAttribute('full-path');
  const opf = parse(strFromU8(files[opfPath]), 'application/xml');
  const dir = posix.dirname(opfPath);
  const manifest = new Map();
  for (const item of opf.getElementsByTagName('item')) {
    manifest.set(item.getAttribute('id'), {
      href: item.getAttribute('href'),
      path: posix.join(dir, item.getAttribute('href')),
      type: item.getAttribute('media-type'),
      properties: item.getAttribute('properties') ?? '',
    });
  }
  const spine = [...opf.getElementsByTagName('itemref')]
    .map((ref) => manifest.get(ref.getAttribute('idref')))
    .filter((item) => /html/.test(item.type));
  return { opf, dir, manifest, spine };
}

/** A spine file's document, with Gutenberg's header and footer taken out. */
function readSection(files, item) {
  const doc = parse(strFromU8(files[item.path]), 'application/xhtml+xml');
  for (const el of [...doc.querySelectorAll('#pg-header, #pg-footer, .pg-boilerplate')]) el.remove();
  return doc;
}

/**
 * Every element of the books' text that a cut can fall on, in reading order,
 * each a child of its file's <body>: a wrapper that holds one of the cut
 * points is replaced by its children.
 */
function blocksOf(sections, isCut) {
  const blocks = [];
  for (const { doc, item } of sections) {
    const body = doc.getElementsByTagNameNS(XHTML_NS, 'body')[0];
    for (const cut of [...body.querySelectorAll('*')].filter(isCut)) {
      for (let parent = cut.parentElement; parent && parent !== body; parent = cut.parentElement) parent.replaceWith(...parent.childNodes);
    }
    for (const node of [...body.childNodes]) blocks.push({ node, doc, item });
  }
  return blocks;
}

function findIndex(blocks, test, what) {
  const index = blocks.findIndex(({ node }) => node.nodeType === 1 && test(node));
  if (index < 0) throw new Error(`Found no ${what}`);
  return index;
}

/** The stories: runs of blocks, each starting at a story's first element. */
function stories(blocks, book) {
  const from = findIndex(blocks, book.from, 'first story');
  const until = book.until ? findIndex(blocks, book.until, 'end of the last story') : blocks.length;
  const kept = blocks.slice(from, until);
  const runs = [];
  for (const block of kept) {
    const starts = runs.length === 0 || (block.node.nodeType === 1 && book.story(block.node));
    if (starts) runs.push([block]);
    else runs.at(-1).push(block);
  }
  // A part's title page (a heading alone) joins the story after it.
  const merged = [];
  let pending = [];
  for (const run of runs) {
    const all = [...pending, ...run];
    const chars = all.reduce((sum, { node }) => sum + node.textContent.replace(/\s/g, '').length, 0);
    if (chars < TITLE_ONLY_CHARS && run !== runs.at(-1)) pending = all;
    else {
      merged.push(all);
      pending = [];
    }
  }
  return merged;
}

/**
 * A story's title, for the contents: the text of its first element that
 * starts a story or is a heading, without a note marker. A chapter number
 * alone ("IV.") gets the chapter's name from the next heading.
 */
function storyTitle(body, book) {
  const headings = [...body.querySelectorAll('*')].filter((el) => book.story(el) || book.from(el) || /^h[1-6]$/.test(el.localName));
  const label = (el) => (el ? textOf(el).replace(/\s*[[(]\d+[\])]$/, '') : '');
  const first = label(headings[0]);
  if (/^[IVXLCDM\d]+\.?$/.test(first) && headings[1]) return `${first} ${label(headings[1])}`;
  return first || textOf(body).slice(0, 40);
}

/**
 * A drop cap drawn as a picture of its letter becomes the letter, so the
 * first word reads whole ("E" + "ntre" is "Entre").
 */
function lettersForDropCaps(body) {
  for (const img of [...body.querySelectorAll('img[alt]')]) {
    const letter = img.getAttribute('alt');
    if (!/^\p{L}$/u.test(letter)) continue;
    const parent = img.parentElement;
    const holder = parent?.localName === 'span' && parent.children.length === 1 && parent.textContent.trim() === '' ? parent : img;
    holder.replaceWith(body.ownerDocument.createTextNode(letter));
  }
}

/** The element renamed, with its attributes (but its inline style) and its content. */
function renamed(el, localName) {
  const other = el.ownerDocument.createElementNS(XHTML_NS, localName);
  for (const { name, value } of [...el.attributes]) if (name !== 'style') other.setAttribute(name, value);
  other.append(...el.childNodes);
  el.replaceWith(other);
  return other;
}

/** A story's title that is not set as a main heading becomes one, so the text reads as a story's start. */
function asHeading(el) {
  return /^(p|h[3-6])$/.test(el.localName) ? renamed(el, 'h2') : el;
}

function head(doc, item, newDir) {
  const parts = [];
  for (const el of doc.getElementsByTagNameNS(XHTML_NS, 'head')[0]?.children ?? []) {
    if (el.localName === 'style') parts.push(serializer.serializeToString(el));
    if (el.localName === 'link' && /stylesheet/.test(el.getAttribute('rel') ?? '')) {
      const href = posix.relative(newDir, posix.join(posix.dirname(item.path), el.getAttribute('href')));
      parts.push(`<link rel="stylesheet" type="text/css" href="${escapeXml(href)}"/>`);
    }
  }
  return parts.join('\n');
}

/** The note markers and links that lead to what was taken out, and the links between the new files. */
function relink(storyFiles) {
  const fileOfId = new Map();
  for (const file of storyFiles) for (const el of file.body.querySelectorAll('[id]')) fileOfId.set(el.id, file.name);
  for (const file of storyFiles) {
    for (const link of [...file.body.querySelectorAll('a[href]')]) {
      const href = link.getAttribute('href');
      if (/^[a-z][a-z0-9+.-]*:/i.test(href)) {
        if (MENTIONS_GUTENBERG.test(href)) link.replaceWith(...link.childNodes);
        continue;
      }
      const fragment = href.includes('#') ? href.slice(href.indexOf('#') + 1) : null;
      const target = fragment && fileOfId.get(fragment);
      if (target) {
        link.setAttribute('href', target === file.name ? `#${fragment}` : `${target}#${fragment}`);
      } else if (/fnanchor/.test(link.getAttribute('class') ?? '') || /^\s*[[(]\d+[\])]\s*$/.test(link.textContent)) {
        link.remove();
      } else {
        link.replaceWith(...link.childNodes);
      }
    }
  }
}

function sectionFile({ title, language, headMarkup, body }) {
  const inner = [...body.childNodes].map((node) => serializer.serializeToString(node)).join('');
  return `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${language}" xml:lang="${language}">
<head>
<meta charset="utf-8"/>
<title>${escapeXml(title)}</title>
${headMarkup}
</head>
<body>${inner.replace(/ xmlns="http:\/\/www\.w3\.org\/1999\/xhtml"/g, '')}</body>
</html>
`;
}

function navFile(bookTitle, language, entries) {
  const items = entries.map(({ name, title }) => `<li><a href="${name}">${escapeXml(title)}</a></li>`).join('\n');
  return `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${language}" xml:lang="${language}">
<head><meta charset="utf-8"/><title>${escapeXml(bookTitle)}</title></head>
<body>
<nav epub:type="toc" id="toc"><ol>
${items}
</ol></nav>
</body>
</html>
`;
}

function packageFile({ title, creators, language, identifier, manifest, spine }) {
  const authors = creators.map((name, i) => `<dc:creator id="creator${i}">${escapeXml(name)}</dc:creator>`).join('\n');
  const items = manifest
    .map(({ id, href, type, properties }) => `<item id="${id}" href="${escapeXml(href)}" media-type="${type}"${properties ? ` properties="${properties}"` : ''}/>`)
    .join('\n');
  return `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id" xml:lang="${language}">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="id">${escapeXml(identifier)}</dc:identifier>
<dc:title>${escapeXml(title)}</dc:title>
${authors}
<dc:language>${language}</dc:language>
<meta property="dcterms:modified">2026-12-02T00:00:00Z</meta>
</metadata>
<manifest>
${items}
</manifest>
<spine>
${spine.map((id) => `<itemref idref="${id}"/>`).join('\n')}
</spine>
</package>
`;
}

/** Everything a set of story files refers to: pictures and stylesheets, by their path in the zip. */
function referencedPaths(storyFiles, files, dir) {
  const paths = new Set();
  const add = (from, href) => {
    if (!href || /^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith('#')) return;
    const path = posix.normalize(posix.join(from, href.split('#')[0]));
    if (files[path]) paths.add(path);
  };
  for (const file of storyFiles) {
    for (const el of file.body.querySelectorAll('img[src]')) add(dir, el.getAttribute('src'));
    for (const el of file.body.querySelectorAll('image')) add(dir, el.getAttribute('xlink:href') ?? el.getAttribute('href'));
    for (const match of file.headMarkup.matchAll(/href="([^"]*)"/g)) add(dir, match[1]);
  }
  // Pictures named in the stylesheets (backgrounds, borders).
  for (const path of [...paths].filter((p) => p.endsWith('.css'))) {
    for (const match of strFromU8(files[path]).matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)) add(posix.dirname(path), match[1]);
  }
  return paths;
}

/** A stylesheet without its comments and without the rules for Gutenberg's header, footer and licence. */
function withoutGutenbergRules(css) {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/([^{}]+)\{[^{}]*\}/g, (rule, selector) => (/pg-|gutenberg/i.test(selector) ? '' : rule));
}

const MEDIA_TYPES = { css: 'text/css', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', svg: 'image/svg+xml' };

export function cleanBook(bytes, language, book) {
  const files = unzipSync(bytes);
  const { opf, dir, spine } = readPackage(files);
  const sections = spine.map((item) => ({ item, doc: readSection(files, item) }));
  const isCut = (el) => book.from(el) || (book.until?.(el) ?? false) || book.story(el) || (book.drop?.(el) ?? false);
  const blocks = blocksOf(sections, isCut);
  for (const block of blocks) if (block.node.nodeType === 1 && book.drop?.(block.node)) block.node.remove();
  const runs = stories(blocks.filter(({ node }) => node.parentNode), book);

  const storyFiles = runs.map((run, i) => {
    const name = `story-${String(i + 1).padStart(3, '0')}.xhtml`;
    const { doc, item } = run[0];
    const body = doc.createElementNS(XHTML_NS, 'body');
    for (const { node } of run) body.append(node);
    lettersForDropCaps(body);
    if (book.paragraph) for (const el of [...body.querySelectorAll('*')].filter(book.paragraph)) renamed(el, 'p');
    const title = storyTitle(body, book);
    const first = [...body.children].find((el) => book.story(el) || book.from(el));
    if (first) asHeading(first);
    return { name, body, title, headMarkup: head(doc, item, dir), language };
  });
  relink(storyFiles);

  const metadata = opf.getElementsByTagName('metadata')[0];
  const title = textOf(metadata.getElementsByTagName('dc:title')[0]);
  // A book of one story: the contents name it by the book's title.
  if (storyFiles.length === 1) storyFiles[0].title = title.split(':')[0].trim();
  const creators = [...metadata.getElementsByTagName('dc:creator')].map(textOf);
  const out = {
    mimetype: strToU8('application/epub+zip'),
    'META-INF/container.xml': strToU8(`<?xml version="1.0"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
<rootfiles><rootfile full-path="${posix.join(dir, 'content.opf')}" media-type="application/oebps-package+xml"/></rootfiles>
</container>
`),
  };
  const manifest = [];
  for (const file of storyFiles) {
    out[posix.join(dir, file.name)] = strToU8(sectionFile(file));
    manifest.push({ id: file.name.replace('.xhtml', ''), href: file.name, type: 'application/xhtml+xml' });
  }
  out[posix.join(dir, 'nav.xhtml')] = strToU8(navFile(title, language, storyFiles));
  manifest.push({ id: 'nav', href: 'nav.xhtml', type: 'application/xhtml+xml', properties: 'nav' });
  referencedPaths(storyFiles, files, dir).forEach((path) => {
    out[path] = path.endsWith('.css') ? strToU8(withoutGutenbergRules(strFromU8(files[path]))) : files[path];
    const href = posix.relative(dir, path);
    manifest.push({ id: `res-${manifest.length}`, href, type: MEDIA_TYPES[path.split('.').pop().toLowerCase()] ?? 'application/octet-stream' });
  });
  out[posix.join(dir, 'content.opf')] = strToU8(packageFile({
    title,
    creators,
    language,
    identifier: `urn:hilight:starter:${language}`,
    manifest,
    spine: storyFiles.map((file) => file.name.replace('.xhtml', '')),
  }));

  for (const [path, data] of Object.entries(out)) {
    if (/\.(x?html?|opf|css|ncx)$/.test(path) && MENTIONS_GUTENBERG.test(strFromU8(data))) {
      const at = strFromU8(data).search(MENTIONS_GUTENBERG);
      throw new Error(`${path} still mentions Gutenberg: …${strFromU8(data).slice(Math.max(0, at - 80), at + 40)}…`);
    }
  }
  for (const file of storyFiles) {
    for (const img of file.body.querySelectorAll('img[src]')) {
      const path = posix.normalize(posix.join(dir, img.getAttribute('src')));
      if (!out[path]) throw new Error(`${file.name} shows a picture that is not in the book: ${path}`);
    }
  }
  // The mimetype first and stored, as the format asks.
  const { mimetype, ...rest } = out;
  return {
    zip: zipSync({ mimetype: [mimetype, { level: 0 }], ...rest }, { level: 9, mtime: new Date('2026-12-02T00:00:00Z') }),
    stories: storyFiles.map((file) => file.title),
  };
}

function main() {
  const asked = process.argv.slice(2);
  const languages = readdirSync(SOURCE_DIR).filter((name) => name.endsWith('.epub')).map((name) => name.replace('.epub', ''));
  for (const language of asked.length ? asked : languages) {
    const book = BOOKS[language];
    if (!book) throw new Error(`No cut for ${language} in tools/starters/books.mjs`);
    const { zip, stories: titles } = cleanBook(readFileSync(`${SOURCE_DIR}/${language}.epub`), language, book);
    writeFileSync(`${TARGET_DIR}/${language}.epub`, zip);
    console.log(`${language}: ${titles.length} stories, ${Math.round(zip.length / 1024)} KB: ${titles.slice(0, 3).join(' | ')}${titles.length > 3 ? ' | …' : ''}`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main();
