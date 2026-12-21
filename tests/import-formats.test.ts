/** Files that are not epubs, made into books on the device: PDF layout, text files, subtitles, Kindle locks. */
import { describe, expect, it } from 'vitest';
import { epubFile, writeEpub } from '../src/import/book-file';
import { hyphenatedWords, joinLines } from '../src/import/join-lines';
import { kindleLocked } from '../src/import/kindle';
import { hasText, pdfChapters, readableText, type PdfItem, type PdfPage } from '../src/import/pdf-layout';
import { chaptersOf, decodeText, paragraphsOf, subtitlesBook, textBook } from '../src/import/plain-text';
import { textEncoding } from '../src/import/text-encoding';
import { withoutGutenbergNotice } from '../src/import/gutenberg';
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

  it('keeps a numbered point whose lines hang under its text in one paragraph (EU Official Journal)', () => {
    const items: PdfItem[] = [
      { text: 'Considerando lo siguiente:', x: 67, y: 560, width: 100, size: 10 },
      { text: '(1)', x: 67, y: 530, width: 10, size: 10 },
      { text: 'El Reglamento establece, en aplicación de los resultados de las negociaciones', x: 94, y: 530, width: 434, size: 10 },
      { text: 'comerciales multilaterales, los criterios para fijar los valores de importación', x: 94, y: 519, width: 434, size: 10 },
      { text: 'de terceros países.', x: 94, y: 508, width: 80, size: 10 },
      { text: '(2)', x: 67, y: 480, width: 10, size: 10 },
      { text: 'De acuerdo con el artículo 136, el valor de importación se calcula cada día hábil', x: 94, y: 480, width: 434, size: 10 },
      { text: 'teniendo en cuenta datos que varían diariamente.', x: 94, y: 469, width: 200, size: 10 },
      ...filler(12).map((text, i) => ({ text, x: 67, y: 440 - i * 11, width: 434, size: 10 })),
    ];
    const paragraphs = pdfChapters([{ width: 595, height: 842, items }], [], 'Diario').flatMap((c) => c.paragraphs);
    expect(paragraphs).toContain('(1) El Reglamento establece, en aplicación de los resultados de las negociaciones comerciales multilaterales, los criterios para fijar los valores de importación de terceros países.');
    expect(paragraphs.some((p) => p.startsWith('(2) De acuerdo') && p.endsWith('diariamente.'))).toBe(true);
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

  it("reads a file in its language's older encoding (Shift_JIS, GBK, Big5, EUC-KR, Windows-1251, KOI8-R...)", () => {
    const sentence: Record<string, string> = {
      ru: 'Он долго смотрел в окно, а потом сказал, что завтра поедет к сестре в деревню.',
      ja: '吾輩は猫である。名前はまだ無い。どこで生れたかとんと見当がつかぬ。',
      zh: '他每天早上去学校，下午回家帮妈妈做饭，晚上看书到很晚。',
      'zh-Hant': '他每天早上去學校，下午回家幫媽媽做飯，晚上看書到很晚。',
      ko: '그는 아침마다 학교에 가고, 오후에는 집에 와서 어머니를 도와 밥을 했다.',
      ar: 'ذهب الولد إلى المدرسة في الصباح، ثم عاد إلى البيت ليساعد أمه في المطبخ.',
      th: 'เด็กชายไปโรงเรียนทุกเช้าและกลับบ้านตอนบ่ายเพื่อช่วยแม่ทำอาหาร',
      tr: 'Çocuk her sabah okula gidiyor, öğleden sonra eve dönüp annesine yardım ediyordu.',
      pl: 'Chłopiec codziennie rano chodził do szkoły, a po południu pomagał matce w kuchni.',
      vi: 'Mỗi sáng cậu bé đi học, buổi chiều về nhà giúp mẹ nấu cơm.',
    };
    // Each sentence as the older encoding writes it, in hexadecimal.
    const files: [string, string, string][] = [
      ['ru', 'windows-1251', 'ceed20e4eeebe3ee20f1eceef2f0e5eb20e220eeeaedee2c20e020efeef2eeec20f1eae0e7e0eb2c20f7f2ee20e7e0e2f2f0e020efeee5e4e5f220ea20f1e5f1f2f0e520e220e4e5f0e5e2edfe2e'],
      ['ru', 'koi8-r', 'efce20c4cfccc7cf20d3cdcfd4d2c5cc20d720cfcbcecf2c20c120d0cfd4cfcd20d3cbc1dac1cc2c20ded4cf20dac1d7d4d2c120d0cfc5c4c5d420cb20d3c5d3d4d2c520d720c4c5d2c5d7cec02e'],
      ['ja', 'shift_jis', '8ce1947982cd944c82c582a082e9814296bc914f82cd82dc82be96b382a2814282c782b182c590b682ea82bd82a982c682f182c68ca9939682aa82c282a982ca8142'],
      ['ja', 'euc-jp', 'b8e3c7daa4cfc7ada4c7a4a2a4eba1a3ccbec1b0a4cfa4dea4c0ccb5a4a4a1a3a4c9a4b3a4c7c0b8a4eca4bfa4aba4c8a4f3a4c8b8abc5f6a4aca4c4a4aba4cca1a3'],
      ['zh', 'gbk', 'cbfbc3bfccecd4e7c9cfc8a5d1a7d0a3a3accfc2cee7bbd8bcd2b0efc2e8c2e8d7f6b7b9a3accdedc9cfbfb4cae9b5bdbadccdeda1a3'],
      ['zh-Hant', 'big5', 'a54ca843a4d1a6ada457a568bec7aed5a141a455a4c8a65eae61c0b0b6fdb6fdb0b5b6baa141b1dfa457acddaed1a8ecabdcb1dfa143'],
      ['ko', 'euc-kr', 'b1d7b4c220bec6c4a7b8b6b4d920c7d0b1b3bfa120b0a1b0ed2c20bfc0c8c4bfa1b4c220c1fdbfa120bfcdbcad20beeeb8d3b4cfb8a620b5b5bfcd20b9e4c0bb20c7dfb4d92e'],
      ['ar', 'windows-1256', 'd0e5c820c7e1e6e1cf20c5e1ec20c7e1e3cfd1d3c920dded20c7e1d5c8c7cda120cbe320dac7cf20c5e1ec20c7e1c8edca20e1edd3c7dacf20c3e3e520dded20c7e1e3d8c8ce2e'],
      ['th', 'windows-874', 'e0b4e7a1aad2c2e4bbe2c3a7e0c3d5c2b9b7d8a1e0aae9d2e1c5d0a1c5d1babae9d2b9b5cdb9bae8d2c2e0bed7e8cdaae8c7c2e1c1e8b7d3cdd2cbd2c3'],
      ['tr', 'windows-1254', 'c76f63756b20686572207361626168206f6b756c612067696469796f722c20f6f06c6564656e20736f6e7261206576652064f66efc7020616e6e6573696e652079617264fd6d20656469796f7264752e'],
      ['pl', 'windows-1250', '4368b36f7069656320636f647a69656e6e69652072616e6f2063686f647a69b320646f20737a6b6fb3792c206120706f20706fb375646e697520706f6d616761b3206d617463652077206b7563686e692e'],
      ['vi', 'windows-1258', '4df4de692073e16e672063e2f2752062e920f06920686ff2632c206275f4d26920636869eacc752076eacc206e68e0206769fa70206d65f2206ee2ec752063f56d2e'],
    ];
    const bytes = (hex: string) => new Uint8Array(hex.match(/../gu)!.map((pair) => parseInt(pair, 16)));
    for (const [language, encoding, hex] of files) {
      expect(textEncoding(bytes(hex)), language).toBe(encoding);
      expect(decodeText(bytes(hex)), encoding).toBe(sentence[language]);
    }
    // UTF-16 without its starting mark, as some Windows tools save it.
    const wide = new Uint8Array(new Uint16Array([...sentence.ru!].map((c) => c.charCodeAt(0))).buffer);
    expect(decodeText(wide)).toBe(sentence.ru);
  });

  it('reads a long UTF-8 file as UTF-8 when its first 64 KB hold no line break, in every script', () => {
    // A file of one long paragraph, or with old Mac line ends (\r alone): the sample read to choose the encoding
    // could end in the middle of a character, which made UTF-8 look invalid and the text come out as symbols.
    const sentences = [
      'Он долго смотрел в окно. ', '他每天早上去学校。', '吾輩は猫である。', '그는 아침마다 학교에 갔다. ', 'ذهب الولد إلى المدرسة. ',
      'เด็กชายไปโรงเรียนทุกเช้า', 'वह हर सुबह स्कूल जाता था। ', 'Çocuk her sabah okula gidiyordu. ', 'Mỗi sáng cậu bé đi học. ',
    ];
    for (const sentence of sentences) {
      for (const lineEnd of ['', '\r']) {
        for (const shift of ['', 'a', 'ab']) {
          const text = shift + (sentence + lineEnd).repeat(Math.ceil(70_000 / sentence.length));
          expect(textEncoding(encode(text)), `${sentence} ${JSON.stringify(lineEnd)} +${shift.length}`).toBe('utf-8');
        }
      }
    }
  });

  it("reads an Aozora Bunko book: readings as furigana, headings as chapters, without the notation header and footer", async () => {
    const aozora = [
      '走れメロス', '太宰治', '', '-------------------------------------------------------', '【テキスト中に現れる記号について】', '', '《》：ルビ', '（例）邪智暴虐《じゃちぼうぎゃく》', '-------------------------------------------------------', '',
      '一［＃「一」は中見出し］', '', '　メロスは激怒した。必ず、かの邪智暴虐《じゃちぼうぎゃく》の王を除かなければならぬと決意した。［＃改ページ］', '　疲労｜困憊《こんぱい》の体で走った。', '　店で｜古い友人《ともだち》に会った。',
      '', '二［＃「二」は中見出し］', '', '　村に着いた。', '', '底本：「太宰治全集3」ちくま文庫、筑摩書房', '　　　1988（昭和63）年10月25日初版発行',
    ].join('\r\n');
    const book = textBook(encode(aozora), '1567_ruby_4948.txt');
    expect(book.title).toBe('走れメロス');
    expect(book.author).toBe('太宰治');
    expect(book.chapters.map((c) => c.title)).toEqual(['一', '二']);
    expect(book.chapters[0]!.paragraphs).toEqual(['メロスは激怒した。必ず、かの｜邪智暴虐《じゃちぼうぎゃく》の王を除かなければならぬと決意した。', '疲労｜困憊《こんぱい》の体で走った。', '店で｜古い友人《ともだち》に会った。']);
    expect(book.chapters[1]!.paragraphs).toEqual(['村に着いた。']);
    const epub = await openEpub(epubFile(book, 'melos.txt'));
    expect(await epub.textBlocks(0)).toContain('メロスは激怒した。必ず、かの邪智暴虐の王を除かなければならぬと決意した。');
  });

  it('joins a wrapped paragraph and finds chapters by their headings', () => {
    const text = 'CHAPTER I\n\nIt was a bright cold day in April, and the\nclocks were striking thirteen.\n\nChapter II\n\nOutside, even through the shut window-pane,\nthe world looked cold.\n';
    const paragraphs = paragraphsOf(text);
    expect(paragraphs).toContain('It was a bright cold day in April, and the clocks were striking thirteen.');
    expect(chaptersOf(paragraphs, 'Book').map((c) => c.title)).toEqual(['CHAPTER I', 'Chapter II']);
    expect(textBook(encode('Una sola línea.'), 'nota.txt').chapters).toEqual([{ title: 'nota', paragraphs: ['Una sola línea.'] }]);
  });

  it("takes a title page above the first chapter as the book's title, not as text", () => {
    const text = 'La casa del río\nMarta Ruiz\n\nCapítulo uno\n\nMarta vivía junto al río.\n\nCapítulo dos\n\nLlegó una carta.\n';
    const book = textBook(encode(text), 'casa.txt');
    expect(book.title).toBe('La casa del río');
    expect(book.chapters.map((c) => c.title)).toEqual(['Capítulo uno', 'Capítulo dos']);
    // A sentence above the first chapter is text to read.
    const preface = textBook(encode('Este libro es para Pablo.\n\nCapítulo uno\n\nUno.\n\nCapítulo dos\n\nDos.\n'), 'casa.txt');
    expect(preface.title).toBe('casa');
    expect(preface.chapters[0]).toEqual({ title: 'casa', paragraphs: ['Este libro es para Pablo.'] });
  });

  it('reads a web novel saved as text: its author, and a paragraph on each line with no empty line between', () => {
    const text = ['书名', '作者：某人', '', '第1章 开始', '　　第一段话。', '　　他说：“第二段话。”', '', '第2章 继续', '第三段话！', '第四段话……', ''].join('\r\n');
    const book = textBook(encode(text), 'novel.txt');
    expect(book).toMatchObject({ title: '书名', author: '某人' });
    expect(book.chapters).toEqual([
      { title: '第1章 开始', paragraphs: ['第一段话。', '他说：“第二段话。”'] },
      { title: '第2章 继续', paragraphs: ['第三段话！', '第四段话……'] },
    ]);
    // A text wrapped at a fixed width, every line indented by the same margin, is still joined back.
    expect(paragraphsOf('  It was a bright cold day in April, and the\n  clocks were striking thirteen.\n\n  Next.\n')).toEqual(['It was a bright cold day in April, and the clocks were striking thirteen.', 'Next.']);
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

describe('subtitles as people share them', () => {
  it('reads WebVTT with its header, notes, styles, placements and entities, and SRT times without thousandths', () => {
    const vtt = 'WEBVTT - Película\n\nSTYLE\n::cue { color: yellow }\n\nNOTE Una nota\nen dos líneas\n\nintro\n00:00:01.000 --> 00:00:04.000 align:start position:10%\n<v Roger>Hola, ¿qué tal?</v>\n\n00:00:04.500 --> 00:00:06.000 line:0\n<c.yellow>Bien,</c> <b>gracias</b>. &amp; tú &lt;3?\n';
    expect(subtitlesBook(encode(vtt), 'peli.vtt').chapters[0]!.paragraphs).toEqual(['Hola, ¿qué tal? Bien, gracias. & tú <3?']);
    const srt = '1\n00:00:01 --> 00:00:03\n♪ Canta ♪\n\n2\n00:00:00,000 --> 00:00:00,000\nUna nota escondida\n';
    expect(subtitlesBook(encode(srt), 'peli.srt').chapters[0]!.paragraphs).toEqual(['Canta']);
  });
});

describe('subtitles for the deaf', () => {
  it('leave out sounds and speakers, which nobody says aloud (red team 21 Dec, F6)', () => {
    const srt = '1\n00:00:01,000 --> 00:00:03,000\n[MUSIK]\n\n2\n00:00:03,500 --> 00:00:05,000\n(skrattar) Hej, Lars!\n\n3\n00:00:05,500 --> 00:00:07,000\nANNA: Kom hit. [dörren stängs]\n- (suckar) Nej.\n';
    expect(subtitlesBook(encode(srt), 'anna.sv.srt').chapters[0]!.paragraphs).toEqual(['Hej, Lars! Kom hit. - Nej.']);
  });

  it('leave out sounds, music and speakers in Japanese and Chinese subtitles, written in full-width brackets', () => {
    const cue = (i: number, text: string) => `${i + 1}\n00:00:${String(i * 4 + 1).padStart(2, '0')},000 --> 00:00:${String(i * 4 + 3).padStart(2, '0')},000\n${text}\n`;
    const srt = (lines: string[]) => encode(lines.map((line, i) => cue(i, line)).join('\n'));
    // Japanese: （拍手） a sound, ［音楽］ and 〔ドアが閉まる〕 sounds, （太郎） a speaker, ♪～ music. A phone's voice
    // in ＜＞ is said, so it stays, and so does a long sound in speech ("あの～").
    const ja = subtitlesBook(srt(['（拍手）', '［音楽］', '〔ドアが閉まる〕', '（太郎）こんにちは。', '♪～', '＜もしもし＞', 'あの～ すみません。']), 'drama.ja.srt');
    expect(ja.chapters[0]!.paragraphs.join(' ')).toBe('こんにちは。 ＜もしもし＞ あの～ すみません。');
    // Chinese: 【音乐】 and （笑） at a line's start; brackets inside a sentence stay.
    const zh = subtitlesBook(srt(['【音乐】', '（笑）你好。', '他（小声）说。']), 'drama.zh.srt');
    expect(zh.chapters[0]!.paragraphs.join(' ')).toBe('你好。 他（小声）说。');
    // A speaker in doubled brackets, as some files write one off screen.
    expect(subtitlesBook(srt(['((Anna)) Hej.']), 'anna.sv.srt').chapters[0]!.paragraphs).toEqual(['Hej.']);
  });

  it('keep words in brackets inside a sentence, and a name that only starts with a capital', () => {
    const srt = '1\n00:00:01,000 --> 00:00:03,000\nAnna: Det var (nästan) bra.\n';
    expect(subtitlesBook(encode(srt), 'anna.srt').chapters[0]!.paragraphs).toEqual(['Anna: Det var (nästan) bra.']);
  });
});

describe("Project Gutenberg's notice", () => {
  it('is cut from a book made from another kind of file, the text around its lines kept', () => {
    const book = withoutGutenbergNotice({
      title: 'Libro',
      author: '',
      chapters: [
        { title: 'Libro', paragraphs: ['The Project Gutenberg EBook of Libro. This eBook is for the use of anyone. *** START OF THIS PROJECT GUTENBERG EBOOK LIBRO *** Capítulo uno', 'Produced by a volunteer.', 'Había una vez.'] },
        { title: 'Dos', paragraphs: ['Y colorín colorado.', "End of Project Gutenberg's Libro", 'Full licence text.'] },
      ],
    });
    expect(book.chapters).toEqual([
      { title: 'Libro', paragraphs: ['Capítulo uno', 'Había una vez.'] },
      { title: 'Dos', paragraphs: ['Y colorín colorado.'] },
    ]);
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
