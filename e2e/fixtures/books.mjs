/**
 * The test books, written into a folder at run time (no binaries in the
 * repository). The texts were written for these tests.
 *
 * - spanish.epub: three chapters; chapters 2 and 3 share one file, and the
 *   contents point at them with fragments. Names (Marta, Tomás), inflected
 *   verbs (hablaba → hablar).
 * - spanishRevised.epub: a newer edition of the same book, its chapters renamed and split (R22, graham-1).
 * - arabic.epub: one right-to-left chapter (dir="rtl" on <html>, spine rtl).
 * - arabicPlain.epub: Arabic with no direction set anywhere, front pages first, as real Arabic epubs are; chineseFront.epub
 *   the Chinese text with front pages, so that both open at their chapter with the line "Opened at …".
 * - japanese.epub: vertical-rl in its stylesheet, spine rtl, ruby.
 * - japaneseChapters.epub: the same in two short chapters, for the end of a vertical chapter.
 * - japaneseShort.epub: two chapters of one paragraph, whose end begins on their first page.
 * - large.epub: a short first section, then one of about 30,000 words.
 * - chapters.epub: six chapters, long and shorter than a screen in turn,
 *   for pressing the chapter buttons again and again.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { zipStored } from './zip.mjs';

const CONTAINER = `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>`;

const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function xhtml({ title, lang, body, dir = null, css = null }) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${lang}" lang="${lang}"${dir ? ` dir="${dir}"` : ''}>
<head><meta charset="UTF-8"/><title>${escape(title)}</title>${css ? `<link rel="stylesheet" type="text/css" href="${css}"/>` : ''}</head>
<body>
${body}
</body>
</html>`;
}

export const paragraphs = (list) => list.map((p) => `<p>${p}</p>`).join('\n');

/**
 * An epub 3 file.
 * @param {{ id: string, title: string, author: string, lang: string, sections: { file: string, title: string, body: string, dir?: string }[],
 *   toc: { label: string, href: string, children?: object[] }[], spineDir?: string, css?: string, dir?: string, extra?: [string, string][] }} book
 */
export function epub(book) {
  const manifest = [
    '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>',
    ...book.sections.map((s, i) => `<item id="s${i}" href="${s.file}" media-type="application/xhtml+xml"/>`),
    ...(book.css ? ['<item id="css" href="style.css" media-type="text/css"/>'] : []),
  ].join('\n    ');
  const spine = book.sections.map((_, i) => `<itemref idref="s${i}"/>`).join('');
  const opf = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid" xml:lang="${book.lang}">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="uid">urn:uuid:${book.id}</dc:identifier>
    <dc:title>${escape(book.title)}</dc:title>
    <dc:creator>${escape(book.author)}</dc:creator>
    <dc:language>${book.lang}</dc:language>
    <meta property="dcterms:modified">2026-11-25T00:00:00Z</meta>
  </metadata>
  <manifest>
    ${manifest}
  </manifest>
  <spine${book.spineDir ? ` page-progression-direction="${book.spineDir}"` : ''}>${spine}</spine>
</package>`;
  // An entry may hold entries of its own (a book's title holding its chapters, as many real downloads have).
  const entries = (list) => list.map((t) => `  <li><a href="${t.href}">${escape(t.label)}</a>${t.children ? `<ol>\n${entries(t.children)}\n</ol>` : ''}</li>`).join('\n');
  const nav = xhtml({
    title: 'Contents',
    lang: book.lang,
    dir: book.dir ?? null,
    body: `<nav epub:type="toc" id="toc"><h1>Contents</h1><ol>
${entries(book.toc)}
</ol></nav>`,
  });
  const files = [
    ['mimetype', 'application/epub+zip'],
    ['META-INF/container.xml', CONTAINER],
    ['OEBPS/content.opf', opf],
    ['OEBPS/nav.xhtml', nav],
    ...book.sections.map((s) => [
      `OEBPS/${s.file}`,
      xhtml({ title: s.title, lang: book.lang, dir: s.dir ?? book.dir ?? null, css: book.css ? 'style.css' : null, body: s.body }),
    ]),
    ...(book.css ? [['OEBPS/style.css', book.css]] : []),
    ...(book.extra ?? []),
  ];
  return zipStored(files);
}

// ─── Spanish ─────────────────────────────────────────────────────────

export const SPANISH_CHAPTER_ONE = [
  'Marta vivía en una casa pequeña junto al río. Cada mañana abría la ventana y miraba el agua, que corría despacio entre las piedras. La casa tenía un jardín con flores amarillas y un árbol viejo que daba sombra en verano.',
  'Su hermano Tomás hablaba poco. Pasaba las tardes en el taller, donde arreglaba relojes antiguos para los vecinos del pueblo. Cuando Marta le preguntaba por su trabajo, él sonreía y le enseñaba una rueda diminuta o un muelle brillante.',
  'Un día de otoño llegó una carta sin remitente. Marta la encontró en la puerta de la casa, debajo de una piedra blanca. El sobre estaba húmedo y la letra era elegante, casi demasiado cuidadosa.',
  'Tomás leyó la carta dos veces en silencio. Después la dobló, la guardó en el bolsillo de su chaqueta y salió al jardín sin decir nada. Marta lo siguió con la mirada desde la cocina.',
  'Aquella noche cenaron sopa de verduras y pan caliente. Fuera soplaba el viento y las ramas del árbol golpeaban el tejado. Tomás hablaba de cosas sin importancia: del precio de la harina, de un perro que había visto en la plaza, de la lluvia que vendría.',
  'Marta no preguntó por la carta. Sabía que su hermano necesitaba tiempo, como los relojes que arreglaba, que solo funcionaban cuando cada pieza estaba en su sitio.',
  'A medianoche oyó pasos en la escalera. Se levantó, encendió una vela y bajó despacio. La puerta de la casa estaba abierta y el jardín brillaba bajo la luna.',
  'En el camino que bajaba hacia el río vio una figura con una linterna. Era Tomás, y caminaba deprisa, como si alguien lo esperara al otro lado del puente.',
];

export const SPANISH_CHAPTER_TWO = [
  'Marta se puso el abrigo y salió detrás de él. El aire olía a tierra mojada y a leña quemada. Las calles del pueblo dormían con las ventanas cerradas.',
  'Cuando llegó al puente, Tomás ya estaba en la otra orilla, hablando con un hombre alto que llevaba un sombrero gris. Los dos miraban un papel a la luz de la linterna.',
  'Ella se escondió detrás de un muro de piedra. No entendía las palabras, pero el tono era serio, y el hombre del sombrero hablaba más que su hermano.',
  'Al cabo de un rato el hombre le dio a Tomás una caja de madera. Tomás la abrió, miró dentro y asintió. Luego se despidieron con un apretón de manos.',
  'Marta volvió corriendo antes que él. Se metió en la cama con el corazón acelerado y fingió dormir cuando oyó la puerta.',
  'Por la mañana la caja estaba sobre la mesa del taller, cerrada con una pequeña llave de bronce. Tomás desayunó deprisa y no dijo nada del puente.',
  'Durante tres días Marta esperó una explicación. Su hermano trabajaba hasta tarde, comía poco y miraba a menudo por la ventana, como quien espera una visita.',
];

export const SPANISH_CHAPTER_THREE = [
  'Una semana después partieron hacia la montaña. Tomás cargaba la caja en una mochila y Marta llevaba el mapa que el desconocido había dibujado.',
  'Subieron por un sendero estrecho entre pinos. Arriba la nieve cubría las rocas y un lobo aullaba a lo lejos.',
  'En la cima encontraron una cabaña abandonada. Dentro había un reloj enorme, parado a las tres y cuarto.',
  'Tomás sacó de la caja una llave dorada y la metió en el reloj. Las agujas temblaron, avanzaron un minuto y se detuvieron otra vez.',
  'Afuera empezó a nevar con fuerza. Los hermanos encendieron un fuego con ramas secas y esperaron, sentados en el suelo de madera, a que el reloj volviera a moverse.',
  'Al amanecer el reloj dio cuatro campanadas. Una puerta escondida en la pared se abrió despacio y dejó ver una escalera que bajaba hacia la oscuridad.',
  'Marta tomó la linterna y Tomás la caja vacía. Bajaron juntos, contando los escalones en voz baja, hasta que dejaron de oír el viento.',
  'Las paredes de piedra no mostraban señales de vida, y el suelo no mostraba señales de pasos.',
  'Sin darse cuenta, Marta había dejado el mapa en la cabaña.',
  'Tomás no se dio cuenta de nada hasta que se apagó la linterna.',
  'Más tarde los dos se dieron cuenta de que estaban solos.',
];

function spanish() {
  return epub({
    id: 'e2e-es-0001',
    title: 'El reloj de la montaña',
    author: 'Prueba E2E',
    lang: 'es',
    sections: [
      {
        file: 'c1.xhtml',
        title: 'Capítulo uno',
        body: `<h2 id="cap1">Capítulo uno: La casa del río</h2>\n${paragraphs(SPANISH_CHAPTER_ONE)}`,
      },
      {
        file: 'c2.xhtml',
        title: 'Capítulos dos y tres',
        body: `<h2 id="cap2">Capítulo dos: El puente</h2>\n${paragraphs(SPANISH_CHAPTER_TWO)}\n<h2 id="cap3">Capítulo tres: La montaña</h2>\n${paragraphs(SPANISH_CHAPTER_THREE)}`,
      },
    ],
    toc: [
      { label: 'La casa del río', href: 'c1.xhtml' },
      { label: 'El puente', href: 'c2.xhtml#cap2' },
      { label: 'La montaña', href: 'c2.xhtml#cap3' },
    ],
  });
}

/**
 * A newer edition of the Spanish book (R22, graham-1): the same title and author, a foreword added, the chapters
 * renamed "Capítulo N." and chapters two and three each in a file of their own. Section 1 is chapter one here, where it
 * holds chapters two and three in the first edition.
 */
function spanishRevised() {
  return epub({
    id: 'e2e-es-0002',
    title: 'El reloj de la montaña',
    author: 'Prueba E2E',
    lang: 'es',
    sections: [
      { file: 'p.xhtml', title: 'Prólogo', body: `<h2 id="pro">Prólogo a esta edición</h2>\n${paragraphs(['Esta edición corrige algunas erratas de la primera y divide los capítulos de otra manera.'])}` },
      { file: 'c1.xhtml', title: 'Capítulo 1', body: `<h2 id="cap1">Capítulo 1. La casa del río</h2>\n${paragraphs(SPANISH_CHAPTER_ONE)}` },
      { file: 'c2.xhtml', title: 'Capítulo 2', body: `<h2 id="cap2">Capítulo 2. El puente</h2>\n${paragraphs(SPANISH_CHAPTER_TWO)}` },
      { file: 'c3.xhtml', title: 'Capítulo 3', body: `<h2 id="cap3">Capítulo 3. La montaña</h2>\n${paragraphs(SPANISH_CHAPTER_THREE)}` },
    ],
    toc: [
      { label: 'Prólogo a esta edición', href: 'p.xhtml' },
      { label: 'Capítulo 1. La casa del río', href: 'c1.xhtml' },
      { label: 'Capítulo 2. El puente', href: 'c2.xhtml' },
      { label: 'Capítulo 3. La montaña', href: 'c3.xhtml' },
    ],
  });
}

/** Spanish text with names of one and several words (stories NM1 to NM7): the mockup's text. */
export const NAMES_TEXT = [
  'Marta vivía en una casa pequeña junto al río Tajo. Su vecina, doña Rosa, tenía un jardín con flores de color rosa. Su hermano Tomás Ruiz hablaba poco.',
  'Pasaba las tardes en el taller de la calle San Martín, donde arreglaba relojes antiguos para los vecinos de Villanueva del Río. Una amiga de Buenos Aires le escribía cada mes.',
  'Rosa levantó la mirada. Casa por casa buscaban a su gata.',
];

function names() {
  return epub({
    id: 'e2e-es-names',
    title: 'Los nombres',
    author: 'Prueba E2E',
    lang: 'es',
    sections: [{ file: 'c1.xhtml', title: 'Uno', body: `<h2 id="c1">Uno</h2>\n${paragraphs(NAMES_TEXT)}` }],
    toc: [{ label: 'Uno', href: 'c1.xhtml' }],
  });
}

/** Words that occur only in chapter 3 of the Spanish book, and only in chapter 2. */
export const ONLY_IN_CHAPTER_THREE = ['nieve', 'lobo', 'pinos', 'cabaña'];
export const ONLY_IN_CHAPTER_TWO = ['sombrero', 'abrigo', 'bronce'];

// ─── Arabic ──────────────────────────────────────────────────────────

const ARABIC = [
  'كان الولد يجلس في الحديقة كل صباح. ينظر إلى الأشجار ويستمع إلى الطيور. في يده كتاب قديم، وعلى الطاولة فنجان من الشاي.',
  'قالت أمه إن الكتاب كان لجده. كان الجد يقرأ فيه كل مساء قبل النوم، ويكتب ملاحظات صغيرة على الهوامش.',
  'في يوم من الأيام وجد الولد ورقة بين الصفحات. كانت الورقة صفراء ومطوية مرتين، وعليها خريطة لمدينة بعيدة.',
  'سأل الولد أمه عن المدينة، فقالت إنها لا تعرفها. لكنها تذكرت أن الجد سافر مرة إلى الجنوب عندما كان شابا.',
  'في المساء جلس الولد قرب النافذة وفتح الخريطة على ركبتيه. رأى نهرا طويلا وجبلين وطريقا يمر بين القرى.',
  'قرر أن يسأل جاره العجوز، فهو يعرف كل المدن القديمة. ابتسم الجار حين رأى الخريطة وقال إنه زار تلك المدينة منذ زمن بعيد.',
];

function arabic() {
  const body = `<h2>الفصل الأول: الخريطة</h2>\n${paragraphs([...ARABIC, ...ARABIC, ...ARABIC])}`;
  return epub({
    id: 'e2e-ar-0001',
    title: 'الخريطة القديمة',
    author: 'اختبار',
    lang: 'ar',
    dir: 'rtl',
    spineDir: 'rtl',
    sections: [{ file: 'c1.xhtml', title: 'الفصل الأول', body }],
    toc: [{ label: 'الفصل الأول', href: 'c1.xhtml' }],
  });
}

/**
 * An Arabic book as most real ones are made (language check of 8 Dec, RC5): no dir on <html> or <body>, no
 * page-progression-direction in the spine, and a title page and a copyright page before the first chapter, so that
 * HiLight opens it at the chapter and says so in its own line, in English, in the book's page.
 */
function arabicPlain() {
  return epub({
    id: 'e2e-ar-plain',
    title: 'الخريطة القديمة',
    author: 'اختبار',
    lang: 'ar',
    sections: [
      { file: 'title.xhtml', title: 'الغلاف', body: '<h1>الخريطة القديمة</h1>\n<p>رواية</p>\n<p>القاهرة ١٩٥٠</p>' },
      { file: 'rights.xhtml', title: 'الحقوق', body: '<p>© ١٩٥٠ دار الاختبار. جميع الحقوق محفوظة.</p>\n<p>طبع في القاهرة.</p>' },
      { file: 'c1.xhtml', title: 'الفصل الأول', body: `<h2>الفصل الأول</h2>\n${paragraphs([...ARABIC, ...ARABIC, ...ARABIC])}` },
      { file: 'c2.xhtml', title: 'الفصل الثاني', body: `<h2>الفصل الثاني</h2>\n${paragraphs([...ARABIC].reverse())}` },
    ],
    toc: [
      { label: 'الفصل الأول', href: 'c1.xhtml' },
      { label: 'الفصل الثاني', href: 'c2.xhtml' },
    ],
  });
}

/**
 * Arabic as learners' books print it (R23, Youssef): the early sentences fully vowelled, the later ones bare, so that
 * one word meets the reader both ways (كِتَابٌ and كتاب, الوَلَدُ and الولد). One word, one level, one count.
 */
const ARABIC_VOWELLED = [
  'جَلَسَ الوَلَدُ فِي الحَدِيقَةِ وَفِي يَدِهِ كِتَابٌ قَدِيمٌ.',
  'قرأ الولد الكتاب كل مساء، وكان كتاب الجد على الطاولة.',
];

function arabicVowelled() {
  return epub({
    id: 'e2e-ar-vowels',
    title: 'كتاب الجد',
    author: 'اختبار',
    lang: 'ar',
    dir: 'rtl',
    spineDir: 'rtl',
    sections: [{ file: 'c1.xhtml', title: 'الفصل الأول', body: `<h2>الفصل الأول</h2>\n${paragraphs(ARABIC_VOWELLED)}` }],
    toc: [{ label: 'الفصل الأول', href: 'c1.xhtml' }],
  });
}

// ─── Chinese ─────────────────────────────────────────────────────────

const CHINESE = [
  '早上，小明在公园里散步。他看见一位老人坐在长椅上，手里拿着一本旧书。',
  '老人说，这本书是他父亲留下的。书里有很多小字，写在每一页的旁边。',
  '小明坐下来，和老人一起看书。天气很好，树上的鸟一直在唱歌。',
];

/** A short Chinese book: the word list offers "Find names in this book" only for Chinese. */
function chinese() {
  return epub({
    id: 'e2e-zh-0001',
    title: '公园里的书',
    author: '测试',
    lang: 'zh',
    sections: [{ file: 'c1.xhtml', title: '第一章', body: `<h2>第一章</h2>\n${paragraphs([...CHINESE, ...CHINESE])}` }],
    toc: [{ label: '第一章', href: 'c1.xhtml' }],
  });
}

/** Traditional Chinese set top to bottom, as Taiwanese novels are (story VR5: the Unknown line on the column's right). */
const CHINESE_VERTICAL = [
  '早上，小明在公園裡散步。他看見一位老人坐在長椅上，手裡拿著一本舊書。',
  '老人說，這本書是他父親留下的。書裡有很多小字，寫在每一頁的旁邊。',
  '小明坐下來，和老人一起看書。天氣很好，樹上的鳥一直在唱歌。',
];

function chineseVertical() {
  return epub({
    id: 'e2e-zh-hant-vertical',
    title: '公園裡的書',
    author: '測試',
    lang: 'zh-Hant',
    spineDir: 'rtl',
    css: 'html { writing-mode: vertical-rl; -epub-writing-mode: vertical-rl; }\nbody { margin: 0; }\n',
    sections: [{ file: 'c1.xhtml', title: '第一章', body: `<h2>第一章</h2>\n${paragraphs(Array.from({ length: 8 }, () => CHINESE_VERTICAL).flat())}` }],
    toc: [{ label: '第一章', href: 'c1.xhtml' }],
  });
}

/** The Chinese book with a title page and a copyright page first: it opens at its chapter and says so in a line (RC3). */
function chineseFront() {
  return epub({
    id: 'e2e-zh-front',
    title: '公园里的书',
    author: '测试',
    lang: 'zh',
    sections: [
      { file: 'title.xhtml', title: '封面', body: '<h1>公园里的书</h1>\n<p>小说</p>' },
      { file: 'rights.xhtml', title: '版权', body: '<p>© 2020 测试出版社。版权所有。</p>' },
      { file: 'c1.xhtml', title: '第一章', body: `<h2>第一章</h2>\n${paragraphs([...CHINESE, ...CHINESE, ...CHINESE])}` },
    ],
    toc: [{ label: '第一章', href: 'c1.xhtml' }],
  });
}

// ─── Japanese, vertical ──────────────────────────────────────────────

const JAPANESE = [
  '朝の駅はいつも静かだった。私は毎日同じ電車に乗って、町の図書館へ通っていた。窓の外には川が流れ、遠くに山が見えた。',
  'ある日、隣の席に<ruby>老人<rt>ろうじん</rt></ruby>が座った。彼は古い<ruby>地図<rt>ちず</rt></ruby>を広げて、小さな声で駅の名前を読んでいた。',
  '電車が橋を渡るとき、老人は地図の上の一点を指さした。そこには知らない村の名前が書いてあった。',
  '私は思わず、その村はどこにあるのですかと尋ねた。老人は笑って、昔はこの線の終点だったと答えた。',
  '次の駅で老人は降りた。地図は座席の上に残されていた。私はそれを拾い、次の日に返そうと思った。',
  'けれども、それから老人を見ることはなかった。地図は今も私の机の<ruby>引出<rt>ひきだ</rt></ruby>しの中にある。',
];

function japanese() {
  const body = `<h2>第一章　朝の駅</h2>\n${paragraphs(Array.from({ length: 8 }, () => JAPANESE).flat())}`;
  return epub({
    id: 'e2e-ja-0001',
    title: '駅の地図',
    author: 'テスト',
    lang: 'ja',
    spineDir: 'rtl',
    css: 'html { writing-mode: vertical-rl; -epub-writing-mode: vertical-rl; }\nbody { margin: 0; }\n',
    sections: [{ file: 'c1.xhtml', title: '第一章', body }],
    toc: [{ label: '第一章　朝の駅', href: 'c1.xhtml' }],
  });
}

/** A vertical Japanese book in two chapters of `paragraphsEach` paragraphs: a chapter end before the book's end. */
function japaneseInTwoChapters(id, paragraphsEach) {
  const chapter = (title) => `<h2>${title}</h2>\n${paragraphs(paragraphsEach)}`;
  return epub({
    id,
    title: '駅の地図　二章',
    author: 'テスト',
    lang: 'ja',
    spineDir: 'rtl',
    css: 'html { writing-mode: vertical-rl; -epub-writing-mode: vertical-rl; }\nbody { margin: 0; }\n',
    sections: [
      { file: 'c1.xhtml', title: '第一章', body: chapter('第一章　朝の駅') },
      { file: 'c2.xhtml', title: '第二章', body: chapter('第二章　地図') },
    ],
    toc: [
      { label: '第一章　朝の駅', href: 'c1.xhtml' },
      { label: '第二章　地図', href: 'c2.xhtml' },
    ],
  });
}

// ─── Large ───────────────────────────────────────────────────────────

/** Paragraphs repeated until the section has about `words` words. */
function largeBody(words) {
  const source = [...SPANISH_CHAPTER_ONE, ...SPANISH_CHAPTER_TWO, ...SPANISH_CHAPTER_THREE];
  const out = [];
  let count = 0;
  for (let i = 0; count < words; i++) {
    const p = source[i % source.length];
    out.push(p);
    count += p.split(/\s+/).length;
  }
  return { html: paragraphs(out), count };
}

export const LARGE_WORDS = 30_000;

function large() {
  const big = largeBody(LARGE_WORDS);
  return epub({
    id: 'e2e-es-large',
    title: 'El libro largo',
    author: 'Prueba E2E',
    lang: 'es',
    sections: [
      { file: 'intro.xhtml', title: 'Introducción', body: `<h2>Introducción</h2>\n${paragraphs(SPANISH_CHAPTER_ONE.slice(0, 2))}` },
      { file: 'big.xhtml', title: 'La parte larga', body: `<h2 id="larga">La parte larga</h2>\n${big.html}` },
    ],
    toc: [
      { label: 'Introducción', href: 'intro.xhtml' },
      { label: 'La parte larga', href: 'big.xhtml' },
    ],
  });
}

// ─── Chapters ────────────────────────────────────────────────────────

/** Paragraphs per chapter: long and short in turn, a short one shorter than a phone's screen. */
const CHAPTER_LENGTHS = [9, 1, 6, 2, 8, 1];

function chapters() {
  const source = [...SPANISH_CHAPTER_ONE, ...SPANISH_CHAPTER_TWO, ...SPANISH_CHAPTER_THREE];
  const sections = CHAPTER_LENGTHS.map((length, i) => ({
    file: `c${i + 1}.xhtml`,
    title: `Capítulo ${i + 1}`,
    body: `<h2>Capítulo ${i + 1}</h2>\n${paragraphs(Array.from({ length }, (_, j) => source[(i * 3 + j) % source.length]))}`,
  }));
  return epub({
    id: 'e2e-es-chapters',
    title: 'Seis capítulos',
    author: 'Prueba E2E',
    lang: 'es',
    sections,
    toc: sections.map((s) => ({ label: s.title, href: s.file })),
  });
}

/**
 * A messy download (story O2): its title is its file's name, its label says English, and its text, in Spanish,
 * comes after a title page, a copyright page and a list of contents.
 */
function messy() {
  return epub({
    id: 'e2e-es-messy',
    title: 'el_reloj_de_la_montana',
    author: 'Prueba E2E',
    lang: 'en',
    sections: [
      { file: 'title.xhtml', title: 'Portada', body: '<h1>El reloj de la montaña</h1>\n<p>NOVELA</p>\n<p>MADRID. 1911.</p>' },
      {
        file: 'rights.xhtml',
        title: 'Derechos',
        body: '<p>© 1911 Editorial de Prueba. Todos los derechos reservados.</p>\n<p>Impreso en Madrid.</p>',
      },
      { file: 'c1.xhtml', title: 'Capítulo I', body: `<h2 id="cap1">CAPÍTULO I.</h2>\n${paragraphs(SPANISH_CHAPTER_ONE)}` },
      { file: 'c2.xhtml', title: 'Capítulo II', body: `<h2 id="cap2">CAPÍTULO II.</h2>\n${paragraphs(SPANISH_CHAPTER_TWO)}` },
    ],
    toc: [
      { label: 'Capítulo I', href: 'c1.xhtml' },
      { label: 'Capítulo II', href: 'c2.xhtml' },
    ],
  });
}

/** A book from a shop, its text locked by Adobe's lock (story O4): its rights file says so. */
function locked() {
  return epub({
    id: 'e2e-locked',
    title: 'Un libro cerrado',
    author: 'Prueba E2E',
    lang: 'es',
    sections: [{ file: 'c1.xhtml', title: 'Capítulo I', body: paragraphs(SPANISH_CHAPTER_ONE) }],
    toc: [{ label: 'Capítulo I', href: 'c1.xhtml' }],
    extra: [['META-INF/rights.xml', '<?xml version="1.0"?><rights xmlns="http://ns.adobe.com/adept"/>']],
  });
}

/** A book of scanned pages (story O4): pictures and no text. */
function pictures() {
  const page = (n) => `<div><img src="p${n}.png" alt=""/></div>`;
  return epub({
    id: 'e2e-pictures',
    title: 'Escaneado',
    author: 'Prueba E2E',
    lang: 'es',
    sections: [
      { file: 'p1.xhtml', title: '1', body: [1, 2, 3].map(page).join('\n') },
      { file: 'p2.xhtml', title: '2', body: [4, 5].map(page).join('\n') },
    ],
    toc: [{ label: '1', href: 'p1.xhtml' }],
  });
}

/**
 * A small real PDF, as a word processor makes one: each line placed on its page in Helvetica, a running head and a page
 * number on every page, a word broken by a hyphen at a line's end, and two chapters set larger. `pages` are lists of
 * lines; a line starting "# " is a chapter's heading. A page with no lines has no text, like a scan.
 */
export function pdf(title, pages, { password = false } = {}) {
  // Helvetica in the Windows code page: Spanish letters as octal escapes.
  const winAnsi = (text) => [...text].map((c) => (c.charCodeAt(0) < 128 ? c.replace(/[()\\]/, '\\$&') : `\\${c.charCodeAt(0).toString(8)}`)).join('');
  const objects = [];
  const add = (body) => objects.push(body) && objects.length;
  const catalog = add('');
  const pagesId = add('');
  const font = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const kids = pages.map((lines, n) => {
    const shown = lines.length ? [`BT /F1 8 Tf 180 800 Td (${winAnsi(title)}) Tj ET`, `BT /F1 8 Tf 290 40 Td (${n + 1}) Tj ET`] : [];
    let y = 760;
    for (const line of lines) {
      const heading = line.startsWith('# ');
      shown.push(`BT /F1 ${heading ? 20 : 11} Tf 72 ${y} Td (${winAnsi(heading ? line.slice(2) : line)}) Tj ET`);
      y -= heading ? 36 : 15;
    }
    const stream = shown.join('\n');
    const content = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    return add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${font} 0 R >> >> /Contents ${content} 0 R >>`);
  });
  objects[catalog - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;
  let out = '%PDF-1.4\n';
  const offsets = objects.map((body, i) => {
    const at = out.length;
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return at;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  // Locked with a password: a standard security dictionary whose user key no empty password matches.
  const locked = password ? ` /Encrypt << /Filter /Standard /V 1 /R 2 /O <${'4f'.repeat(32)}> /U <${'55'.repeat(32)}> /P -44 >> /ID [<${'00'.repeat(16)}> <${'00'.repeat(16)}>]` : '';
  out += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R${locked} >>\nstartxref\n${xref}\n%%EOF\n`;
  return Uint8Array.from(out, (c) => c.charCodeAt(0));
}

const PDF = pdf('La casa del río', [
  [
    '# Capítulo uno',
    'Marta vivía en una casa junto al río. Cada mañana',
    'abría la ventana y miraba el agua, que corría tran-',
    'quila entre las piedras.',
    '',
    'Su hermano Pablo se levantaba tarde y desayunaba pan.',
  ],
  ['Por la tarde los dos caminaban hasta el pueblo y', 'compraban fruta en el mercado.', '# Capítulo dos', 'Un día llegó una carta de su tía de Madrid.'],
]);

/** The same PDF, locked with a password by its owner. */
const PASSWORD_PDF = pdf('La casa del río', [['Marta vivía en una casa junto al río.']], { password: true });

/** The same PDF cut short, as when a download stops early: its first part only, with no list of where things are. */
const DAMAGED_PDF = PDF.slice(0, Math.floor(PDF.length * 0.3));

/** A PDF of scanned pages: no text at all, only pictures (here, nothing). */
const SCANNED_PDF = pdf('Escaneado', [[], [], []]);

/** The first bytes of a Kindle file that a shop has locked: the encryption field of its first record is set. */
function kindle() {
  const bytes = new Uint8Array(1024);
  bytes.set(new TextEncoder().encode('La_casa_del_rio'), 0);
  bytes.set(new TextEncoder().encode('BOOKMOBI'), 60);
  const view = new DataView(bytes.buffer);
  view.setUint16(76, 1);
  view.setUint32(78, 96);
  view.setUint16(96 + 12, 2);
  return bytes;
}

/** Write the books into dir; returns their paths. */
/** German with a verb whose particle stands apart (RC4: fängt … an is anfangen) and a preposition with its noun (wartet auf den Bus). */
function german() {
  return epub({
    id: 'e2e-de-0001',
    title: 'Der erste Tag',
    author: 'Test E2E',
    lang: 'de',
    sections: [
      {
        file: 'c1.xhtml',
        title: 'Kapitel eins',
        body: `<h2 id="k1">Kapitel eins</h2>\n${paragraphs(['Die Schule fängt morgen an. Lena wartet auf den Bus.'])}`,
      },
    ],
    toc: [{ label: 'Kapitel eins', href: 'c1.xhtml' }],
  });
}

/**
 * A book of one short chapter: Russian and Polish, each with an adjective whose table is a wide grid (story CH8: four
 * and three gender columns), and Norwegian, with a strong verb, a weak verb and a noun in its definite form.
 */
function oneChapterBook(lang, title, text, layout = {}) {
  return epub({
    ...layout,
    id: `e2e-${lang}-0001`,
    title,
    author: 'Test E2E',
    lang,
    sections: [{ file: 'c1.xhtml', title, body: `<h2 id="k1">${title}</h2>\n${paragraphs([text])}` }],
    toc: [{ label: title, href: 'c1.xhtml' }],
  });
}

/** A chapter tall enough to scroll, with one paragraph for each kind of card (lib/card-kinds.mjs names the words). */
function cardKinds() {
  const between = 'El viejo reloj del pasillo sonaba despacio mientras afuera caía una lluvia fina, y nadie en la calle parecía tener prisa por volver.';
  const kinds = [
    'Aquella noche la mujer del sombrero verde hablaba con su vecino junto a la ventana, y los dos reían como si se conocieran desde niños.',
    'Harry miraba el jardín a través del cristal empañado de la cocina, donde su prima cortaba el pan para la cena de todos los invitados.',
    'El chico seguía tratando de pasar la llave por debajo de la puerta cerrada, aunque sus manos temblaban de frío y de cansancio.',
    'Abuelita, he vuelto a perder mi sapo en el tren, dijo el niño con la voz muy baja, y todos los pasajeros miraron bajo los asientos.',
    'Entonces habló Rubeus Hagrid con una sonrisa enorme, y los perros del corral dejaron de ladrar durante un momento muy largo.',
    'Sobre la mesa grande había tres platos azules, una jarra de agua fresca y un ramo de flores que alguien había dejado allí.',
  ];
  return epub({
    id: 'e2e-card-kinds-0001',
    title: 'Las tarjetas',
    author: 'Test E2E',
    lang: 'es',
    sections: [{ file: 'c1.xhtml', title: 'Capítulo uno', body: `<h2 id="k1">Capítulo uno</h2>\n${paragraphs([between, between, between, ...kinds.flatMap((text) => [text, between, between]), between, between, between, between])}` }],
    toc: [{ label: 'Capítulo uno', href: 'c1.xhtml' }],
  });
}

export function writeBooks(dir) {
  mkdirSync(dir, { recursive: true });
  const books = {
    spanish: spanish(),
    spanishRevised: spanishRevised(),
    names: names(),
    arabic: arabic(),
    arabicPlain: arabicPlain(),
    arabicVowelled: arabicVowelled(),
    japanese: japanese(),
    japaneseChapters: japaneseInTwoChapters('e2e-ja-0002', [...JAPANESE, ...JAPANESE]),
    japaneseShort: japaneseInTwoChapters('e2e-ja-0003', JAPANESE.slice(0, 1)),
    chinese: chinese(),
    chineseVertical: chineseVertical(),
    chineseFront: chineseFront(),
    large: large(),
    chapters: chapters(),
    messy: messy(),
    locked: locked(),
    pictures: pictures(),
    german: german(),
    // A long compound as the chapter's first word, named first when the chapter is marked Known (design check, 17 Dec:
    // the message line's word may not run under "See N").
    germanLongWord: oneChapterBook('de', 'Geschwindigkeitsbegrenzung', 'Geschwindigkeitsbegrenzung gilt hier nicht. Der Mann fährt schnell nach Hause.'),
    // A word wider than the list of Vocabulary on a laptop.
    germanLongestWord: oneChapterBook('de', 'Kapitel eins', 'Der Donaudampfschifffahrtsgesellschaftskapitänsmützenabzeichen glänzt. Der Mann fährt schnell nach Hause.'),
    // Two forms of one verb, "is" and "are".
    englishIsAndAre: oneChapterBook('en', 'Chapter one', 'The old house is empty. The tall trees are green. Nobody is there.'),
    // The same two after sixty other words: past the twelve that are looked up ahead each time the page is still.
    englishIsAndAreLate: oneChapterBook('en', 'Chapter one', 'When spring came early that year, every farmer near our little village went out before sunrise with new tools. Some carried seeds, others brought wooden fences, ropes, buckets, ladders or heavy stones. Children helped until lunch, then ran home through muddy fields while their dogs barked at birds, rabbits, passing carts and strangers. Later someone baked bread, cooked soup, washed plates, told stories and sang songs about rivers. The old house is empty. The tall trees are green.'),
    russian: oneChapterBook('ru', 'Глава первая', 'Большой дом стоит у реки. Я говорю с другом.'),
    // A form of птах "bird" that is a rarer noun of its own too, also "bird" (Ane, 28 Dec 2026).
    ukrainianBird: oneChapterBook('uk', 'Розділ перший', 'Вони вирішили зліпити птаха з воску. Хлопчики винесли того птаха на гору. На світанку птах злетів у небо.'),
    // Finished verbs: випила of пити, сховався of ховати with -ся, взяла of брати.
    ukrainianFinished: oneChapterBook('uk', 'Дощ', 'Бабуся варить чай, а кіт хоче пити. Оля випила молоко. Почався дощ, і кіт сховався під стіл. Увечері бабуся взяла книжку.'),
    // A finished verb that is hardly used without się: rozejrzał się, of rozglądać się.
    polishFinished: oneChapterBook('pl', 'Rozdział pierwszy', 'Anna rozejrzała się po domu.'),
    // Ane, 30 Dec: свої, a form of свій with a definition of HiLight's own.
    ukrainianOwn: oneChapterBook('uk', 'Розділ перший', 'Люди калічили свої босі ноги об уламки скла. Вони мили свої руки.'),
    // Forms of one pronoun, я "I".
    germanMe: oneChapterBook('de', 'Erstes Kapitel', 'Ich warte im Garten. Mein Bruder sieht mich nicht. Er hört mich auch nicht.'),
    russianMe: oneChapterBook('ru', 'Глава первая', 'Мама любит меня. Она дала мне книгу. Папа видит меня.'),
    // A verb the table of forms lists under its partner, zaśpiewać, which its own page does not name.
    polishSinging: oneChapterBook('pl', 'Rozdział pierwszy', 'Anna lubi śpiewać. Jej brat nie chce śpiewać w domu.'),
    polish: oneChapterBook('pl', 'Rozdział pierwszy', 'Duża kobieta robi obiad w domu.'),
    spanishGoes: oneChapterBook('es', 'Capítulo uno', 'Los niños van a la escuela. La niña iba con ellos. Vino tarde a casa y bebió un vaso de vino. Quería pegar la foto. El papel quedó pegado al libro. Tío Vernon rió entre dientes.'),
    spanishIdiom: oneChapterBook('es', 'Capítulo uno', 'Marta bajó la cabeza y salió del cuarto. El caballo tiene una cabeza muy grande.'),
    spanishAguanta: oneChapterBook('es', 'Capítulo uno', 'Podemos llamar a Marge. No seas tonto, ella no aguanta al chico.'),
    // The same word with a long definition deep in a long paragraph, so that a test can bring it to the screen's foot.
    spanishAguantaDeep: oneChapterBook('es', 'Capítulo uno', `${'La casa era pequeña y la tarde era larga. '.repeat(60)}No seas tonto, ella no aguanta al chico. ${'La casa era pequeña y la tarde era larga. '.repeat(60)}`),
    // Ane, 12 Dec: a gerund and a plural the table also lists as rare words of their own, a verb with two pronouns
    // joined, and an expression that starts with a joined word. 13 Dec: an adjective's feminine that the table also lists
    // as a rare noun of its own (redonda, a whole note).
    spanishSaturday: oneChapterBook('es', 'Capítulo uno', 'Tenía que examinar las piedras. Estaba examinando piedras. Buscó un alfiler. Le ponía alfileres. Quiso devolver la carta, devolviéndosela a Harry. Al principio fueron rápidamente. El plato es redondo. Era un chico de cara redonda. Tenía la cara redonda y una mesa redonda.'),
    // A spelling whose usual word is a verb, used as a noun (Ane, 10 Dec: "una mata", a shrub, went to matar).
    spanishMata: oneChapterBook('es', 'Capítulo uno', 'Bajo una mata de pelo negro dormía el gato. No quería matar a nadie.'),
    // A form of two dictionary forms: baja is the adjective bajo here, and a form of bajar elsewhere (Ane, 10 Dec).
    // A plural noun whose page names a rare adjective first (Ane, 10 Dec: "las rocas" read as roco, "old").
    spanishRocas: oneChapterBook('es', 'Capítulo uno', '¿Por qué el mar chocaría con tanta fuerza contra las rocas? Nadie lo sabía.'),
    // A plural noun that is also a verb's participle (Ane, 10 Dec: "los pedidos" practised as pedir).
    spanishPedidos: oneChapterBook('es', 'Capítulo uno', 'No pensó más que en los pedidos de taladros. Luego se fue a casa.'),
    // Every kind of card a word or a phrase can open, each in a paragraph of its own with text above and below (card-rules.e2e.mjs).
    cardKinds: cardKinds(),
    // A name the book left without a full stop after it (Ane, 13 Dec: ignoring Ginny ignored "Ahora" too).
    spanishGinny: oneChapterBook('es', 'Capítulo uno', '—No tienes edad suficiente, Ginny Ahora estáte quieta. Muy bien, Percy, tú primero.'),
    // A common noun with a capital inside a title (Ane, 10 Dec: "Terrenos de Hogwarts" showed only "a name?").
    spanishTerrenos: oneChapterBook('es', 'Capítulo uno', 'Soy Rubeus Hagrid, Guardián de las Llaves y Terrenos de Hogwarts. Me alegro de verte.'),
    // A plural noun the table listed first as a rare adjective's form (Ane, 10 Dec: "botas" read as boto, "blunt").
    // A saved phrase met again with a word joined from two (Ane, 10 Dec: "por debajo del metro" and the saved "por debajo de").
    spanishDebajoDel: oneChapterBook('es', 'Capítulo uno', 'Gringotts está a cientos de kilómetros por debajo de Londres. Muy por debajo del metro hay dragones.'),
    spanishBotas: oneChapterBook('es', 'Capítulo uno', 'Llevaba una capa color púrpura y botas con tacón alto y hebillas. Nadie lo sabía.'),
    spanishBaja: oneChapterBook('es', 'Capítulo uno', 'Una voz baja y sibilante decía algo. Quería bajar del tren.'),
    // A word read inside a fixed expression (Ane, 10 Dec: "través" alone is "bend, turn").
    spanishTraves: oneChapterBook('es', 'Capítulo uno', 'Lo sé, murmuró Harry a través del vidrio. La serpiente lo miraba.'),
    spanishUnder: oneChapterBook('es', 'Capítulo uno', 'El gato duerme debajo de la mesa.'),
    // Grammar patterns (Ane, 12 Dec): 〜なければならない and 要……了 are one phrase each, in any form, around any verb.
    japanesePattern: oneChapterBook('ja', '第一章', '明日は早く行かなければならない。今日も勉強しなければなりませんでした。'),
    japaneseParticles: oneChapterBook('ja', '第一章', '本を読むのが好き！昨日は友達と公園に行ったから、とても楽しかった。'),
    chinesePattern: oneChapterBook('zh', '第一章', '天要下雨了。我们快要走了。'),
    // A pattern around a whole clause (Ane, 17 Dec: 趁……的時候, whose panel listed every word inside it).
    chineseChen: oneChapterBook('zh', '第一章', '兔子對火說：「趁河馬從水裡出來吃草的時候，你就去燒他的草地！」火答應了。'),
    // A long pattern, low on the page (Ane, 17 Dec: 趁……的時候 hidden under its panel, its words' rows run together).
    // A pattern with a word in its gap (Ane, 17 Dec: Next word jumped from 一邊……一邊 past 閒逛).
    chineseBothWhile: oneChapterBook('zh', '第一章', `${'有一天，兔子在河邊散步。河馬也在那兒，一邊閒逛，一邊找些美味的野草來吃。'.repeat(2)}`),
    chineseWhile: oneChapterBook('zh', '第一章', `${'河馬趕緊給兔子道歉：「真不好意思，我的朋友！我沒看見你！請原諒我！」兔子哪裡會聽河馬的解釋，他氣極了，朝著河馬大吼。'.repeat(3)}兔子找到了火，他對火說：「趁河馬從水裡出來吃草的時候，你把草燒了。」${'火聽了兔子的話，就把河邊的草都燒了。'.repeat(8)}`),
    // A Taiwan variant spelling the dictionary files under another (閒逛, filed as 閑逛): saved as printed since 17 Dec (pat-6).
    chineseStroll: oneChapterBook('zh', '第一章', '河馬在河邊閒逛，兔子在草地上吃草。'.repeat(4)),
    // A grammar pattern around a word with a definition of its own (Ane, 13 Dec: tratando de mantener).
    spanishTratarDe: oneChapterBook('es', 'Capítulo uno', 'Seguía tratando de pasar la tarde aquí. Luego se fue a casa.'),
    // Patterns marked and left without a highlight (Ane, 25 Dec): "fue" is ser or ir; 講給 and 給……聽 share a word.
    spanishFueVolando: oneChapterBook('es', 'Capítulo uno', 'El pájaro fue volando a su casa. Luego durmió.'),
    // Ane's own case, the same day: "olisin voinut" and "voinut suunnitella" share a word.
    finnishVoinut: oneChapterBook('fi', 'Luku yksi', 'Jos olisin nuorempi, olisin voinut suunnitella tulevaisuuden. Sitten hän lähti kotiin.'),
    chineseSharedWord: oneChapterBook('zh', '第一章', '媽媽，你講給誰聽？我講給自己聽。'),
    koreanWant: oneChapterBook('ko', '제1장', '나는 집에 가고 싶다. 너도 학교에 가고 싶었다.'),
    japanesePatternVertical: oneChapterBook('ja', '第一章', '明日は早く行かなければならない。今日も勉強しなければなりませんでした。', { spineDir: 'rtl', css: 'html { writing-mode: vertical-rl; -epub-writing-mode: vertical-rl; }' }),
    // A pattern in a compound tense, picked by hand, and one met by its other verb (Ane, 13 Dec, Harry Potter).
    spanishVolverA: oneChapterBook('es', 'Capítulo uno', 'Abuelita, he vuelto a perder mi sapo. Luego comenzó a pasar la tarde aquí.'),
    // A pattern met three times, to be marked and opened again (Ane, 26 Dec), low enough on a laptop's page for its card to grow upwards.
    spanishVolvioA: oneChapterBook('es', 'Capítulo uno', 'La casa era grande y el jardín estaba lleno de flores. '.repeat(24) + 'Marta volvió a leer la carta. Nadie volvió a hablar del viaje. Al final su hermana volvió a cantar en la cocina.'),
    spanishBajoPasar: oneChapterBook('es', 'Capítulo uno', 'Bajo la mesa duerme el gato. Quiero pasar la tarde aquí.'),
    spanishDecir: oneChapterBook('es', 'Capítulo uno', 'No sé qué decir. Es un decir.'),
    // A word at a sentence's end, for its gap and full stop (Ane, 10 Dec: the stop went alone onto the next line).
    spanishPiel: oneChapterBook('es', 'Capítulo uno', 'Dudley permaneció con la nariz apretada contra el vidrio, contemplando el brillo de su piel. Luego se fue a la cocina.'),
    // Four verbs, one of whose definitions lists another's meaning (Ane, 10 Dec: deslizar and "to pass, to hand, to slip").
    spanishDeslizar: oneChapterBook('es', 'Capítulo uno', 'La serpiente se deslizaba ante él sin hacer ruido. Luego Tomás pasaba el pan a su hermana. Después subía la escalera despacio. Por la noche comía sopa caliente.'),
    norwegian: oneChapterBook('nb', 'Kapittel en', 'Gutten gikk til den lille jenta med et brev. Så åpnet han døra og løp ut.'),
    // A compound with no entry of its own, shown as its parts (Ane, 11 Dec: "voks wax + barn child" in one face).
    // Forms the old tables missed (12 Dec): a second spelling (sengen, not senga), a past tense with two spellings (lagde),
    // a compound with no row of its own (eselbarnet) and a genitive (bestemors).
    norwegianForms: oneChapterBook('nb', 'Kapittel en', 'Bestemors seng sto ved vinduet. Sengen var gammel. Eselbarnet lagde mat til alle, og så dro det hjem.'),
    // A book in the spelling of before 1938 (12 Dec): gik, efter, Gaden, Hvad, kjøbte, paa, Øieblik.
    norwegianOlder: oneChapterBook('nb', 'Første Kapitel', 'Han gik efter hende ned ad Gaden. Hvad vilde hun? Hun kjøbte Brød og saa paa ham et Øieblik.'),
    // A Nynorsk passage (12 Dec): gjekk (gå), kjem (komme), ikkje, eg.
    norwegianNynorsk: oneChapterBook('nb', 'Kapittel ein', 'Eg gjekk heim i går. Ho kjem ikkje før i morgon, og eg veit ikkje korleis det gjekk med henne.'),
    norwegianCompound: oneChapterBook('nb', 'Voksbarnet', 'Det var en gang en lykkelig familie. Voksbarnet hjalp foreldrene sine hjemme.'),
    // Compounds joined by a linking s whose head could also start with s (12 Dec): landsveien is land + vei, not land + svei.
    // Norwegian forms and an expression for Practice (12 Dec, story N6): a past tense, a definite plural, a comparative, a compound.
    norwegianPractice: oneChapterBook('nb', 'Kapittel 1', 'Han gikk hjem etter skolen. Husene i gata var gamle. Huset vårt var større enn de andre. Barna lekte ute hele dagen. Vi kjørte langs landsveien. De gikk seg vill i skogen.'),
    norwegianNounOrVerb: oneChapterBook('nb', 'Kapittel 1', 'Regjeringen frykter krig. Folket levde lenge i frykt.'),
    norwegianLinkingS: oneChapterBook('nb', 'Kapittel 1', 'Vi gikk langs landsveien hele dagen. Arbeidslaget sto ved steinen.'),
  };
  const others = { pdf: ['la-casa-del-rio.pdf', PDF], passwordPdf: ['con-clave.pdf', PASSWORD_PDF], damagedPdf: ['cortado.pdf', DAMAGED_PDF], scannedPdf: ['escaneado.pdf', SCANNED_PDF], kindle: ['La casa del rio.azw3', kindle()] };
  const paths = {};
  for (const [name, bytes] of Object.entries(books)) {
    paths[name] = join(dir, `${name}.epub`);
    writeFileSync(paths[name], bytes);
  }
  for (const [name, [file, bytes]] of Object.entries(others)) {
    paths[name] = join(dir, file);
    writeFileSync(paths[name], bytes);
  }
  return paths;
}
