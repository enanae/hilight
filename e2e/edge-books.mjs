/**
 * Odd books and files for the edge-case tests (edge-*.e2e.mjs), written into a
 * test's temp folder. Not a test file. Texts are written for the tests.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { zipStored } from './fixtures/zip.mjs';

const escape = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * An epub 3 as bytes.
 * @param {{ title?: string, lang?: string | null, sections: { body: string, title?: string, head?: string }[], extra?: [string, string | Uint8Array, { deflate?: boolean }?][], toc?: boolean }} book
 *   A section's `head` goes into its <head>, after the title (stylesheets).
 */
export function epubBytes({ title = 'Libro de prueba', lang = 'es', sections, extra = [], toc = true, id = 'edge-' + Math.random().toString(36).slice(2) }) {
  const manifest = [
    '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>',
    ...sections.map((_, i) => `<item id="s${i}" href="s${i}.xhtml" media-type="application/xhtml+xml"/>`),
  ].join('\n    ');
  const spine = sections.map((_, i) => `<itemref idref="s${i}"/>`).join('');
  const opf = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid"${lang ? ` xml:lang="${lang}"` : ''}>
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="uid">urn:uuid:${id}</dc:identifier>
    ${title ? `<dc:title>${escape(title)}</dc:title>` : ''}
    ${lang ? `<dc:language>${lang}</dc:language>` : ''}
    <meta property="dcterms:modified">2026-11-25T00:00:00Z</meta>
  </metadata>
  <manifest>
    ${manifest}
  </manifest>
  <spine>${spine}</spine>
</package>`;
  const page = (name, body, head = '') => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"${lang ? ` xml:lang="${lang}" lang="${lang}"` : ''}>
<head><meta charset="UTF-8"/><title>${escape(name)}</title>${head}</head>
<body>
${body}
</body>
</html>`;
  const nav = page('Contents', `<nav epub:type="toc" id="toc"><h1>Contents</h1><ol>${sections.map((s, i) => `<li><a href="s${i}.xhtml">${escape(s.title ?? `Parte ${i + 1}`)}</a></li>`).join('')}</ol></nav>`);
  return zipStored([
    ['mimetype', 'application/epub+zip'],
    ['META-INF/container.xml', `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`],
    ['OEBPS/content.opf', opf],
    ['OEBPS/nav.xhtml', nav],
    ...sections.map((s, i) => [`OEBPS/s${i}.xhtml`, page(s.title ?? `Parte ${i + 1}`, s.body, s.head)]),
    ...extra,
  ]);
}

/** A 1x1 PNG, for books of pictures. */
export const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

const SENTENCES = [
  'Marta vivía en una casa pequeña junto al río.',
  'Cada mañana abría la ventana y miraba el agua.',
  'Tomás hablaba poco y arreglaba relojes antiguos.',
  'Una carta llegó sin remitente un día de otoño.',
];

/** Write named books into dir; returns their paths. */
export function writeEdgeBooks(dir) {
  const files = {};
  const put = (name, bytes) => {
    files[name] = join(dir, name);
    writeFileSync(files[name], bytes);
    return files[name];
  };
  const p = (text) => `<p>${text}</p>`;

  // Chapters of every odd kind between two ordinary ones: empty, only numbers, only names, only a picture.
  put('odd-chapters.epub', epubBytes({
    sections: [
      { title: 'Uno', body: `<h2>Uno</h2>${SENTENCES.map(p).join('')}` },
      { title: 'Vacío', body: '<h2></h2>' },
      { title: 'Números', body: `${p('1 2 3 4 5 6 7')}${p('1999 2000 2001')}` },
      { title: 'Nombres', body: `${p('Marta Tomás Pedro Lucía Andrés')}${p('Carmen Rodrigo Elena')}` },
      { title: 'Imagen', body: '<p><img src="pic.png" alt="una casa"/></p>' },
      { title: 'Dos', body: `<h2>Dos</h2>${SENTENCES.slice().reverse().map(p).join('')}` },
    ],
    extra: [['OEBPS/pic.png', PNG]],
  }));

  // Markup inside and around words.
  put('markup.epub', epubBytes({
    sections: [{
      title: 'Marcas',
      body: [
        p('Primero una <a href="#fin">palabra enlazada</a> y luego otra frase corta aquí.'),
        p('Un pie de nota<a epub:type="noteref" href="#n1"><sup>1</sup></a> y más texto después del número.'),
        p('Una ca<b>sa</b> partida y una <i>cas</i>a más junto al río.'),
        p('<em>Hablaba</em> con <strong>mucha</strong> calma y <span>mirando</span> el agua.'),
        p('uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince'),
        '<p><img src="pic.png" alt="una casa"/></p>',
        p('Antes de la imagen está esto y <img src="pic.png" alt="x"/> después de ella sigue esto.'),
        p('Y una línea final con casa, río y agua para terminar el párrafo bien.'),
        '<aside id="n1"><p>La nota al pie dice algo breve aquí.</p></aside>',
        '<p id="fin">Fin del capítulo con un último párrafo.</p>',
      ].join('\n'),
    }],
    extra: [['OEBPS/pic.png', PNG]],
  }));

  put('one-word.epub', epubBytes({ sections: [{ body: '<p>Hola</p>' }] }));
  put('pictures.epub', epubBytes({ sections: [{ body: '<p><img src="pic.png" alt=""/></p>' }, { body: '<p><img src="pic.png" alt=""/></p>' }], extra: [['OEBPS/pic.png', PNG]] }));
  put('no-meta.epub', epubBytes({ title: '', lang: null, sections: [{ body: SENTENCES.map(p).join('') }], toc: false }));

  // One paragraph of 20,000 words.
  const words = [];
  const vocabulary = SENTENCES.join(' ').replace(/[.,]/g, '').split(' ');
  for (let i = 0; i < 20000; i++) words.push(vocabulary[(i * 7) % vocabulary.length]);
  put('huge-paragraph.epub', epubBytes({ sections: [{ body: `<p>${words.join(' ')}.</p>` }] }));

  // Files that are not books.
  put('zero.epub', Buffer.alloc(0));
  put('not-an-epub.epub', 'This is a text file that was renamed, not a zip archive.\n'.repeat(20));
  put('truncated.epub', epubBytes({ sections: [{ body: SENTENCES.map(p).join('') }] }).subarray(0, 300));
  // A Word document: HiLight opens plain text files (.txt) as books since 14 Dec, but not this.
  put('notes.docx', 'plain text');
  // A zip that has the files but no mimetype and no container.
  put('empty-zip.epub', zipStored([['readme.txt', 'nothing here']]));
  return files;
}
