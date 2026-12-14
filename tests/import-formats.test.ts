/** Files that are not epubs, made into books on the device: PDF layout, text files, subtitles, Kindle locks. */
import { describe, expect, it } from 'vitest';
import { epubFile, writeEpub } from '../src/import/book-file';
import { hyphenatedWords, joinLines } from '../src/import/join-lines';
import { kindleLocked } from '../src/import/kindle';
import { hasText, pdfChapters, readableText, type PdfItem, type PdfPage } from '../src/import/pdf-layout';
import { chaptersOf, decodeText, paragraphsOf, subtitlesBook, textBook } from '../src/import/plain-text';
import { openEpub } from '../src/epub/epub';

const encode = (text: string) => new TextEncoder().encode(text);

describe('joining lines', () => {
  it('mends a word broken at a line end, but keeps a hyphen before a capital or one the text writes elsewhere', () => {
    expect(joinLines(['ein Kinder-', 'garten'])).toBe('ein Kindergarten');
    expect(joinLines(['nach Nord-', 'Korea'])).toBe('nach Nord-Korea');
    expect(joinLines(['a well-', 'known man'], hyphenatedWords('a well-known fact'))).toBe('a well-known man');
    expect(joinLines(['incont‐', 'inencia'])).toBe('incontinencia');
    expect(joinLines(['EL MÁ‐', 'LAGA GANA'])).toBe('EL MÁLAGA GANA');
  });

  it('joins Chinese and Japanese lines with no space, and Korean only when asked', () => {
    expect(joinLines(['私は学生', 'です。'])).toBe('私は学生です。');
    expect(joinLines(['서울에는 다리', '도 많았습니다'])).toBe('서울에는 다리 도 많았습니다');
    expect(joinLines(['서울에는 다리', '도 많았습니다'], new Set(), { hangulInsideWords: true })).toBe('서울에는 다리도 많았습니다');
  });
});

/** A page of lines of text, one item a line, from the top; each line is [text, x, size?]. */
function page(lines: [string, number, number?][], { top = 560, gap = 14, width = 420 } = {}): PdfPage {
  const items: PdfItem[] = lines.map(([text, x, size = 10], i) => ({ text, x, y: top - i * gap, width: text.length * size * 0.5, size }));
  return { width, height: 600, items };
}

const filler = (n: number) => Array.from({ length: n }, (_, i) => `Line ${i} of the running text goes on here and on.`);

describe('a PDF put back into paragraphs and chapters', () => {
  it('leaves out page numbers and a running head that repeats, and mends words broken across lines', () => {
    const news = ['El gobierno anunció ayer una nueva ley de ense-', 'Los vecinos del barrio piden más árboles en la', 'La final se jugará el domingo en el estadio de', 'Un tren nuevo unirá las dos ciudades desde el'];
    const pages = news.map((first, n) =>
      page([
        ['Noticias del año', 150, 8],
        [first, 50],
        [n === 0 ? 'ñanza para todo el país.' : `${['plaza', 'capital', 'mes'][n - 1]} que viene, según el diario.`, 50],
        ['Más noticias en la próxima página del diario.', 50],
        [`${n + 1}`, 200, 8],
      ]),
    );
    const chapters = pdfChapters(pages, [], 'Libro');
    const text = chapters.flatMap((c) => c.paragraphs).join('\n');
    expect(text).not.toContain('Noticias del año');
    expect(text).not.toMatch(/^\d$/mu);
    expect(text).toContain('nueva ley de enseñanza para todo el país.');
  });

  it('reads two columns left, then right, and starts a paragraph after a wider gap', () => {
    const left = ['Erste Spalte, erste Zeile', 'und weiter im Text.', 'Zweiter Absatz links.'];
    const right = ['Rechte Spalte beginnt', 'hier mit mehr Text.', 'Und endet hier.'];
    const items: PdfItem[] = [];
    for (let i = 0; i < 9; i++) {
      const y = 560 - i * 14 - (i >= 2 ? 10 : 0);
      items.push({ text: left[i % 3]!, x: 40, y, width: 150, size: 10 });
      items.push({ text: right[i % 3]!, x: 230, y: y - 3, width: 150, size: 10 });
    }
    const text = pdfChapters([{ width: 420, height: 600, items }], [], 'Buch').flatMap((c) => c.paragraphs).join('\n');
    expect(text.indexOf('Erste Spalte')).toBeLessThan(text.indexOf('Rechte Spalte'));
    expect(text.split('\n')[0]).toBe('Erste Spalte, erste Zeile und weiter im Text.');
  });

  it('reads right-to-left lines from the right, numbers from their left, and turns printed Arabic forms into letters', () => {
    const items: PdfItem[] = [
      { text: 'ﻟ', x: 312, y: 500, width: 4, size: 10, rtl: true },
      { text: 'ﺏ', x: 300, y: 500, width: 8, size: 10, rtl: true },
      { text: 'ا', x: 308, y: 500, width: 4, size: 10, rtl: true },
      { text: ' ', x: 296, y: 500, width: 4, size: 10 },
      { text: '3', x: 284, y: 500, width: 6, size: 10 },
      { text: '0', x: 290, y: 500, width: 6, size: 10 },
    ];
    const [chapter] = pdfChapters([{ width: 420, height: 600, items }, ...filler(0).map(() => page([]))], [], 'كتاب');
    expect(chapter!.paragraphs[0]).toBe('لاب 30');
  });

  it('makes chapters from bookmarks, else from larger headings, else from parts named by their pages', () => {
    const body = (n: number) => page([...filler(n).map((t): [string, number] => [t, 50])]);
    const withHeadings = [page([['Capítulo 1', 50, 20], ...filler(5).map((t): [string, number] => [t, 50])]), page([['Capítulo 2', 50, 20], ...filler(5).map((t): [string, number] => [t, 50])])];
    expect(pdfChapters(withHeadings, [], 'Libro').map((c) => c.title)).toEqual(['Capítulo 1', 'Capítulo 2']);
    expect(pdfChapters([body(5), body(5)], [{ title: 'Uno', page: 0 }, { title: 'Dos', page: 1 }], 'Libro').map((c) => c.title)).toEqual(['Uno', 'Dos']);
    expect(pdfChapters([body(5), body(5)], [], 'Libro').map((c) => c.title)).toEqual(['Pages 1–2']);
  });

  it('tells a scanned PDF and one of symbols from one with text', () => {
    expect(hasText([{ width: 400, height: 600, items: [] }])).toBe(false);
    expect(hasText([page(filler(5).map((t): [string, number] => [t, 50]))])).toBe(true);
    const symbols = page(Array.from({ length: 10 }, (): [string, number] => ['%& -.45 ( 6 ) & + %3 # !', 50]));
    expect(readableText([symbols, symbols])).toBe(false);
  });
});

describe('text files and subtitles', () => {
  it('reads UTF-8, UTF-16 and older Western files', () => {
    expect(decodeText(encode('año'))).toBe('año');
    expect(decodeText(new Uint8Array([0xff, 0xfe, 0x61, 0x00]))).toBe('a');
    expect(decodeText(new Uint8Array([0x61, 0xf1, 0x6f]))).toBe('año');
  });

  it('joins a wrapped paragraph and finds chapters by their headings', () => {
    const text = 'CHAPTER I\n\nIt was a bright cold day in April, and the\nclocks were striking thirteen.\n\nChapter II\n\nOutside, even through the shut window-pane,\nthe world looked cold.\n';
    const paragraphs = paragraphsOf(text);
    expect(paragraphs).toContain('It was a bright cold day in April, and the clocks were striking thirteen.');
    expect(chaptersOf(paragraphs, 'Book').map((c) => c.title)).toEqual(['CHAPTER I', 'Chapter II']);
    expect(textBook(encode('Una sola línea.'), 'nota.txt').chapters).toEqual([{ title: 'nota', paragraphs: ['Una sola línea.'] }]);
  });

  it('keeps what is said in subtitles, without numbers, times or styling, in ten-minute chapters', () => {
    const srt = '1\n00:00:01,000 --> 00:00:02,000\n<i>Hola.</i>\n\n2\n00:00:02,500 --> 00:00:04,000\n¿Qué tal?\n\n3\n00:10:05,000 --> 00:10:07,000\n- Bien.\n- Me alegro.\n';
    const book = subtitlesBook(encode(srt), 'serie.srt');
    expect(book.chapters).toEqual([
      { title: '0:00–0:10', paragraphs: ['Hola. ¿Qué tal?'] },
      { title: '0:10–0:20', paragraphs: ['- Bien. - Me alegro.'] },
    ]);
  });
});

describe('the epub made', () => {
  it('opens in HiLight with its chapters, title and text', async () => {
    const draft = { title: 'Mi libro', author: 'Ana', chapters: [{ title: 'Uno', paragraphs: ['Hola & adiós <3'] }, { title: 'Dos', paragraphs: ['Fin.'] }] };
    const book = await openEpub(writeEpub(draft));
    expect(book.title).toBe('Mi libro');
    expect(book.sectionCount).toBe(2);
    expect(await book.textBlocks(0)).toEqual(['Uno', 'Hola & adiós <3']);
    expect(epubFile(draft, 'mi libro.pdf').name).toBe('mi libro.epub');
  });
});

describe('Kindle books', () => {
  it('a locked one is told by its header', async () => {
    const file = new Uint8Array(200);
    new DataView(file.buffer).setUint32(78, 100);
    expect(await kindleLocked(new Blob([file]))).toBe(false);
    new DataView(file.buffer).setUint16(112, 2);
    expect(await kindleLocked(new Blob([file]))).toBe(true);
  });
});
