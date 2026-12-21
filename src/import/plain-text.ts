/**
 * Plain text files (.txt) and subtitle files (.srt, .vtt) as books. A text file's paragraphs are the blocks between
 * its empty lines; a file wrapped at a fixed width has its lines joined back. Chapters are found by their headings
 * ("Chapter 3", "Capítulo III", "第三章"), else the text is cut into parts of a few minutes' reading.
 */
import type { DraftBook, DraftChapter } from './book-file';
import { titleFromFileName } from './book-file';
import { hyphenatedWords, joinLines } from './join-lines';
import { decodeText } from './text-encoding';
import { aozoraBook, isAozora } from './aozora';

export { decodeText };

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

/** A line that starts a paragraph by its indent: two spaces or more, a tab, or an ideographic space. */
const INDENTED = /^(?: {2,}|\t|\u3000)/u;
/** A line's width in columns, as a fixed-width text counts it: Chinese, Japanese and Korean characters take two. */
const width = (line: string): number => line.length + (line.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\u3000-\u303f\uff00-\uffef]/gu) ?? []).length;

/** The longest line of a text wrapped at a fixed width, in columns; a longer line is a paragraph on one line. */
const WRAPPED_LINE_LENGTH = 100;
/** A line of Chinese or Japanese that ends a sentence: such files put each paragraph on a line of its own. */
const CJK_SENTENCE_END = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}][。！？…）」』”"]*[。！？…][」』”"）]*$|[。！？…][」』”"）]+$/u;

/**
 * A block's lines in paragraphs. Many text files, web novels above all, have no empty line between paragraphs but
 * start each with an indent, or (in Chinese and Japanese) end each with a full stop and a line break: those lines are
 * paragraphs of their own. Other lines are a paragraph wrapped at a fixed width, joined back.
 */
function paragraphLines(block: string[]): string[][] {
  // When every line is indented, the indent is the file's margin, unless the lines are longer than a wrapped line.
  const indented = block.slice(1).some((line) => INDENTED.test(line)) && block.some((line) => !INDENTED.test(line) || width(line) > WRAPPED_LINE_LENGTH);
  const groups: string[][] = [];
  block.forEach((line, index) => {
    const previous = block[index - 1];
    const starts = index === 0 || (indented && INDENTED.test(line)) || (previous !== undefined && CJK_SENTENCE_END.test(previous.trim()));
    if (starts) groups.push([line]);
    else groups[groups.length - 1]!.push(line);
  });
  return groups;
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
    for (const lines of paragraphLines(block)) {
      const joined = joinLines(lines, keepHyphen).replace(/\s+/gu, ' ').trim();
      if (joined) paragraphs.push(joined);
    }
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

/** The most lines a title page above the first chapter has: the title, perhaps an author and a line under it. */
const TITLE_PAGE_LINES = 3;

/** A title page's line naming the author: "作者：priest", "by Mary Shelley", "Autor: ...". */
const AUTHOR_LINE = /^(?:(?:作者|著者|作家)\s*[：:]?|(?:by|autor|auteur|autore|forfatter|författare|автор)\s*[：:]?\s)\s*(.+)$/iu;

/** A line of a title page: short, and not a sentence. */
const isTitleLine = (paragraph: string): boolean => paragraph.length <= 80 && !/[.!?。！？…]$/u.test(paragraph);

/**
 * The book's title, when the text opens with a title page: a few short lines that are not sentences, right above the
 * first of its chapter headings. Those lines are the book's name, not text to read, so they are left out.
 */
function withoutTitlePage(text: string, paragraphs: string[]): { title: string | null; author: string; paragraphs: string[] } {
  const first = paragraphs.findIndex(isChapterHeading);
  const headings = paragraphs.filter(isChapterHeading).length;
  const front = paragraphs.slice(0, Math.max(first, 0));
  if (headings < 2 || front.length === 0 || front.length > TITLE_PAGE_LINES || !front.every(isTitleLine)) return { title: null, author: '', paragraphs };
  // The page's own lines: they may have been joined into one paragraph.
  const lines = text.replace(/^\uFEFF/u, '').split(/\r\n?|\n/u).map((line) => line.replace(/\s+/gu, ' ').trim()).filter(Boolean);
  const page = lines.slice(0, lines.findIndex(isChapterHeading));
  const author = page.map((line) => AUTHOR_LINE.exec(line)?.[1]?.trim()).find(Boolean) ?? '';
  const title = page.find((line) => !AUTHOR_LINE.test(line)) ?? lines[0]!;
  return { title, author, paragraphs: paragraphs.slice(first) };
}

export function textBook(bytes: Uint8Array, fileName: string): DraftBook {
  const fallback = titleFromFileName(fileName);
  const text = decodeText(bytes);
  if (isAozora(text)) return aozoraBook(text, fallback, chaptersOf);
  const { title, author, paragraphs } = withoutTitlePage(text, paragraphsOf(text));
  return { title: title ?? fallback, author, chapters: chaptersOf(paragraphs, title ?? fallback) };
}

/**
 * A cue's timing line: "00:01:02,500 --> 00:01:04,000" (SRT) or "01:02.500 --> 01:04.000" (WebVTT), then perhaps the
 * cue's placement ("align:start"). Some files leave out the thousandths ("00:00:01 --> 00:00:10").
 */
const TIMING = /^\s*((?:\d+:)?\d{1,2}:\d{2}(?:[.,]\d{1,3})?)\s*-->\s*((?:\d+:)?\d{1,2}:\d{2}(?:[.,]\d{1,3})?)/u;

const seconds = (time: string): number => time.replace(',', '.').split(':').reduce((sum, part) => sum * 60 + Number(part), 0);

/** A pause between cues this long or longer starts a new paragraph. */
const PARAGRAPH_PAUSE = 2.5;
/** How many minutes of a film or show one chapter covers. */
const MINUTES_PER_PART = 10;

/** The characters HTML and WebVTT write as entities (&amp;), as subtitle files use them. */
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', lrm: '', rlm: '' };

const entities = (text: string): string =>
  text.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/giu, (whole, name: string) => {
    if (name[0] === '#') return String.fromCodePoint(name[1]?.toLowerCase() === 'x' ? parseInt(name.slice(2), 16) : Number(name.slice(1)));
    return ENTITIES[name.toLowerCase()] ?? whole;
  });

/**
 * What subtitles for the deaf say about sounds and speakers, which nobody says aloud: "[MUSIK]" anywhere, "(skrattar)"
 * at a line's start, and a speaker's name in capitals before a colon ("ANNA:"). They were read as words to learn
 * (red team 21 Dec, F6). Japanese and Chinese subtitles write them in full-width brackets: ［音楽］, 〔ドアが閉まる〕 and
 * 【音乐】 anywhere, （拍手） or a speaker （太郎） at a line's start. A voice in ＜＞ (on a phone, off screen) is said.
 */
const soundsAndSpeakers = (line: string): string =>
  line
    .replace(/\[[^\]]*\]|［[^］]*］|〔[^〕]*〕|【[^】]*】/gu, '')
    .replace(/^(\s*-?\s*)(?:\(+[^)]*\)+|（[^）]*）)/u, '$1')
    .replace(/^(\s*-?\s*)[\p{Lu}][\p{Lu}\p{M} .'-]*:\s/u, '$1')
    .replace(/\s{2,}/gu, ' ');

/**
 * A cue's text without its styling: tags (<i>, <c.yellow>, <00:01.500>, {\an8}), music notes (with the wave dash
 * Japanese puts beside them, ♪～), sounds and speakers'
 * names are left out, and entities (&amp;) become their characters. A speaker's dash at a line's start stays.
 */
const cueText = (lines: string[]): string =>
  joinLines(
    lines
      .map((line) => soundsAndSpeakers(entities(line.replace(/<[^>]*>/gu, '').replace(/\{\\[^}]*\}/gu, '').replace(/[～〜]*[♪♫]+[～〜]*/gu, ''))).trim())
      .filter((line) => line !== '' && line !== '-'),
  );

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
    // A cue shown for no time at all is never seen: some files hide notes in one.
    if (said && seconds(timing[2]!) > seconds(timing[1]!)) cues.push({ start: seconds(timing[1]!), end: seconds(timing[2]!), text: said });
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
