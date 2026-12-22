/**
 * Very long books and a huge Vocabulary, for the memory checks of e2e/long-book-memory.e2e.mjs (Ane, 18 Dec 2026:
 * 默读, a Chinese novel of about a million characters, closed on her iPhone after a few Next words; "we should have
 * tested the edge cases of very long books or huge vocabularies").
 *
 * A book is made from the paragraphs of the language's starter book (public/starters/<lang>.epub), shuffled into
 * chapters by a fixed seed until it holds about a million characters, so that its chapters differ as a novel's do. The
 * reader's backup holds the book and tens of thousands of saved words in its language, and is opened as a reader
 * moving to a new device opens it: Restore from backup, then Continue reading.
 */
import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { epub, paragraphs } from './books.mjs';

/** About how many characters each book holds: 默读 has about a million. */
export const LONG_BOOK_CHARACTERS = 1_000_000;
/** How many saved words the reader has. */
export const HUGE_VOCABULARY = 30_000;
/** Far more than a keen reader saves in years in one language: the stack check of e2e/long-book-memory.e2e.mjs. */
export const LARGEST_VOCABULARY = 100_000;
/** Paragraphs in a chapter. */
const PARAGRAPHS_PER_CHAPTER = 120;
/** In every chapter file, so that a test can count how often the book's chapters are read. */
export const CHAPTER_MARK = 'long-book-chapter';

const DAY = 24 * 60 * 60 * 1000;
const STARTERS = new URL('../../public/starters/', import.meta.url);

/** Mulberry32: a small generator of numbers in [0, 1) from a seed. */
function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The files of a zip, by name (stored or deflated entries, as epubs have). */
function unzip(bytes) {
  const files = new Map();
  const end = bytes.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const count = bytes.readUInt16LE(end + 10);
  let at = bytes.readUInt32LE(end + 16);
  for (let i = 0; i < count; i++) {
    const method = bytes.readUInt16LE(at + 10);
    const size = bytes.readUInt32LE(at + 20);
    const nameLength = bytes.readUInt16LE(at + 28);
    const extraLength = bytes.readUInt16LE(at + 30);
    const commentLength = bytes.readUInt16LE(at + 32);
    const local = bytes.readUInt32LE(at + 42);
    const name = bytes.subarray(at + 46, at + 46 + nameLength).toString('utf8');
    const start = local + 30 + bytes.readUInt16LE(local + 26) + bytes.readUInt16LE(local + 28);
    const data = bytes.subarray(start, start + size);
    files.set(name, method === 8 ? inflateRawSync(data) : data);
    at += 46 + nameLength + extraLength + commentLength;
  }
  return files;
}

/** The paragraphs of the language's starter book, as plain text. */
function starterParagraphs(language) {
  const files = unzip(readFileSync(new URL(`${language}.epub`, STARTERS)));
  const found = [];
  for (const [name, data] of [...files].sort(([a], [b]) => a.localeCompare(b))) {
    if (!/\.x?html?$/.test(name)) continue;
    for (const [, inner] of data.toString('utf8').matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)) {
      const text = inner.replace(/<[^>]*>/g, '').replace(/&[a-z]+;|&#\d+;/g, ' ').replace(/\s+/g, ' ').trim();
      if (text.length > 20) found.push(text);
    }
  }
  return found;
}

/** The chapters of a long book in `language`: each a fixed-seed shuffle of the starter's paragraphs. */
export function longChapters(language) {
  const source = starterParagraphs(language);
  const next = random(18_12_2026);
  const chapters = [];
  let characters = 0;
  while (characters < LONG_BOOK_CHARACTERS) {
    const shuffled = [...source];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const text = shuffled.slice(0, PARAGRAPHS_PER_CHAPTER);
    chapters.push(text);
    characters += text.reduce((sum, p) => sum + p.length, 0);
  }
  return chapters;
}

/**
 * A book of one long chapter in `language`, about `characters` long: the starter's paragraphs shuffled as for
 * longChapters, all in one file (as many epubs keep a whole book), below the size at which a file is shown in parts.
 * @returns {Uint8Array} the epub's bytes
 */
export function longChapterBook(language, characters = 150_000) {
  const text = [];
  let length = 0;
  for (const paragraph of longChapters(language).flat()) {
    if (length >= characters) break;
    text.push(paragraph.replace(/[<>&]/g, ' '));
    length += paragraph.length;
  }
  return epub({
    id: `e2e-long-chapter-${language}`,
    title: `Long chapter (${language})`,
    author: 'Speed check',
    lang: language,
    toc: [{ label: '1', href: 'c0.xhtml' }],
    sections: [{ file: 'c0.xhtml', title: '1', body: `<h2 class="${CHAPTER_MARK}">1</h2>\n${paragraphs(text)}` }],
  });
}

/**
 * The book's text in the shape asked for: its chapters as they are, all of them in one chapter (as many epubs keep a
 * whole book in one file), or all in one paragraph (as a .txt with no line breaks, or a web novel copied as one line).
 */
function shaped(chapters, shape) {
  if (shape === 'one chapter') return [chapters.flat()];
  if (shape === 'one paragraph') return [[chapters.flat().join(' ')]];
  return chapters;
}

/** Words to save: the book's own words (runs of letters; for Chinese and Japanese, pairs of characters), then made-up ones. */
function savedWords(language, chapters, count) {
  const text = chapters.flat().join('\n');
  // Chinese and Japanese are written without spaces: two characters at a time stand in for words.
  const cjk = language === 'zh' || language === 'ja';
  const own = cjk ? [...text.matchAll(/(?=([\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]{2}))/gu)].map((m) => m[1]) : [...text.matchAll(/\p{L}+/gu)].map((m) => m[0].toLowerCase());
  const words = new Set(own);
  const letters = cjk ? [...new Set(text.match(/\p{Script=Han}/gu))] : [...'abcdefghijlmnoprstuvz'];
  const next = random(30_000);
  while (words.size < count) {
    const length = cjk ? 2 + Math.floor(next() * 2) : 4 + Math.floor(next() * 6);
    words.add(Array.from({ length }, () => letters[Math.floor(next() * letters.length)]).join(''));
  }
  return [...words].slice(0, count);
}

/**
 * A long book in `language` and a backup holding it with `words` saved words, dated around `now`.
 * @returns {{ backup: object, title: string, chapters: number }}
 */
export function longBookReader(language, { now = Date.now(), words: count = HUGE_VOCABULARY, shape = 'chapters', distinct = false, packUsed = false } = {}) {
  // `distinct`: each paragraph starts with its number, so that no two are the same text, as in a real book (the
  // starter's paragraphs shuffled repeat, and a language pack splits each text once).
  let number = 0;
  const chapters = shaped(distinct ? longChapters(language).map((chapter) => chapter.map((text) => `${++number}. ${text}`)) : longChapters(language), shape);
  const title = distinct ? `Long book (${language}, every paragraph its own)` : `Long book (${language})`;
  const author = 'Memory check';
  const bytes = epub({
    id: `e2e-long-${language}${distinct ? '-distinct' : ''}`,
    title,
    author,
    lang: language,
    toc: chapters.map((_, i) => ({ label: `${i + 1}`, href: `c${i}.xhtml` })),
    sections: chapters.map((text, i) => ({
      file: `c${i}.xhtml`,
      title: `${i + 1}`,
      body: `<h2 class="${CHAPTER_MARK}">${i + 1}</h2>\n${paragraphs(text.map((p) => p.replace(/[<>&]/g, ' ')))}`,
    })),
  });
  const next = random(7);
  const words = savedWords(language, chapters, count).map((word) => ({
    language,
    word,
    level: next() < 0.6 ? 2 : 1,
    changed: now - Math.floor(next() * 60 * DAY),
  }));
  const key = `${title}\n${author}`;
  const backup = {
    app: 'hilight',
    backup: 1,
    created: new Date(now - DAY).toISOString(),
    device: 'iPhone',
    words,
    books: [
      {
        id: key,
        name: `long-${language}.epub`,
        title,
        author,
        language,
        sectionIndex: 0,
        scrollFraction: 0,
        sectionCount: chapters.length,
        openedAt: now - DAY,
        data: Buffer.from(bytes).toString('base64'),
      },
    ],
    settings: {
      language,
      bookLanguages: [{ book: key, language }],
      bookPositions: [{ book: key, sectionIndex: 0, scrollFraction: 0 }],
      // `packUsed`: the words were saved with the language pack on, so they are not moved to its dictionary forms again.
      ...(packUsed && { wordsMovedToPack: language === 'zh' ? ['zh-cn', 'zh-tw'] : [language] }),
    },
  };
  return { backup, title, chapters: chapters.length };
}
