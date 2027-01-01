/**
 * A book that came as another kind of file (a PDF, a plain text file, subtitles) is written out as a small epub, so
 * that the reader, the shelf and backups handle it exactly as they handle any other book. The epub is made on the
 * device and never leaves it.
 */
import { strToU8, zipSync, type Zippable } from 'fflate';

/** A chapter of the book: its title and its paragraphs, in reading order. */
export interface DraftChapter {
  title: string;
  paragraphs: string[];
}

/** A book read out of another kind of file, before it is written as an epub. */
export interface DraftBook {
  title: string;
  author: string;
  chapters: DraftChapter[];
  /** The paragraphs write readings as ｜base《reading》 (Aozora Bunko's notation): shown as furigana. */
  ruby?: boolean;
  /** The language the file names for itself (a Kindle book's record, "anna.da.srt"), as a tag; absent when none. */
  language?: string;
}

/** Characters that XML does not allow, from a PDF's own title or copied along with a text: with one in its title, the book did not open. */
const NOT_IN_XML = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/gu;

const escape = (text: string): string => text.replace(NOT_IN_XML, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * A page of the book. No language or direction is written: HiLight finds the language from the text, as it does for
 * an epub that does not say, and lays the page out for it.
 */
function page(title: string, body: string): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
<head><meta charset="utf-8"/><title>${escape(title)}</title></head>
<body>
${body}
</body>
</html>
`;
}

/** A paragraph's text as XHTML; with `ruby`, each ｜base《reading》 as the base with its reading above it. */
function paragraphHtml(text: string, ruby: boolean): string {
  const escaped = escape(text);
  return ruby ? escaped.replace(/｜([^｜《]+)《([^《》]+)》/gu, '<ruby>$1<rt>$2</rt></ruby>') : escaped;
}

function chapterPage(chapter: DraftChapter, ruby: boolean): string {
  const heading = chapter.title ? `<h2>${escape(chapter.title)}</h2>\n` : '';
  return page(chapter.title, heading + chapter.paragraphs.map((text) => `<p>${paragraphHtml(text, ruby)}</p>`).join('\n'));
}

/** A language tag at the end of a file's name, before its kind, as subtitles are named: "anna.da.srt", "film.pt-BR.vtt". */
const NAMED_LANGUAGE = /\.([a-z]{2})(?:[-_]([a-z]{2,4}))?$/iu;

const stemOf = (name: string): string => name.replace(/\.[a-z0-9]{1,5}$/iu, '');

/** The language a file's name gives ("anna.da.srt": da), or null (the name's da was ignored). */
export function languageFromFileName(name: string): string | null {
  const found = NAMED_LANGUAGE.exec(stemOf(name));
  return found ? [found[1]!.toLowerCase(), found[2]].filter(Boolean).join('-') : null;
}

/**
 * A name for the book made from its file's name: "my_book.pdf" and "la-casa-del-rio.pdf" read "my book", "la casa del
 * rio"; a language tag in it is left out ("anna.da.srt" reads "anna", not "anna.da").
 */
export function titleFromFileName(name: string): string {
  const stem = stemOf(name).replace(NAMED_LANGUAGE, '');
  const bare = (stem.includes(' ') ? stem.replace(/_+/gu, ' ') : stem.replace(/[_-]+/gu, ' ')).trim();
  return bare || 'Untitled';
}

/** The epub's bytes for `draft`. Chapters without paragraphs are left out. */
export function writeEpub(draft: DraftBook): Uint8Array {
  const chapters = draft.chapters.filter((chapter) => chapter.paragraphs.length > 0);
  const files = chapters.map((chapter, index) => ({ id: `c${index + 1}`, file: `c${index + 1}.xhtml`, chapter }));
  const nav = page(
    draft.title,
    `<nav epub:type="toc" id="toc"><ol>\n${files.map((f) => `<li><a href="${f.file}">${escape(f.chapter.title || draft.title)}</a></li>`).join('\n')}\n</ol></nav>`,
  );
  const opf = `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="id">hilight-made-${escape(draft.title)}</dc:identifier>
<dc:title>${escape(draft.title)}</dc:title>
${draft.author ? `<dc:creator>${escape(draft.author)}</dc:creator>\n` : ''}${draft.language ? `<dc:language>${escape(draft.language)}</dc:language>\n` : ''}</metadata>
<manifest>
<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
${files.map((f) => `<item id="${f.id}" href="${f.file}" media-type="application/xhtml+xml"/>`).join('\n')}
</manifest>
<spine>
${files.map((f) => `<itemref idref="${f.id}"/>`).join('\n')}
</spine>
</package>
`;
  const zip: Zippable = {
    mimetype: [strToU8('application/epub+zip'), { level: 0 }],
    'META-INF/container.xml': strToU8(
      '<?xml version="1.0"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>\n',
    ),
    'OEBPS/content.opf': strToU8(opf),
    'OEBPS/nav.xhtml': strToU8(nav),
  };
  for (const f of files) zip[`OEBPS/${f.file}`] = strToU8(chapterPage(f.chapter, draft.ruby === true));
  // A fixed date: the same file makes the same epub, so the shelf knows it as the same book.
  return zipSync(zip, { mtime: new Date('2020-01-01T00:00:00Z') });
}

/** The epub as a file named after the original one, so the shelf and Recent books show the name the reader knows. */
export function epubFile(draft: DraftBook, originalName: string): File {
  const name = `${originalName.replace(/\.[a-z0-9]{1,5}$/iu, '')}.epub`;
  const language = draft.language ?? languageFromFileName(originalName) ?? undefined;
  const written = writeEpub(language ? { ...draft, language } : draft);
  return new File([written as Uint8Array<ArrayBuffer>], name, { type: 'application/epub+zip' });
}
