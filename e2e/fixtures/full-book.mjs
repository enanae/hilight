/**
 * A full-size book and a well-used reader, for the checks that small test books cannot make (8 Dec 2026: the
 * Vocabulary header that never folded on a laptop, the panel that could not be dragged narrower and "2 of the book's
 * 2 chapters" beside a Contents of 17 were all missed because every test book was short and every test reader new).
 *
 * - The book: a Spanish novel of 17 chapters and about 80,000 words, made up for the tests. A title page and a
 *   dedication come before the chapters and an editor's note after them, and its Contents lists the chapters under
 *   the book's title, as in many real downloads: a chapter's number is never its place in the file or in Contents. Chapter lengths vary from a page to about 8,000 words; one chapter is
 *   shorter than a phone's screen, one has sub-headings, and one has a long title. Its words are real Spanish
 *   (the test books' own sentences, and the most common short words) and made-up Spanish-looking words, about
 *   7,000 different ones, so the book has the spread of new words a real novel has.
 * - The reader: a backup file as HiLight writes it, made for moving to another device (it holds the book), with
 *   4,000 saved words across five levels, 120 phrases, 150 notes, lookups, practice records, two months of
 *   reading sessions, chapters 1 to 8 read and the place in chapter 9. Opened with Restore from backup on the start
 *   screen, it gives the app what months of real use would.
 *
 * Everything is made from a fixed seed: the same book and backup every run. Only the dates move with `now`.
 *
 * Used by e2e (ctx.fullBook, see run.mjs) and, through tools/full-book.mjs, by the simulated-reader rig
 * (seed-reader-state.mjs --backup <profile.json> --book <book.epub>).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { epub, paragraphs, SPANISH_CHAPTER_ONE, SPANISH_CHAPTER_THREE, SPANISH_CHAPTER_TWO } from './books.mjs';

export const FULL_BOOK = {
  id: 'e2e-es-full',
  title: 'La casa de los relojes',
  author: 'Prueba Larga',
  file: 'la-casa-de-los-relojes.epub',
  language: 'es',
};

/** The book's key in the app's records (bookKey in src/app/state.ts). */
export const FULL_BOOK_KEY = `${FULL_BOOK.title}\n${FULL_BOOK.author}`;

/** The chapters, in order: their titles as Contents lists them, and about how many words each has. */
export const FULL_CHAPTERS = [
  ['I. La casa junto al río', 3200],
  ['II. El taller', 5400],
  ['III. Una carta sin remitente', 2100],
  ['IV. El puente de noche', 7800],
  ['V. La caja de madera', 4600],
  ['VI. Silencio', 120],
  ['VII. El camino a la montaña', 6100],
  ['VIII. La cabaña', 5200],
  ['IX. El reloj parado', 3900],
  ['X. La escalera', 8400],
  ['XI. Abajo', 2800],
  ['XII. Las cartas del abuelo', 4700],
  ['XIII. El invierno', 6600],
  ['XIV. Marta sola', 3300],
  ['XV. Lo que contaban en el pueblo', 5900],
  ['XVI. El regreso', 4100],
  ['XVII. Lo que el reloj sabía cuando dio las cuatro de la madrugada', 7200],
].map(([title, words]) => ({ title, words }));

/** The chapter with sub-headings (h3) inside it, and the one shorter than a screen. */
export const CHAPTER_WITH_PARTS = 9;
export const SHORT_CHAPTER = 5;

/** Files before the first chapter (title page, dedication): a chapter's place in the file is its index plus this. */
export const SECTIONS_BEFORE_CHAPTERS = 2;

/** Where the reader is: chapter 9 (index 8), a third of the way in; chapters 1 to 8 were read to their end. */
export const READER_PLACE = { chapter: 8, scrollFraction: 0.35 };

/** The levels the reader has: Learning, three of their own, Known. */
export const FULL_LEVELS = [
  { id: 0, name: 'Unknown', color: 'violet', style: 'underline' },
  { id: 1, name: 'Learning', color: 'amber', style: 'highlight' },
  { id: 3, name: 'Seen before', color: 'orange', style: 'highlight' },
  { id: 4, name: 'Familiar', color: 'blue', style: 'underline' },
  { id: 5, name: 'Almost known', color: 'teal', style: 'underline' },
  { id: 2, name: 'Known', color: 'green', style: 'none' },
];

/** How many saved words of each level the reader has. */
export const SAVED_WORDS = { 2: 2400, 1: 700, 3: 400, 4: 300, 5: 200 };
export const SAVED_WORD_COUNT = Object.values(SAVED_WORDS).reduce((a, b) => a + b, 0);
export const SAVED_PHRASES = 120;
export const SAVED_NOTES = 150;

// ─── A fixed sequence of numbers ─────────────────────────────────────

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

// ─── Words ───────────────────────────────────────────────────────────

/** The most common Spanish words, most common first: the head of the book's word list. */
const COMMON = (
  'de la que el en y a los se del las un por con no una su para es al lo como más pero sus le ya o este sí porque esta entre ' +
  'cuando muy sin sobre también me hasta hay donde quien desde todo nos durante todos uno les ni contra otros ese eso ante ' +
  'ellos e esto mí antes algunos qué unos yo otro otras otra él tanto esa estos mucho quienes nada muchos cual poco ella estar ' +
  'estas algunas algo nosotros mi mis tú te ti tu tus ellas nosotras vosotros os mío mía tuyo suyo nuestro había era fue ' +
  'dijo tenía estaba casa río puerta noche día tiempo mano ojos agua luz voz hombre mujer pueblo camino reloj caja llave'
).split(' ');

const ONSETS = ['', 'b', 'c', 'd', 'f', 'g', 'j', 'l', 'm', 'n', 'p', 'r', 's', 't', 'v', 'z', 'ch', 'll', 'br', 'cr', 'pl', 'tr', 'gr', 'fl', 'qu'];
const VOWELS = ['a', 'e', 'i', 'o', 'u', 'a', 'e', 'o', 'ue', 'ie', 'á', 'é', 'ó'];
const CODAS = ['', '', '', 'n', 'r', 's', 'l'];
const ENDINGS = ['', '', 'o', 'a', 'ar', 'er', 'ido', 'ado', 'ción', 'mente', 'oso', 'eza', 'dad', 'aba', 'ían', 'ero'];

/** About `count` made-up Spanish-looking words, different from each other and from the common ones. */
function madeUpWords(count, next) {
  const pick = (list) => list[Math.floor(next() * list.length)];
  const seen = new Set(COMMON);
  const words = [];
  while (words.length < count) {
    const syllables = 1 + Math.floor(next() * 3);
    let word = '';
    for (let i = 0; i < syllables; i++) {
      // A stressed vowel only once, and only in the last syllable without an ending.
      let vowel = pick(VOWELS);
      if (/[áéó]/.test(vowel) && (i < syllables - 1 || word.match(/[áéó]/))) vowel = vowel.normalize('NFD')[0];
      word += pick(ONSETS) + vowel + pick(CODAS);
    }
    word += pick(ENDINGS);
    if (/[áéó].*[áéó]/.test(word)) word = word.replace(/[áéó]/, (v) => v.normalize('NFD')[0]);
    if (word.length < 3 || word.length > 14 || seen.has(word) || /^qu[^ei]/.test(word)) continue;
    seen.add(word);
    words.push(word);
  }
  return words;
}

/** The book's own sentences: the test books' Spanish text. */
const REAL_PARAGRAPHS = [...SPANISH_CHAPTER_ONE, ...SPANISH_CHAPTER_TWO, ...SPANISH_CHAPTER_THREE];

/** Every word list the book and the reader are made from, the same each time. */
function wordStock() {
  const next = random(1714);
  const madeUp = madeUpWords(9000, next);
  const realWords = [...new Set(REAL_PARAGRAPHS.join(' ').toLowerCase().match(/\p{L}+/gu))].filter((w) => !COMMON.includes(w));
  // Most common first: the common words, then the real words of the test text, then the made-up ones.
  return { ranked: [...COMMON, ...realWords, ...madeUp], next };
}

// ─── The book ────────────────────────────────────────────────────────

/** A word of the ranked list, the common ones far more often than the rare (roughly as in real text). */
function zipfPick(ranked, next) {
  return ranked[Math.min(ranked.length - 1, Math.floor(Math.exp(next() * Math.log(ranked.length + 1)) - 1))];
}

function sentence(ranked, next) {
  const length = 5 + Math.floor(next() * 16);
  const words = [];
  for (let i = 0; i < length; i++) words.push(zipfPick(ranked, next));
  if (next() < 0.2) words.splice(2 + Math.floor(next() * (length - 2)), 0, next() < 0.5 ? 'Marta' : 'Tomás');
  let text = words.map((w, i) => (i > 0 && i < words.length - 1 && next() < 0.07 ? `${w},` : w)).join(' ');
  text = text[0].toUpperCase() + text.slice(1);
  const end = next();
  return text + (end < 0.08 ? '?' : end < 0.12 ? '!' : '.');
}

function paragraph(ranked, next) {
  const count = 2 + Math.floor(next() * 6);
  const text = Array.from({ length: count }, () => sentence(ranked, next)).join(' ');
  // Some paragraphs are spoken lines, as in a novel.
  if (next() < 0.15) return `—${text.replace(/^¿?/, '')}`;
  return text;
}

/** A chapter's paragraphs: a few of the test books' real ones first, then made-up ones up to its length. */
function chapterParagraphs({ words }, index, ranked, next) {
  const out = [];
  let count = 0;
  const real = REAL_PARAGRAPHS.slice((index * 3) % REAL_PARAGRAPHS.length, ((index * 3) % REAL_PARAGRAPHS.length) + (words < 500 ? 1 : 3));
  for (const p of real) {
    out.push(p);
    count += p.split(/\s+/).length;
  }
  while (count < words) {
    const p = paragraph(ranked, next);
    out.push(p);
    count += p.split(/\s+/).length;
  }
  return { paragraphs: out, count };
}

function chapterBody(chapter, index, ranked, next) {
  const { paragraphs: list, count } = chapterParagraphs(chapter, index, ranked, next);
  const heading = `<h2 id="cap${index + 1}">${chapter.title}</h2>`;
  if (index !== CHAPTER_WITH_PARTS) return { html: `${heading}\n${paragraphs(list)}`, count, text: list };
  // Sub-headings every quarter, as some novels have.
  const quarter = Math.ceil(list.length / 4);
  const parts = [0, 1, 2, 3].map((q) => `<h3>${q + 1}</h3>\n${paragraphs(list.slice(q * quarter, (q + 1) * quarter))}`);
  return { html: `${heading}\n${parts.join('\n')}`, count, text: list };
}

/**
 * The book's bytes and what the tests need to know about it: each chapter's title, words and text; the ranked words.
 * @returns {{ bytes: Uint8Array, chapters: { title: string, file: string, words: number, text: string[] }[], ranked: string[] }}
 */
export function makeFullBook() {
  const { ranked, next } = wordStock();
  const chapters = FULL_CHAPTERS.map((chapter, i) => {
    const body = chapterBody(chapter, i, ranked, next);
    return { title: chapter.title, file: `c${String(i + 1).padStart(2, '0')}.xhtml`, words: body.count, text: body.text, html: body.html };
  });
  const sections = [
    {
      file: 'title.xhtml',
      title: 'Portada',
      body: `<h1>${FULL_BOOK.title}</h1>\n<p>NOVELA</p>\n<p>${FULL_BOOK.author}</p>\n<p>MADRID. 1912.</p>`,
    },
    { file: 'dedicatoria.xhtml', title: 'Dedicatoria', body: '<p><i>A mi hermana, que arreglaba relojes.</i></p>' },
    ...chapters.map((c) => ({ file: c.file, title: c.title, body: c.html })),
    {
      file: 'nota.xhtml',
      title: 'Nota del editor',
      body: '<h2>Nota del editor</h2>\n<p>Esta edición sigue el texto de la primera, publicada en Madrid en 1912.</p>',
    },
  ];
  const bytes = epub({
    ...FULL_BOOK,
    sections,
    // As many real downloads have it: the title page, then the book's title holding its chapters, then the note.
    toc: [
      { label: 'Portada', href: 'title.xhtml' },
      { label: FULL_BOOK.title, href: 'dedicatoria.xhtml', children: chapters.map((c) => ({ label: c.title, href: c.file })) },
      { label: 'Nota del editor', href: 'nota.xhtml' },
    ],
  });
  return { bytes, chapters: chapters.map(({ html: _html, ...c }) => c), ranked };
}

// ─── The reader ──────────────────────────────────────────────────────

const DAY = 24 * 60 * 60 * 1000;

function toBase64(bytes) {
  return Buffer.from(bytes).toString('base64');
}

/** The words that appear in the book, most common first. */
function bookWords(chapters) {
  const counts = new Map();
  for (const c of chapters) for (const p of c.text) for (const w of p.toLowerCase().match(/\p{L}+/gu) ?? []) counts.set(w, (counts.get(w) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([w]) => w);
}

/** The sentence a word was met in: the first in the first chapters it appears in. */
function sentenceIndex(chapters) {
  const found = new Map();
  chapters.forEach((c, chapter) => {
    for (const p of c.text) {
      for (const s of p.split(/(?<=[.?!])\s+/)) {
        for (const w of s.toLowerCase().match(/\p{L}+/gu) ?? []) if (!found.has(w)) found.set(w, { sentence: s.replace(/^—/, ''), chapter });
      }
    }
  });
  return found;
}

/**
 * The reader's backup file, as HiLight writes it for moving (with the book), dated around `now`.
 * @param {{ now?: number, withBook?: boolean }} options
 */
export function makeFullProfile({ now = Date.now(), withBook = true } = {}) {
  const book = makeFullBook();
  const next = random(2026);
  const inBook = bookWords(book.chapters).filter((w) => w !== 'marta' && w !== 'tomás');
  const met = sentenceIndex(book.chapters);

  // The commonest words are known; further down, the reader's own levels mix with Known, as after months of reading.
  const words = [];
  const left = { ...SAVED_WORDS };
  const order = [...inBook.slice(0, SAVED_WORD_COUNT * 1.6)];
  for (const [i, word] of order.entries()) {
    if (words.length === SAVED_WORD_COUNT) break;
    const knownShare = i < 300 ? 1 : i < 1500 ? 0.75 : 0.35;
    let level = next() < knownShare ? 2 : [1, 1, 1, 3, 3, 4, 5][Math.floor(next() * 7)];
    if (left[level] === 0) level = Object.keys(left).map(Number).find((l) => left[l] > 0);
    if (level === undefined) break;
    // Some words in the book are left without a level, as a real reader leaves many.
    if (i > 400 && next() < 0.3) continue;
    left[level]--;
    words.push({ language: 'es', word, level, changed: now - Math.floor(next() * 60 * DAY) });
  }

  const ofLevel = (level) => words.filter((w) => w.level === level).map((w) => w.word);
  const chapterName = (index) => FULL_CHAPTERS[index].title;

  // Phrases: two or three words side by side in the book's sentences.
  const phrases = [];
  const seenPhrases = new Set();
  for (const c of book.chapters.slice(0, READER_PLACE.chapter + 1)) {
    for (const p of c.text) {
      if (phrases.length === SAVED_PHRASES) break;
      if (next() > 0.25) continue;
      const tokens = p.replace(/^—/, '').split(/\s+/);
      const start = Math.floor(next() * Math.max(1, tokens.length - 3));
      const size = next() < 0.6 ? 2 : 3;
      const raw = tokens.slice(start, start + size);
      // Within one sentence: lower-case words, punctuation only after the last.
      if (raw.length < 2 || raw.some((t, i) => !(i === raw.length - 1 ? /^\p{Ll}+[.,?!]?$/u : /^\p{Ll}+$/u).test(t))) continue;
      const printed = raw.map((t) => t.replace(/[.,?!]+$/, ''));
      const forms = printed.map((t) => t.toLowerCase());
      const id = forms.join(' ');
      if (seenPhrases.has(id)) continue;
      seenPhrases.add(id);
      const sentence = p.split(/(?<=[.?!])\s+/).find((s) => s.includes(printed.join(' '))) ?? null;
      const saved = new Date(now - Math.floor(next() * 50 * DAY)).toISOString();
      const row = {
        language: 'es',
        id,
        text: printed.join(' '),
        words: forms,
        translation: next() < 0.7 ? `(translation of ${id})` : null,
        sentence: sentence?.replace(/^—/, '') ?? null,
        book: FULL_BOOK.title,
        level: [1, 1, 3, 4, 5, 2, 0][Math.floor(next() * 7)],
        saved,
      };
      if (next() < 0.1) row.note = `Heard this one in ${c.title}.`;
      phrases.push(row);
    }
  }

  // Notes on words the reader is learning.
  const notes = [...ofLevel(1), ...ofLevel(3), ...ofLevel(4)].slice(0, SAVED_NOTES).map((word, i) => ({
    language: 'es',
    word,
    text: i % 7 === 0 ? `A longer note: this word came up again in the chapter about the bridge, and it seemed to mean something like "slowly" there, but not in the first chapter. Check it.` : `Seen in chapter ${1 + (i % 9)}.`,
    updated: new Date(now - (i % 40) * DAY).toISOString(),
  }));

  // Where the reader last looked words up: every word not Known, and some Known ones.
  const lookups = { es: {} };
  for (const w of words) {
    if (w.level === 2 && next() > 0.2) continue;
    const place = met.get(w.word);
    if (!place || place.chapter > READER_PLACE.chapter) continue;
    lookups.es[w.word] = { sentence: place.sentence, book: FULL_BOOK.title, at: w.changed, chapter: chapterName(place.chapter) };
  }

  // Practice: most learning words have been practised a few times; a third are due now.
  const practice = { es: {} };
  for (const word of [...ofLevel(1), ...ofLevel(3), ...ofLevel(4), ...ofLevel(5)]) {
    if (next() < 0.25) continue;
    practice.es[word] = { box: Math.floor(next() * 4), due: now + Math.floor((next() - 0.35) * 14 * DAY), ...(next() < 0.15 && { missed: true }) };
  }

  // Two months of reading, most days, through chapters 1 to 9.
  const diary = [];
  for (let day = 60, n = 0; day >= 0; day--) {
    if (next() < 0.3) continue;
    const start = now - day * DAY - Math.floor(next() * 8) * 60 * 60 * 1000;
    const chapter = Math.min(READER_PLACE.chapter, Math.floor(((60 - day) / 60) * (READER_PLACE.chapter + 1)));
    const marked = Array.from({ length: 3 + Math.floor(next() * 25) }, () => words[Math.floor(next() * words.length)]);
    const [first, second] = book.chapters[chapter].text;
    // Words looked up on the first page of the chapter, fewer the further into the book, for "Read an earlier page again".
    const onFirstPage = [...new Set(first.toLowerCase().match(/\p{L}{6,}/gu))].slice(0, Math.max(3, 9 - chapter));
    const read = 400 + Math.floor(next() * 2500);
    diary.push({
      id: `full-${n++}`,
      language: 'es',
      book: FULL_BOOK_KEY,
      title: FULL_BOOK.title,
      start,
      end: start + (10 + Math.floor(next() * 40)) * 60 * 1000,
      startChapter: chapterName(chapter),
      endChapter: chapterName(chapter),
      startSection: chapter + SECTIONS_BEFORE_CHAPTERS,
      endSection: chapter + SECTIONS_BEFORE_CHAPTERS,
      firstLine: first,
      lastLine: second ?? first,
      words: [
        ...marked.map((w) => ({ word: w.word, from: 0, to: w.level, ...(next() < 0.4 && { looked: true }) })),
        ...onFirstPage.map((word) => ({ word, looked: true })),
      ],
      read,
      lookUps: Math.round(read * (0.08 - 0.007 * chapter)),
      walked: 0,
    });
  }

  const position = { book: FULL_BOOK_KEY, sectionIndex: READER_PLACE.chapter + SECTIONS_BEFORE_CHAPTERS, scrollFraction: READER_PLACE.scrollFraction };
  const settings = {
    language: 'es',
    levels: FULL_LEVELS,
    bookLanguages: [{ book: FULL_BOOK_KEY, language: 'es' }],
    bookPositions: [position],
    // Contents keys its entries by their place in it: the chapters are under the book's title, its second entry.
    bookReading: { [FULL_BOOK_KEY]: { read: ['0', ...Array.from({ length: READER_PLACE.chapter }, (_, i) => `1/${i}`)] } },
    diary,
  };
  const backup = {
    app: 'hilight',
    backup: 1,
    created: new Date(now - DAY).toISOString(),
    device: 'iPhone',
    words,
    phrases,
    lookups,
    practice,
    notes,
    ...(withBook && {
      books: [
        {
          id: FULL_BOOK_KEY,
          name: FULL_BOOK.file,
          title: FULL_BOOK.title,
          author: FULL_BOOK.author,
          language: 'es',
          sectionIndex: position.sectionIndex,
          scrollFraction: position.scrollFraction,
          sectionCount: FULL_CHAPTERS.length + SECTIONS_BEFORE_CHAPTERS + 1,
          openedAt: now - DAY,
          data: toBase64(book.bytes),
        },
      ],
    }),
    settings,
  };
  return { backup, book, words };
}

/**
 * Write the book and the reader's backup into dir, for a test run: `fullBook` (the epub) and `fullProfile` (the
 * backup, holding the book), dated now.
 */
export function writeFullBook(dir) {
  mkdirSync(dir, { recursive: true });
  const { backup, book } = makeFullProfile();
  const paths = { fullBook: join(dir, FULL_BOOK.file), fullProfile: join(dir, 'HiLight words, full reader.json') };
  writeFileSync(paths.fullBook, book.bytes);
  writeFileSync(paths.fullProfile, JSON.stringify(backup));
  return paths;
}
