/** A long Korean book (3,600 paragraphs, over 300,000 characters) whose first split by the language pack is kept in several parts (prepared.ts, PART_TEXTS). */
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { epub, paragraphs } from './books.mjs';
import { longChapters } from './long-books.mjs';

export const LONG_KOREAN_TITLE = '긴 책';

/** Written to a temporary file; its path. */
export function longKoreanBook() {
  // Every paragraph its own text, so that the split is kept in parts of 1,000 (prepared.ts PART_TEXTS).
  const texts = longChapters('ko').flat().slice(0, 3_600).map((text, i) => `${i + 1}. ${text.replace(/[<>&]/g, ' ')}`);
  const chapters = Array.from({ length: Math.ceil(texts.length / 400) }, (_, i) => texts.slice(i * 400, (i + 1) * 400));
  const path = join(tmpdir(), 'hilight-long-korean-distinct.epub');
  writeFileSync(
    path,
    epub({
      id: 'e2e-long-korean-distinct',
      title: LONG_KOREAN_TITLE,
      author: 'Crash check',
      lang: 'ko',
      toc: chapters.map((_, i) => ({ label: `${i + 1}`, href: `c${i}.xhtml` })),
      sections: chapters.map((chapter, i) => ({ file: `c${i}.xhtml`, title: `${i + 1}`, body: `<h2>${i + 1}</h2>\n${paragraphs(chapter)}` })),
    }),
  );
  return path;
}
