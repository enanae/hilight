/**
 * Japanese books from Aozora Bunko (青空文庫), the largest free library of Japanese literature, come as plain text with
 * a notation of their own: readings in double angle brackets after the characters they belong to (邪智暴虐《じゃちぼう
 * ぎゃく》, or 疲労｜困憊《こんぱい》 where ｜ marks where the characters start), and the typesetter's notes in brackets
 * (［＃「一」は中見出し］ for a heading, ［＃改ページ］ for a page break). A header explains the notation and a footer names
 * the printed edition the text was taken from.
 *
 * Here the readings become furigana above the characters, the headings start chapters, and the notes, the header and
 * the footer are left out: the reader sees the book as it was printed.
 */
import type { DraftBook, DraftChapter } from './book-file';

/** The header that explains the notation, between two lines of dashes. */
const NOTATION_HEADER = /^-{10,}\s*$[\s\S]*?【テキスト中に現れる記号について】[\s\S]*?^-{10,}\s*$/mu;
/** A typesetter's note. */
const NOTE = /［＃[^］]*］/gu;
/** The note that makes a line a heading: ［＃「一」は中見出し］. */
const HEADING_NOTE = /［＃「([^」]+)」は[大中小]?見出し］/u;
/** Where the footer naming the printed edition starts. */
const FOOTER = /^底本[：:]/mu;
/** Characters a reading without ｜ belongs to: the run of Chinese characters right before it. */
const RUBY_BASE = /(?<![\p{Script=Han}々〆ヶ〇])([\p{Script=Han}々〆ヶ〇]+)《([^《》]+)》/gu;
/** A reading whose characters start at ｜: they may hold kana too (｜古い友人《ともだち》). */
const MARKED_READING = /(｜[^｜《]+《[^《》]+》)/u;

/** Whether the text is written in Aozora Bunko's notation. */
export function isAozora(text: string): boolean {
  return text.includes('【テキスト中に現れる記号について】') || ((text.match(/《[\p{Script=Hiragana}\p{Script=Katakana}ー]+》/gu) ?? []).length >= 3 && text.includes('［＃'));
}

/** Readings written as ｜base《reading》 every time, so that the epub can put each over its characters. */
function markedReadings(line: string): string {
  // The parts already marked with ｜ (every odd part of the split) stay as they are.
  return line
    .split(MARKED_READING)
    .map((part, index) => (index % 2 === 1 ? part : part.replace(RUBY_BASE, '｜$1《$2》')))
    .join('');
}

/**
 * The book: its title and author from the first two lines, chapters at its headings, readings kept as furigana. A
 * text without headings is cut into chapters by `split`, as other text files are.
 */
export function aozoraBook(text: string, fallbackTitle: string, split: (paragraphs: string[], title: string) => DraftChapter[]): DraftBook {
  let body = text.replace(/\r\n?/gu, '\n').replace(/^﻿/u, '');
  const footer = FOOTER.exec(body);
  if (footer) body = body.slice(0, footer.index);
  const header = NOTATION_HEADER.exec(body);
  const front = header ? body.slice(0, header.index) : '';
  if (header) body = body.slice(header.index + header[0].length);
  const [title = fallbackTitle, author = ''] = front.split('\n').map((line) => line.trim()).filter(Boolean);
  const chapters: DraftChapter[] = [];
  const paragraphs: string[] = [];
  let headings = 0;
  for (const raw of body.split('\n')) {
    const heading = HEADING_NOTE.exec(raw)?.[1];
    if (heading) headings++;
    const line = markedReadings(raw.replace(NOTE, '').replace(/[\s　]+$/u, '')).trim();
    if (heading) {
      chapters.push({ title: heading.replace(/｜|《[^》]*》/gu, ''), paragraphs: [] });
      continue;
    }
    if (!line) continue;
    if (chapters.length) chapters[chapters.length - 1]!.paragraphs.push(line);
    else paragraphs.push(line);
  }
  if (headings === 0) return { title, author, chapters: split(paragraphs, title), ruby: true };
  // Text before the first heading (an opening line, an epigraph) is a chapter of its own, named by the book.
  if (paragraphs.length) chapters.unshift({ title, paragraphs });
  return { title, author, chapters: chapters.filter((chapter) => chapter.paragraphs.length), ruby: true };
}
