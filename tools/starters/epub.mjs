/**
 * Writes a starter book that HiLight builds itself (when Project Gutenberg
 * has none to offer in a language) as a small EPUB 3 file: a title page,
 * one page per part, and a table of contents.
 */
import { strToU8, zipSync } from 'fflate';

export const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Languages written from right to left: their pages say so, so that every reader lays them out that way. */
const RIGHT_TO_LEFT = ['ar', 'fa', 'he', 'ur'];

const rightToLeft = (language) => RIGHT_TO_LEFT.includes(language.split('-')[0]);

/** A page of the book, in the book's language and its direction. */
export function page(title, body, language) {
  const direction = rightToLeft(language) ? ' dir="rtl"' : '';
  return `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${language}" xml:lang="${language}"${direction}>
<head><meta charset="utf-8"/><title>${escape(title)}</title><link rel="stylesheet" href="style.css"/></head>
<body>
${body}
</body>
</html>
`;
}

const CSS = 'h1 { text-align: center; margin: 2em 0 1em; }\n.book-title { margin-top: 30%; }\n.center { text-align: center; }\np { text-indent: 1em; margin: 0 0 0.6em; }\n';

/**
 * The EPUB file's bytes. `book` gives the metadata (identifier, title, author,
 * language, source, rights, contentsTitle, modified); `parts` are the pages
 * after the title page, each { id, file, title, html }.
 */
export function writeEpub(book, parts) {
  const all = [
    { id: 'title', file: 'title.xhtml', title: book.title, html: page(book.title, `<h1 class="book-title">${escape(book.title)}</h1>\n<p class="center">${escape(book.author)}</p>`, book.language) },
    ...parts,
  ];
  const nav = page(book.contentsTitle, `<nav epub:type="toc" id="toc"><h1>${escape(book.contentsTitle)}</h1><ol>\n${all.map((p) => `<li><a href="${p.file}">${escape(p.title)}</a></li>`).join('\n')}\n</ol></nav>`, book.language);
  const opf = `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id" xml:lang="${book.language}">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="id">${book.identifier}</dc:identifier>
<dc:title>${escape(book.title)}</dc:title>
<dc:creator>${escape(book.author)}</dc:creator>
<dc:language>${book.language}</dc:language>
<dc:source>${escape(book.source)}</dc:source>
<dc:rights>${escape(book.rights)}</dc:rights>
<meta property="dcterms:modified">${book.modified}</meta>
</metadata>
<manifest>
<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
<item id="css" href="style.css" media-type="text/css"/>
${all.map((p) => `<item id="${p.id}" href="${p.file}" media-type="application/xhtml+xml"/>`).join('\n')}
</manifest>
<spine${rightToLeft(book.language) ? ' page-progression-direction="rtl"' : ''}>
${all.map((p) => `<itemref idref="${p.id}"/>`).join('\n')}
</spine>
</package>
`;
  const files = {
    mimetype: [strToU8('application/epub+zip'), { level: 0 }],
    'META-INF/container.xml': strToU8('<?xml version="1.0"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>\n'),
    'OEBPS/content.opf': strToU8(opf),
    'OEBPS/nav.xhtml': strToU8(nav),
    'OEBPS/style.css': strToU8(CSS),
  };
  for (const p of all) files[`OEBPS/${p.file}`] = strToU8(p.html);
  // A fixed date keeps the file the same from one build to the next.
  return zipSync(files, { mtime: new Date(book.modified) });
}
