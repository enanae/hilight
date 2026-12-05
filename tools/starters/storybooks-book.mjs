/**
 * Builds a starter book from Global Storybooks for one of the languages whose
 * Gutenberg starters were in the spelling of their time or badly made (checked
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
 * which have no writer; `credit(story, origin)` is one line of the last page.
 */
export const LANGUAGES = {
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
      `<h1>${escape(story.title)}</h1>\n<p class="center">${text.level} ${story.level}</p>\n${story.pages.map((line) => `<p>${escape(line)}</p>`).join('\n')}`,
      language,
    ),
  }));
  const credits = `<h1>${escape(text.about)}</h1>
${text.intro(site).map((line) => `<p>${escape(line)}</p>`).join('\n')}
<ul>
${stories.map((story) => `<li>${escape(story.title)}. ${escape(text.credit(story, origin(story)))}</li>`).join('\n')}
</ul>`;
  const book = {
    identifier: `hilight-starter-${language}-global-storybooks`,
    title: text.title,
    author: 'African Storybook',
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
