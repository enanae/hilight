/**
 * Plain text files (.txt) and subtitle files (.srt, .vtt) as books. A text file's paragraphs are the blocks between
 * its empty lines; a file wrapped at a fixed width has its lines joined back. Chapters are found by their headings
 * ("Chapter 3", "Capítulo III", "第三章"), else the text is cut into parts of a few minutes' reading.
 */
import type { DraftBook, DraftChapter } from './book-file';
import { titleFromFileName } from './book-file';
import { hyphenatedWords, joinLines } from './join-lines';

/**
 * The file's text. UTF-8 when it is valid UTF-8, UTF-16 when it starts with that mark; else the Western
 * Windows code page, which older text files from Project Gutenberg and others use.
 */
export function decodeText(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/** A line that names a chapter: a word for chapter and a number, or a number alone. */
const CHAPTER_HEADING = new RegExp(
  [
    '^(?:chapter|kapitel|capítulo|capitulo|chapitre|capitolo|hoofdstuk|kapittel|kappale|luku|rozdział|kapitola|fejezet|bölüm|глава|часть|κεφάλαιο|part|teil|parte|del|osa|chương|บทที่|अध्याय|الفصل|פרק)\\s+[\\p{L}\\p{N}]+[.:]?(?:\\s.{0,60})?$',
    '^第[\\p{N}一二三四五六七八九十百千〇零]+[章回節节話话部]',
    '^제\\s*[\\p{N}]+\\s*[장화부]',
    '^[IVXLC]{1,7}\\.?$',
    '^\\d{1,3}\\.?$',
  ].join('|'),
  'iu',
);

/** Whether a paragraph is a chapter's heading: one short line that names a chapter. */
export const isChapterHeading = (paragraph: string): boolean => paragraph.length <= 80 && CHAPTER_HEADING.test(paragraph.trim());

/** About how many words a part has when the text gives no chapters: a few minutes' reading. */
const WORDS_PER_PART = 2500;

const wordCount = (text: string): number => {
  const spaced = text.split(/\s+/u).filter(Boolean).length;
  const unspaced = (text.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/gu) ?? []).length;
  return spaced + unspaced / 2;
};

/** The paragraphs in chapters: at their headings when at least two are found, else in numbered parts. */
export function chaptersOf(paragraphs: string[], title: string): DraftChapter[] {
  const headings = paragraphs.filter(isChapterHeading).length;
  const chapters: DraftChapter[] = [];
  if (headings >= 2) {
    for (const paragraph of paragraphs) {
      if (isChapterHeading(paragraph)) chapters.push({ title: paragraph.trim(), paragraphs: [] });
      else {
        if (!chapters.length) chapters.push({ title, paragraphs: [] });
        chapters[chapters.length - 1]!.paragraphs.push(paragraph);
      }
    }
    return chapters.filter((chapter) => chapter.paragraphs.length > 0);
  }
  let words = 0;
  for (const paragraph of paragraphs) {
    if (!chapters.length || words >= WORDS_PER_PART) {
      chapters.push({ title: `Part ${chapters.length + 1}`, paragraphs: [] });
      words = 0;
    }
    chapters[chapters.length - 1]!.paragraphs.push(paragraph);
    words += wordCount(paragraph);
  }
  // A short text is one chapter, named by the book.
  if (chapters.length === 1) chapters[0]!.title = title;
  return chapters;
}

/** The text's paragraphs: blocks between empty lines, their lines joined; a text without empty lines has one per line. */
export function paragraphsOf(text: string): string[] {
  const lines = text.replace(/\r\n?/gu, '\n').replace(/^﻿/u, '').split('\n');
  const hasBlankLines = lines.some((line, i) => i > 0 && line.trim() === '' && lines[i - 1]!.trim() !== '');
  const keepHyphen = hyphenatedWords(text);
  if (!hasBlankLines) return lines.map((line) => line.replace(/\s+/gu, ' ').trim()).filter(Boolean);
  const paragraphs: string[] = [];
  let block: string[] = [];
  const close = () => {
    const joined = joinLines(block, keepHyphen).replace(/\s+/gu, ' ').trim();
    if (joined) paragraphs.push(joined);
    block = [];
  };
  for (const line of lines) {
    if (line.trim() === '') close();
    // A heading on its own line, right above its text, is still its own paragraph.
    else if (block.length === 0 && isChapterHeading(line) ) {
      block.push(line);
      close();
    } else block.push(line);
  }
  close();
  return paragraphs;
}

export function textBook(bytes: Uint8Array, fileName: string): DraftBook {
  const title = titleFromFileName(fileName);
  return { title, author: '', chapters: chaptersOf(paragraphsOf(decodeText(bytes)), title) };
}

/** A cue's timing line: "00:01:02,500 --> 00:01:04,000" (SRT) or "01:02.500 --> 01:04.000" (WebVTT). */
const TIMING = /^\s*((?:\d+:)?\d{1,2}:\d{2}[.,]\d{1,3})\s*-->\s*((?:\d+:)?\d{1,2}:\d{2}[.,]\d{1,3})/u;

const seconds = (time: string): number => time.replace(',', '.').split(':').reduce((sum, part) => sum * 60 + Number(part), 0);

/** A pause between cues this long or longer starts a new paragraph. */
const PARAGRAPH_PAUSE = 2.5;
/** How many minutes of a film or show one chapter covers. */
const MINUTES_PER_PART = 10;

/** A cue's text without its styling: tags (<i>, {\an8}), and a speaker's dash at a line's start stays. */
const cueText = (lines: string[]): string =>
  joinLines(lines.map((line) => line.replace(/<[^>]*>/gu, '').replace(/\{\\[^}]*\}/gu, '').trim()));

/**
 * Subtitles as a book: the cues' text, without numbers, times or styling, in paragraphs broken at pauses, and in
 * chapters of ten minutes each, named by their time ("0:10–0:20").
 */
export function subtitlesBook(bytes: Uint8Array, fileName: string): DraftBook {
  const lines = decodeText(bytes).replace(/\r\n?/gu, '\n').replace(/^﻿/u, '').split('\n');
  const cues: { start: number; end: number; text: string }[] = [];
  for (let i = 0; i < lines.length; i++) {
    const timing = TIMING.exec(lines[i]!);
    if (!timing) continue;
    const text: string[] = [];
    while (i + 1 < lines.length && lines[i + 1]!.trim() !== '') text.push(lines[++i]!);
    const said = cueText(text);
    if (said) cues.push({ start: seconds(timing[1]!), end: seconds(timing[2]!), text: said });
  }
  const clock = (minutes: number) => `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
  const chapters: DraftChapter[] = [];
  let paragraph: string[] = [];
  let lastEnd = -Infinity;
  let part = -1;
  const close = () => {
    if (paragraph.length) chapters[chapters.length - 1]!.paragraphs.push(paragraph.join(' '));
    paragraph = [];
  };
  for (const cue of cues) {
    const cuePart = Math.floor(cue.start / 60 / MINUTES_PER_PART);
    if (cuePart !== part) {
      if (chapters.length) close();
      part = cuePart;
      chapters.push({ title: `${clock(part * MINUTES_PER_PART)}–${clock((part + 1) * MINUTES_PER_PART)}`, paragraphs: [] });
    } else if (cue.start - lastEnd >= PARAGRAPH_PAUSE) close();
    paragraph.push(cue.text);
    lastEnd = cue.end;
  }
  if (chapters.length) close();
  return { title: titleFromFileName(fileName), author: '', chapters };
}
