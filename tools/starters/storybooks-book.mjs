/**
 * Builds a starter book from Global Storybooks for one of the languages whose
 * Gutenberg starters were in the spelling of their time or badly made, or that
 * had no starter at all (Arabic, Hindi, Russian, Turkish, Ukrainian, Vietnamese; checked
 * December 2026): the graded African Storybook stories in that language,
 * easiest first, as norwegian-book.mjs does for Norwegian. Only the stories
 * under a CC BY licence are taken, and the last page credits each story's
 * writer, translator, source and licence in the book's own language, so that
 * no English words are read as unknown ones. The pictures are left out.
 *
 * Usage: node tools/starters/storybooks-book.mjs <language> <folder of fetched pages>
 * Each story is its web page, saved as <id>.html from the language's site
 * (SITES below); the stories are put in the order of the site's list, by level.
 * The list itself is <folder>/index.html, saved from <site>.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { escape, page, writeEpub } from './epub.mjs';
import { readStory } from './norwegian-book.mjs';

const ROOT = 'https://global-asp.github.io/';

/**
 * What each book says in its own language. `folkTales` names the origin of the three folk tales,
 * which have no writer; `credit(story, origin)` is one line of the last page. `author` is the
 * title page's name for African Storybook, where the book's script is not the Latin alphabet.
 */
export const LANGUAGES = {
  ar: {
    site: 'storybooks-arabic/stories/ar/',
    // In Arabic, like the rest of the book, so that no English words are read as unknown Arabic ones.
    title: 'قصص من أفريقيا',
    author: 'كتب القصص الأفريقية',
    contents: 'المحتويات',
    level: 'المستوى',
    about: 'عن هذا الكتاب',
    written: (name) => `كتبها ${name}`,
    folkTales: ['حكاية شعبية من الزولو', 'حكاية شعبية من الجنوب الأفريقي', 'حكاية شعبية من غانا'],
    credit: (s, origin) => `${origin}، ترجمها ${s.translator}. المصدر: ${s.source}. الرخصة: ${s.licence} (${s.licenceUrl}).`,
    intro: (site) => [
      `القصص من African Storybook (https://africanstorybook.org/)، وقد تُرجمت إلى العربية لـ Global Storybooks (${site}). هنا النص وحده، من دون الصور.`,
      'لكل قصة رخصة من رخص المشاع الإبداعي (Creative Commons) تسمح لأي شخص بأن يشاركها ويغيّرها، ما دام يذكر من كتبها ومن ترجمها.',
    ],
  },
  hi: {
    site: 'storybooks-danmark/stories/hi/',
    // In Hindi, like the rest of the book, so that no English words are read as unknown Hindi ones.
    title: 'अफ़्रीका की कहानियाँ',
    author: 'अफ़्रीकी कहानी पुस्तक',
    contents: 'विषय-सूची',
    level: 'स्तर',
    about: 'इस किताब के बारे में',
    written: (name) => `लेखक: ${name}`,
    folkTales: ['ज़ुलु लोककथा', 'दक्षिणी अफ़्रीका की लोककथा', 'घाना की लोककथा'],
    credit: (s, origin) => `${origin}, अनुवाद: ${s.translator}। स्रोत: ${s.source}। लाइसेंस: ${s.licence} (${s.licenceUrl})।`,
    intro: (site) => [
      `ये कहानियाँ African Storybook (https://africanstorybook.org/) से ली गई हैं और Global Storybooks (${site}) के लिए हिंदी में अनुवाद की गई हैं। यहाँ केवल पाठ है, चित्र नहीं।`,
      'हर कहानी का एक Creative Commons लाइसेंस है, जिससे कोई भी उसे साझा कर सकता है और बदल सकता है, बशर्ते वह उन लोगों के नाम दे जिन्होंने उसे लिखा और अनुवाद किया।',
    ],
  },
  ru: {
    site: 'storybooks-danmark/stories/ru/',
    // In Russian, like the rest of the book, so that no English words are read as unknown Russian ones.
    title: 'Истории из Африки',
    author: 'Африканская книга историй',
    contents: 'Содержание',
    level: 'Уровень',
    about: 'Об этой книге',
    written: (name) => `Автор: ${name}`,
    folkTales: ['Народная сказка зулусов', 'Народная сказка юга Африки', 'Народная сказка Ганы'],
    credit: (s, origin) => `${origin}, перевод: ${s.translator}. Источник: ${s.source}. Лицензия: ${s.licence} (${s.licenceUrl}).`,
    intro: (site) => [
      `Эти истории взяты из African Storybook (https://africanstorybook.org/) и переведены на русский язык для Global Storybooks (${site}). Здесь только текст, без картинок.`,
      'У каждой истории есть лицензия Creative Commons: любой может делиться ею и изменять её, если называет тех, кто её написал и перевёл.',
    ],
  },
  uk: {
    site: 'storybooks-uk/stories/uk/',
    // In Ukrainian, like the rest of the book, so that no English words are read as unknown Ukrainian ones.
    title: 'Історії з Африки',
    author: 'Африканська книга історій',
    contents: 'Зміст',
    level: 'Рівень',
    about: 'Про цю книгу',
    written: (name) => `Автор: ${name}`,
    folkTales: ['Народна казка зулусів', 'Народна казка півдня Африки', 'Народна казка Гани'],
    credit: (s, origin) => `${origin}, переклад: ${s.translator}. Джерело: ${s.source}. Ліцензія: ${s.licence} (${s.licenceUrl}).`,
    intro: (site) => [
      `Ці історії взято з African Storybook (https://africanstorybook.org/) і перекладено українською мовою для Global Storybooks (${site}). Тут лише текст, без малюнків.`,
      'Кожна історія має ліцензію Creative Commons: будь-хто може ділитися нею і змінювати її, якщо називає тих, хто її написав і переклав.',
    ],
  },
  tr: {
    site: 'storybooks-danmark/stories/tr/',
    title: "Global Storybooks'tan Hikâyeler",
    contents: 'İçindekiler',
    level: 'Seviye',
    about: 'Bu kitap hakkında',
    written: (name) => `Yazan: ${name}`,
    folkTales: ['Bir Zulu halk masalı', "Afrika'nın güneyinden bir halk masalı", "Gana'dan bir halk masalı"],
    credit: (s, origin) => `${origin}, çeviren: ${s.translator}. Kaynak: ${s.source}. Lisans: ${s.licence} (${s.licenceUrl}).`,
    intro: (site) => [
      `Hikâyeler African Storybook'tan (https://africanstorybook.org/) alındı ve Global Storybooks (${site}) için Türkçeye çevrildi. Burada resimler olmadan yalnızca metin var.`,
      'Her hikâyenin bir Creative Commons lisansı var: onu yazanların ve çevirenlerin adı verildiği sürece herkes onu paylaşabilir ve değiştirebilir.',
    ],
  },
  ja: {
    site: 'storybooks-japan/stories/ja/',
    // In Japanese, like the rest of the book, so that no English words are read as unknown Japanese ones.
    title: 'アフリカのお話',
    author: 'アフリカの絵本',
    contents: '目次',
    level: 'レベル',
    about: 'この本について',
    written: (name) => `作者：${name}`,
    folkTales: ['ズールー族の民話', 'アフリカ南部の民話', 'ガーナの民話'],
    credit: (s, origin) => `${origin}、翻訳：${s.translator}。出所：${s.source}。ライセンス：${s.licence}（${s.licenceUrl}）。`,
    intro: (site) => [
      `このお話は African Storybook（https://africanstorybook.org/）のもので、Global Storybooks（${site}）のために日本語に翻訳されました。ここには文章だけがあり、絵はありません。`,
      'どのお話にもクリエイティブ・コモンズのライセンスがあり、書いた人と翻訳した人の名前を示せば、だれでも共有したり変えたりすることができます。',
    ],
  },
  ko: {
    site: 'storybooks-korea/stories/ko/',
    // In Korean, like the rest of the book, so that no English words are read as unknown Korean ones.
    title: '아프리카 이야기',
    author: '아프리카 그림책',
    contents: '차례',
    level: '단계',
    about: '이 책에 대하여',
    written: (name) => `글: ${name}`,
    folkTales: ['줄루족 민담', '남부 아프리카 민담', '가나 민담'],
    credit: (s, origin) => `${origin}, 번역: ${s.translator}. 출처: ${s.source}. 라이선스: ${s.licence} (${s.licenceUrl}).`,
    intro: (site) => [
      `이 이야기들은 African Storybook(https://africanstorybook.org/)의 이야기로, Global Storybooks(${site})를 위해 한국어로 번역되었습니다. 여기에는 그림 없이 글만 있습니다.`,
      '모든 이야기에는 크리에이티브 커먼즈 라이선스가 있어서, 글을 쓴 사람과 번역한 사람을 밝히면 누구나 나누고 고칠 수 있습니다.',
    ],
  },
  vi: {
    site: 'storybooks-danmark/stories/vi/',
    title: 'Truyện từ Global Storybooks',
    contents: 'Mục lục',
    level: 'Cấp độ',
    about: 'Về cuốn sách này',
    written: (name) => `Tác giả: ${name}`,
    folkTales: ['Truyện dân gian của người Zulu', 'Truyện dân gian miền nam châu Phi', 'Truyện dân gian Ghana'],
    credit: (s, origin) => `${origin}, người dịch: ${s.translator}. Nguồn: ${s.source}. Giấy phép: ${s.licence} (${s.licenceUrl}).`,
    intro: (site) => [
      `Các truyện này lấy từ African Storybook (https://africanstorybook.org/) và được dịch sang tiếng Việt cho Global Storybooks (${site}). Ở đây chỉ có phần chữ, không có tranh.`,
      'Mỗi truyện có một giấy phép Creative Commons, cho phép mọi người chia sẻ và thay đổi truyện, miễn là ghi tên những người đã viết và dịch truyện.',
    ],
  },
  da: {
    site: 'storybooks-danmark/stories/da/',
    title: 'Fortællinger fra Global Storybooks',
    contents: 'Indhold',
    level: 'Niveau',
    about: 'Om denne bog',
    written: (name) => `Skrevet af ${name}`,
    folkTales: ['Et folkeeventyr fra zuluerne', 'Et folkeeventyr fra det sydlige Afrika', 'Et folkeeventyr fra Ghana'],
    credit: (s, origin) => `${origin}, oversat af ${s.translator}. Kilde: ${s.source}. Licens: ${s.licence} (${s.licenceUrl}).`,
    intro: (site) => [
      `Fortællingerne kommer fra African Storybook (https://africanstorybook.org/) og er oversat til dansk for Global Storybooks (${site}). Her er kun teksten taget med, uden billederne.`,
      'Hver fortælling har en Creative Commons-licens, som lader alle dele og ændre den, så længe dem, der skrev og oversatte den, bliver nævnt.',
    ],
  },
  de: {
    site: 'storybooks-minnesota/stories/de/',
    title: 'Geschichten von Global Storybooks',
    contents: 'Inhalt',
    level: 'Stufe',
    about: 'Über dieses Buch',
    written: (name) => `Geschrieben von ${name}`,
    folkTales: ['Ein Volksmärchen der Zulu', 'Ein Volksmärchen aus dem südlichen Afrika', 'Ein Volksmärchen aus Ghana'],
    credit: (s, origin) => `${origin}, übersetzt von ${s.translator}. Quelle: ${s.source}. Lizenz: ${s.licence} (${s.licenceUrl}).`,
    intro: (site) => [
      `Die Geschichten kommen von African Storybook (https://africanstorybook.org/) und wurden für Global Storybooks (${site}) ins Deutsche übersetzt. Hier steht nur der Text, ohne die Bilder.`,
      'Jede Geschichte hat eine Creative-Commons-Lizenz, die allen erlaubt, sie zu teilen und zu ändern, solange die genannt werden, die sie geschrieben und übersetzt haben.',
    ],
  },
  en: {
    site: 'storybooks-uk/stories/en/',
    title: 'Stories from Global Storybooks',
    contents: 'Contents',
    level: 'Level',
    about: 'About this book',
    written: (name) => `Written by ${name}`,
    folkTales: ['A Zulu folk tale', 'A folk tale from southern Africa', 'A folk tale from Ghana'],
    // The stories were written in English: they have no translator.
    credit: (s, origin) =>
      `${origin}${s.translator ? `, translated by ${s.translator}` : ''}. Source: ${s.source}. Licence: ${s.licence} (${s.licenceUrl}).`,
    intro: (site) => [
      `The stories come from African Storybook (https://africanstorybook.org/), as published by Global Storybooks (${site}). Only the text is here, without the pictures.`,
      'Each story has a Creative Commons licence that lets anyone share and change it, as long as the people who wrote it are named.',
    ],
  },
  es: {
    site: 'storybooks-minnesota/stories/es/',
    title: 'Cuentos de Global Storybooks',
    contents: 'Índice',
    level: 'Nivel',
    about: 'Sobre este libro',
    written: (name) => `Escrito por ${name}`,
    folkTales: ['Un cuento popular zulú', 'Un cuento popular del sur de África', 'Un cuento popular de Ghana'],
    credit: (s, origin) => `${origin}, traducido por ${s.translator}. Fuente: ${s.source}. Licencia: ${s.licence} (${s.licenceUrl}).`,
    intro: (site) => [
      `Los cuentos vienen de African Storybook (https://africanstorybook.org/) y fueron traducidos al español para Global Storybooks (${site}). Aquí está solo el texto, sin las imágenes.`,
      'Cada cuento tiene una licencia Creative Commons que permite a cualquiera compartirlo y cambiarlo, siempre que se nombre a quienes lo escribieron y tradujeron.',
    ],
  },
  fr: {
    site: 'storybooks-uk/stories/fr/',
    title: 'Histoires de Global Storybooks',
    contents: 'Table des matières',
    level: 'Niveau',
    about: 'À propos de ce livre',
    written: (name) => `Écrit par ${name}`,
    folkTales: ['Un conte populaire zoulou', 'Un conte populaire d’Afrique australe', 'Un conte populaire du Ghana'],
    credit: (s, origin) => `${origin}, traduit par ${s.translator}. Source : ${s.source}. Licence : ${s.licence} (${s.licenceUrl}).`,
    intro: (site) => [
      `Les histoires viennent d’African Storybook (https://africanstorybook.org/) et ont été traduites en français pour Global Storybooks (${site}). Seul le texte est ici, sans les images.`,
      'Chaque histoire a une licence Creative Commons qui permet à chacun de la partager et de la modifier, à condition de nommer les personnes qui l’ont écrite et traduite.',
    ],
  },
  it: {
    site: 'storybooks-danmark/stories/it/',
    title: 'Storie da Global Storybooks',
    contents: 'Indice',
    level: 'Livello',
    about: 'Su questo libro',
    written: (name) => `Scritto da ${name}`,
    folkTales: ['Una fiaba popolare zulu', "Una fiaba popolare dell'Africa australe", 'Una fiaba popolare del Ghana'],
    credit: (s, origin) => `${origin}, tradotto da ${s.translator}. Fonte: ${s.source}. Licenza: ${s.licence} (${s.licenceUrl}).`,
    intro: (site) => [
      `Le storie vengono da African Storybook (https://africanstorybook.org/) e sono state tradotte in italiano per Global Storybooks (${site}). Qui c'è solo il testo, senza le immagini.`,
      'Ogni storia ha una licenza Creative Commons che permette a tutti di condividerla e cambiarla, purché si nomini chi l’ha scritta e tradotta.',
    ],
  },
  nl: {
    site: 'storybooks-ireland/stories/nl/',
    title: 'Verhalen van Global Storybooks',
    contents: 'Inhoud',
    level: 'Niveau',
    about: 'Over dit boek',
    written: (name) => `Geschreven door ${name}`,
    folkTales: ['Een volksverhaal van de Zoeloes', 'Een volksverhaal uit zuidelijk Afrika', 'Een volksverhaal uit Ghana'],
    credit: (s, origin) => `${origin}, vertaald door ${s.translator}. Bron: ${s.source}. Licentie: ${s.licence} (${s.licenceUrl}).`,
    intro: (site) => [
      `De verhalen komen van African Storybook (https://africanstorybook.org/) en zijn voor Global Storybooks (${site}) in het Nederlands vertaald. Hier staat alleen de tekst, zonder de plaatjes.`,
      'Elk verhaal heeft een Creative Commons-licentie waarmee iedereen het mag delen en veranderen, zolang wie het schreef en vertaalde genoemd wordt.',
    ],
  },
  pl: {
    site: 'storybooks-danmark/stories/pl/',
    title: 'Opowiadania z Global Storybooks',
    contents: 'Spis treści',
    level: 'Poziom',
    about: 'O tej książce',
    written: (name) => `Autor: ${name}`,
    folkTales: ['Baśń ludowa Zulusów', 'Baśń ludowa z południowej Afryki', 'Baśń ludowa z Ghany'],
    credit: (s, origin) => `${origin}, tłumaczenie: ${s.translator}. Źródło: ${s.source}. Licencja: ${s.licence} (${s.licenceUrl}).`,
    intro: (site) => [
      `Opowiadania pochodzą z African Storybook (https://africanstorybook.org/) i zostały przełożone na polski dla Global Storybooks (${site}). Jest tu tylko tekst, bez obrazków.`,
      'Każde opowiadanie ma licencję Creative Commons, która pozwala każdemu je udostępniać i zmieniać, pod warunkiem że wymieni się tych, którzy je napisali i przełożyli.',
    ],
  },
  pt: {
    site: 'storybooks-uk/stories/pt/',
    title: 'Histórias do Global Storybooks',
    contents: 'Sumário',
    level: 'Nível',
    about: 'Sobre este livro',
    written: (name) => `Escrito por ${name}`,
    folkTales: ['Um conto popular zulu', 'Um conto popular do sul da África', 'Um conto popular de Gana'],
    credit: (s, origin) => `${origin}, traduzido por ${s.translator}. Fonte: ${s.source}. Licença: ${s.licence} (${s.licenceUrl}).`,
    intro: (site) => [
      `As histórias vêm do African Storybook (https://africanstorybook.org/) e foram traduzidas para o português para o Global Storybooks (${site}). Aqui está só o texto, sem as imagens.`,
      'Cada história tem uma licença Creative Commons que permite a qualquer pessoa compartilhá-la e alterá-la, desde que sejam citados quem a escreveu e quem a traduziu.',
    ],
  },
  sv: {
    site: 'storybooks-minnesota/stories/sv/',
    title: 'Berättelser från Global Storybooks',
    contents: 'Innehåll',
    level: 'Nivå',
    about: 'Om den här boken',
    written: (name) => `Skriven av ${name}`,
    folkTales: ['En folksaga från zuluerna', 'En folksaga från södra Afrika', 'En folksaga från Ghana'],
    credit: (s, origin) => `${origin}, översatt av ${s.translator}. Källa: ${s.source}. Licens: ${s.licence} (${s.licenceUrl}).`,
    intro: (site) => [
      `Berättelserna kommer från African Storybook (https://africanstorybook.org/) och är översatta till svenska för Global Storybooks (${site}). Här finns bara texten, utan bilderna.`,
      'Varje berättelse har en Creative Commons-licens som låter alla dela och ändra den, så länge de som skrev och översatte den nämns.',
    ],
  },
};

/** The site's names for the three folk tales, in the order of each language's `folkTales`. */
const FOLK_TALES = ['Zulu folktale', 'Southern African Folktale', 'Ghanaian folktale'];

/** The story numbers in the order of the site's list. */
export function listedStories(indexHtml, language) {
  return [...new Set([...indexHtml.matchAll(new RegExp(`stories/${language}/(\\d{4})`, 'g'))].map((match) => match[1]))];
}

/** The stories a book can carry (CC BY), easiest first, in the site's order within a level. */
export function chooseStories(language, folder) {
  const ids = listedStories(readFileSync(join(folder, 'index.html'), 'utf8'), language);
  const stories = [];
  for (const id of ids) {
    try {
      stories.push(readStory(id, readFileSync(join(folder, `${id}.html`), 'utf8')));
    } catch (error) {
      if (!/which the book cannot carry/.test(error.message)) throw error;
    }
  }
  return stories.filter((story) => story.pages.length > 0).sort((a, b) => Number(a.level) - Number(b.level));
}

/** A title as the start of a credit line: with a full stop, unless it already ends a sentence ("나는 책 읽기를 좋아해요!"). */
const endSentence = (title) => (/[.!?。！？]$/u.test(title) ? title : `${title}.`);

/** Cyrillic letters by the Latin ones that look the same. */
const CYRILLIC_LOOKALIKES = { A: 'А', B: 'В', C: 'С', E: 'Е', H: 'Н', I: 'І', K: 'К', M: 'М', O: 'О', P: 'Р', T: 'Т', X: 'Х', a: 'а', c: 'с', e: 'е', i: 'і', o: 'о', p: 'р', x: 'х', y: 'у' };

/**
 * A line with the Latin letters typed inside Cyrillic words put right: "Кому" with a Latin K looks the same on the site,
 * but no dictionary has it (simulated reader, 25 Dec 2026).
 */
export function withoutLatinLookalikes(line) {
  return line.replace(/\p{L}+/gu, (word) => (/\p{sc=Cyrillic}/u.test(word) ? word.replace(/\p{sc=Latin}/gu, (letter) => CYRILLIC_LOOKALIKES[letter] ?? letter) : word));
}

export function buildBook(language, folder) {
  const text = LANGUAGES[language];
  if (!text) throw new Error(`No Global Storybooks book is set up for ${language}`);
  const site = ROOT + text.site;
  const origin = (story) => {
    const tale = FOLK_TALES.indexOf(story.writer);
    return tale >= 0 ? text.folkTales[tale] : text.written(story.writer);
  };
  const stories = chooseStories(language, folder);
  const chapters = stories.map((story, i) => ({
    id: `story${i + 1}`,
    file: `story${i + 1}.xhtml`,
    title: story.title,
    html: page(
      story.title,
      `<h1>${escape(story.title)}</h1>\n<p class="center">${text.level} ${story.level}</p>\n${story.pages.map((line) => `<p>${escape(withoutLatinLookalikes(line))}</p>`).join('\n')}`,
      language,
    ),
  }));
  const credits = `<h1>${escape(text.about)}</h1>
${text.intro(site).map((line) => `<p>${escape(line)}</p>`).join('\n')}
<ul>
${stories.map((story) => `<li>${escape(endSentence(story.title))} ${escape(text.credit(story, origin(story)))}</li>`).join('\n')}
</ul>`;
  const book = {
    identifier: `hilight-starter-${language}-global-storybooks`,
    title: text.title,
    author: text.author ?? 'African Storybook',
    language,
    source: site,
    rights: 'Stories from African Storybook, translated for Global Storybooks, under CC BY 3.0 or CC BY 4.0 (each named on the last page)',
    contentsTitle: text.contents,
    modified: '2026-12-06T00:00:00Z',
  };
  return { stories, bytes: writeEpub(book, [...chapters, { id: 'credits', file: 'credits.xhtml', title: text.about, html: page(text.about, credits, language) }]) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [language, folder] = process.argv.slice(2);
  if (!language || !folder) throw new Error('Usage: node tools/starters/storybooks-book.mjs <language> <folder of fetched pages>');
  const { stories, bytes } = buildBook(language, folder);
  const output = `public/starters/${language}.epub`;
  writeFileSync(output, bytes);
  console.log(`Wrote ${output}: ${stories.length} stories`);
}
