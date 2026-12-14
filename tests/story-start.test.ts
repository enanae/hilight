/**
 * A book from Project Gutenberg opens on its first full sentence in the
 * book's language, past Gutenberg's English notice, the title pages and any
 * English notes; the pages before it stay in the book (story S2). Any other
 * book opens past its title page, copyright page and contents (story O2).
 */
import { describe, expect, it, vi } from 'vitest';
import { STARTER_BOOKS } from '../src/app/starter-books';
import { openEpub } from '../src/epub/epub';
import { findStoryStart, firstFullSentence, storyStart } from '../src/reader/story-start';
import { textPointAt } from '../src/reader/text-place';
import { blockTexts } from '../src/text/blocks';
import type { Book } from '../src/types';

const { readFileSync } = await vi.importActual<{ readFileSync(path: string): Uint8Array }>('node:fs');

/** How each starter book's own text begins. */
const OPENS_ON: Record<string, string> = {
  'en.epub': 'ONCE upon a time there were four little Rabbits',
  'fr.epub': 'Il y avait une fois un, deux, trois ours',
  'fi.epub': 'Pässi ja porsas, jotka menivät metsään asumaan.',
};

/** The text from offset on in an element made of html, whitespace collapsed. */
function textFrom(html: string, offset: number): string {
  const root = document.createElement('div');
  root.innerHTML = html;
  const point = textPointAt(root, offset)!;
  const range = document.createRange();
  range.setStart(point.node, point.index);
  range.setEndAfter(root.lastChild!);
  return range.toString().replace(/\s+/g, ' ').trim();
}

function at(html: string, language = 'es'): string | null {
  const root = document.createElement('div');
  root.innerHTML = html;
  const offset = firstFullSentence(root, language);
  return offset === null ? null : textFrom(html, offset);
}

const NOTICE = '<section id="pg-header" lang="en"><p>This eBook is for the use of anyone anywhere in the United States and most other parts of the world at no cost.</p></section>';

describe('the first full sentence of a section', () => {
  it('is past Gutenberg’s notice, the title and the imprint', () => {
    expect(at(`${NOTICE}<h1>NIEBLA</h1><p>Madrid. Imprenta de la Viuda.</p><p>Al aparecer Augusto a la puerta de su casa extendió el brazo.</p>`)).toBe(
      'Al aparecer Augusto a la puerta de su casa extendió el brazo.',
    );
  });

  it('is past a list of contents and a transcriber’s note', () => {
    expect(at(`<p>Uno. El perro de la casa.<br>Dos. La niña y el gato.<br>Tres. Un día de lluvia.<br>Cuatro. Fin.</p><div class="tnote"><p>El texto se ha dejado tal como estaba en la edición.</p></div><p>Era un día de lluvia en la ciudad.</p>`)).toBe(
      'Era un día de lluvia en la ciudad.',
    );
  });

  it('is past an English note, also a sentence of the book’s language quoted in one', () => {
    expect(at(`<p>The pupils read the sentence and then the teacher gives the meaning of the new words.</p><p>«Y avait-il un ours de grandeur moyenne?»</p><p>The answers are all given in French, as quickly as the pupils can.</p><p>Il y avait une fois trois ours dans la forêt.</p>`, 'fr')).toBe(
      'Il y avait une fois trois ours dans la forêt.',
    );
  });

  it('may be an English one in an English book', () => {
    expect(at(`<p>The pupils read the sentence and then the teacher gives the meaning.</p>`, 'en')).toBe('The pupils read the sentence and then the teacher gives the meaning.');
  });

  it('starts on the line it starts on, in a book made from plain text', () => {
    expect(at(`<p>W lipcu ojciec mój wyjeżdżał do wód i zostawiał mnie z matką i</p>\n<p>starszym bratem na pastwę białych od żaru dni letnich.</p>`, 'pl')).toBe(
      'W lipcu ojciec mój wyjeżdżał do wód i zostawiał mnie z matką i starszym bratem na pastwę białych od żaru dni letnich.',
    );
  });

  it('starts where it starts in a long block broken into lines', () => {
    expect(at(`<div><h3>A MÃE</h3><br><br>Estava uma mãe muito afflicta, sentada ao pé do berço do seu filho, com medo que lhe morresse.\n<br><br>N'isto bateram á porta, e entrou um pobre homem muito velho.</div>`, 'pt')).toBe(
      "Estava uma mãe muito afflicta, sentada ao pé do berço do seu filho, com medo que lhe morresse. N'isto bateram á porta, e entrou um pobre homem muito velho.",
    );
  });

  it('in Chinese or Japanese is ten characters or more', () => {
    expect(at(`<p>吶喊。</p><p>我在年青時候也曾經做過許多夢。</p>`, 'zh')).toBe('我在年青時候也曾經做過許多夢。');
  });

  it('is not there in a section of titles only', () => {
    expect(at(`${NOTICE}<h1>NIEBLA</h1><p>Madrid, 1914.</p>`)).toBeNull();
  });
});

describe('Gutenberg’s notice', () => {
  it('is not part of a section’s text, so its words are not counted or marked', () => {
    const root = document.createElement('div');
    root.innerHTML = `${NOTICE}<p>Hola.</p><section id="pg-footer"><p>Updated editions will replace the previous one.</p></section><p class="pg-boilerplate">Project Gutenberg</p>`;
    expect(blockTexts(root)).toEqual(['Hola.']);
  });
});

describe('a book that is not from Gutenberg', () => {
  const bookOf = (...sections: string[]) => ({ title: 'El reloj', sectionCount: sections.length, section: async (i: number) => ({ html: sections[i] }) }) as unknown as Book;
  const CHAPTER = '<h2>CAPÍTULO I.</h2><p>Era un día de lluvia en la ciudad, y nadie salía de su casa.</p>';

  it('has no story start when its own text comes first: it opens at its beginning', async () => {
    expect(await storyStart(bookOf(CHAPTER, CHAPTER), 'es')).toBeNull();
    expect(await storyStart(bookOf('<p>Era un día de lluvia en la ciudad.</p>'), 'es')).toBeNull();
  });

  it('opens past its title page, copyright page and contents, at the chapter heading (story O2)', async () => {
    const title = '<h1>El reloj</h1><p>Novela</p><p>MADRID. 1911.</p>';
    const copyright = '<p>© 2020 Editorial Ejemplo. Todos los derechos reservados. ISBN 978-0-00-000000-0.</p>';
    const contents = '<nav><ol><li>Capítulo I</li><li>Capítulo II</li></ol></nav>';
    const found = await findStoryStart(bookOf(title, copyright, contents, CHAPTER), 'es');
    expect(found).toMatchObject({ sectionIndex: 3, textOffset: 0, share: 0, label: 'Capítulo I' });
    // Three sections passed over, each said in pages by the slip (book-as-read.ts, skippedPages).
    expect(found?.skippedChars).toHaveLength(3);
  });

  it('opens past front matter in the same section as the text, at the heading over the first sentence', async () => {
    const html = `<h1>El reloj</h1><p>© 2020 Editorial Ejemplo. Todos los derechos reservados.</p>${CHAPTER}`;
    const found = await findStoryStart(bookOf(html), 'es');
    expect(textFrom(html, found!.textOffset)).toMatch(/^CAPÍTULO I\.\s*Era un día/);
    expect(found!.label).toBe('Capítulo I');
  });

  it('takes a page of a story for children, a sentence or two, for text', async () => {
    expect(await storyStart(bookOf('<h1>Jeg liker å lese</h1><p>Jeg liker å lese.</p>'), 'nb')).toBeNull();
  });

  it('takes a short sentence in Arabic or Hindi for text, scripts without lowercase letters, also when it ends in ؟ or ।', async () => {
    const title = (name: string) => `<h1>${name}</h1><p>African Storybook</p>`;
    expect(await findStoryStart(bookOf(title('قصص من أفريقيا'), '<h1>النار</h1><p>لِمَنْ سَأقْرَأُ الْيَوْمَ؟</p>'), 'ar')).toMatchObject({ sectionIndex: 1, textOffset: 0 });
    expect(await findStoryStart(bookOf(title('अफ़्रीका की कहानियाँ'), '<h1>आग</h1><p>देखो, आग है।</p>'), 'hi')).toMatchObject({ sectionIndex: 1, textOffset: 0 });
  });

  it('such as the Korean starter book, which opens past its title page at the easiest story', async () => {
    const book = await openEpub(new Uint8Array(readFileSync('public/starters/ko.epub')).buffer);
    expect(await findStoryStart(book, 'ko')).toMatchObject({ sectionIndex: 1, textOffset: 0, label: '나는 책 읽기를 좋아해요!' });
  });

  it('such as the old Korean tales kept for the tests, which open past their title page at the first tale', async () => {
    const book = await openEpub(new Uint8Array(readFileSync('tests/fixtures/bang-jeonghwan.epub')).buffer);
    expect(await findStoryStart(book, 'ko')).toMatchObject({ sectionIndex: 1, textOffset: 0, label: '금도끼' });
    expect(book.toc.map((item) => item.label).slice(0, 3)).toEqual(['방정환 동화', '금도끼', '호랑이 형님']);
  });

  it('such as the Norwegian starter book, which opens past its title page at the easiest story', async () => {
    const book = await openEpub(new Uint8Array(readFileSync('public/starters/nb.epub')).buffer);
    expect(await findStoryStart(book, 'nb')).toMatchObject({ sectionIndex: 1, textOffset: 0, label: 'Jeg liker å lese' });
    expect(book.toc.map((item) => item.label).slice(0, 3)).toEqual(['Fortellinger fra Global Storybooks', 'Jeg liker å lese', 'Å telle dyr']);
  });

  it.each([
    ['sv', 'Jag gillar att läsa!', 'Att räkna djur'],
    ['de', 'Ich lese gerne!', 'Tiere zählen'],
    ['es', '¡Me gusta leer!', 'Contando animales'],
    ['da', 'Jeg kan lide at læse!', 'At tælle dyr'],
    ['it', 'Mi piace leggere!', 'Contando gli animali'],
    ['pl', 'Lubię czytać!', 'Liczymy zwierzęta'],
    ['nl', 'Ik hou van lezen!', 'Dieren tellen'],
    ['pt', 'Eu gosto de ler', 'Contando os animais'],
    ['ar', 'أُحِبُّ أَنْ أَقْرَأَ!', 'لِنَعُدَّ الحَيَوَانَاتِ'],
    ['ru', 'Я люблю читать!', 'Считаем животных'],
    ['hi', 'मुझे पढ़ना पसंद है!', 'जानवरों की गिनती'],
    ['vi', 'Tôi thích đọc!', 'Đếm thú'],
    ['tr', 'Okumayı seviyorum!', 'Hayvan sayımı'],
  ])('such as the %s starter book from Global Storybooks, which opens past its title page at the easiest story', async (language, first, second) => {
    const book = await openEpub(new Uint8Array(readFileSync(`public/starters/${language}.epub`)).buffer);
    // The Arabic and Hindi stories write some marks in another order than the titles here, as the sites do: compared as the app compares words.
    const nfc = (text: string | null | undefined) => text?.normalize('NFC');
    const found = await findStoryStart(book, language);
    expect(found).toMatchObject({ sectionIndex: 1, textOffset: 0 });
    expect(nfc(found!.label)).toBe(nfc(first));
    expect(book.toc.map((item) => nfc(item.label)).slice(1, 3)).toEqual([nfc(first), nfc(second)]);
  });

  it('such as the Chinese starter book, the same stories in Traditional characters as written in Taiwan', async () => {
    const book = await openEpub(new Uint8Array(readFileSync('public/starters/zh.epub')).buffer);
    expect(await findStoryStart(book, 'zh')).toMatchObject({ sectionIndex: 1, textOffset: 0, label: '我喜歡看書' });
    expect(book.toc.map((item) => item.label).slice(0, 3)).toEqual(['非洲故事集', '我喜歡看書', '數數動物']);
  });
});

describe('each starter book from Gutenberg', () => {
  it('a Gutenberg classic opens on its own first sentence (羅生門, kept for the tests)', async () => {
    const book = await openEpub(new Uint8Array(readFileSync('tests/fixtures/rashomon.epub')).buffer);
    const start = await storyStart(book, 'ja');
    const text = textFrom((await book.section(start!.sectionIndex)).html, start!.textOffset);
    expect(text.startsWith('或日の暮方の事である。')).toBe(true);
  }, 20_000);

  it.each(STARTER_BOOKS.filter((book) => book.file in OPENS_ON).map((book) => [book.file, book] as const))('%s opens on its own first sentence', async (file, starter) => {
    const book = await openEpub(new Uint8Array(readFileSync(`public/starters/${file}`)).buffer);
    const start = await storyStart(book, starter.language);
    expect(start).not.toBeNull();
    const text = textFrom((await book.section(start!.sectionIndex)).html, start!.textOffset);
    expect(text.startsWith(OPENS_ON[file]!)).toBe(true);
    // A whole book is read: slow on a busy machine.
  }, 20_000);
});
