/**
 * Builds public/starters/nb.epub, the Norwegian starter book: short stories
 * from African Storybook in modern Bokmål, as Global Storybooks publishes
 * them (Storybooks Minnesota), easiest first. Project Gutenberg's Norwegian
 * books are in the spelling of their time, which a learner of today's
 * Bokmål should not start on.
 *
 * Only the stories under a CC BY licence are taken (those under CC BY-NC are
 * left out), so the whole book can be shared and changed freely as long as
 * the writers and translators are credited. The book does so on its last
 * page, in Norwegian like the rest of the book, so that no English words are
 * read as unknown Norwegian ones. The pictures are left out.
 *
 * Usage: node tools/starters/norwegian-book.mjs <folder of fetched pages>
 * Each story is its web page, saved as <id>.html from
 *   https://global-asp.github.io/storybooks-minnesota/stories/nb/<id>/
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { escape, page, writeEpub } from './epub.mjs';

const TITLE = 'Fortellinger fra Global Storybooks';
const AUTHOR = 'African Storybook';
const OUTPUT = 'public/starters/nb.epub';
const SITE = 'https://global-asp.github.io/storybooks-minnesota/stories/nb/';

/** The stories under CC BY, in the site's order: by level (1 to 5), the easiest first. */
export const STORIES = [
  '0087', '0327', '0302', '0156', '0008',
  '0111', '0337', '0210', '0296', '0027', '0342', '0089', '0001', '0095', '0004',
  '0201', '0006', '0110', '0158', '0324', '0141', '0066', '0315',
  '0291', '0072', '0294', '0243',
  '0052', '0262',
];

/** Licences the book may carry: each must let the book be shared and changed, also commercially. */
const LICENCES = {
  'https://creativecommons.org/licenses/by/3.0/': 'CC BY 3.0',
  'https://creativecommons.org/licenses/by/4.0/': 'CC BY 4.0',
};

// French puts a no-break space before ? ! : ; and inside « »: kept as one (after the spaces are collapsed, which would take it).
const decode = (html) =>
  html
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/&nbsp;/g, '\u00a0')
    .replace(/&amp;/g, '&');

/** The colophon's headings as the sites write them: in English, in Danish on Børnebøger for Danmark, or in Arabic on Storybooks Arabic. */
const HEADINGS = {
  'Written by': 'Written by|Skrevet af|كُتِب بواسطة|作者',
  'Translated by': 'Translated by|Oversat af|بترجمة|翻訳',
  Level: 'Level|Niveau|مستوى|レベル',
  Source: 'Source|Kilde|المصدر|出所',
};

/** The text after a colophon heading such as "Written by:", or ''. */
function colophon(html, heading) {
  const line = html.match(new RegExp(`colophon-heading">(?:${HEADINGS[heading]}):</span>([\\s\\S]*?)</h5>`));
  return line ? decode(line[1]) : '';
}

/**
 * The link to the story at its source. Most sites link it first; the Japanese one links African Storybook's home page
 * first and the story after it ("アフリカの絵本より「Goat, Dog and Cow」").
 */
function storySource(html) {
  const line = html.match(new RegExp(`colophon-heading">(?:${HEADINGS.Source}):</span>([\\s\\S]*?)</h5>`))?.[1] ?? '';
  const links = [...line.matchAll(/<a href="([^"]*)"/g)].map((match) => match[1]);
  return links.find((link) => link.includes('reader.php')) ?? links[0] ?? '';
}

/** A story's title, level, credits, licence and pages, read from its web page. */
export function readStory(id, html) {
  // Some sites link the licence's page in their own language ("…/by/3.0/deed.da"): the licence is the same.
  const licenceUrl = (html.match(/rel="license" href="([^"]*)"/)?.[1] ?? '').replace(/deed\.[a-z-]+$/, '');
  const licence = LICENCES[licenceUrl];
  if (!licence) throw new Error(`Story ${id} is under ${licenceUrl || 'no licence'}, which the book cannot carry`);
  return {
    id,
    title: decode(html.match(/<span class="def">([^<]*)<\/span>/)[1]),
    level: colophon(html, 'Level').replace(/\D/g, ''),
    writer: colophon(html, 'Written by'),
    translator: colophon(html, 'Translated by'),
    source: storySource(html),
    licence,
    licenceUrl,
    pages: [...html.matchAll(/-txt def"><h3>([\s\S]*?)<\/h3>/g)].map((match) => decode(match[1])).filter(Boolean),
  };
}

const norwegianPage = (title, body) => page(title, body, 'nb');

/** Folk tales have no writer: the site names their origin in English, the book in Norwegian. */
const FOLK_TALES = {
  'Zulu folktale': 'Et folkeeventyr fra zuluene',
  'Southern African Folktale': 'Et folkeeventyr fra det sørlige Afrika',
  'Ghanaian folktale': 'Et folkeeventyr fra Ghana',
};

const origin = (story) => FOLK_TALES[story.writer] ?? `Skrevet av ${story.writer}`;

function storyPage(story) {
  const paragraphs = story.pages.map((text) => `<p>${escape(text)}</p>`);
  return norwegianPage(story.title, `<h1>${escape(story.title)}</h1>\n<p class="center">Nivå ${story.level}</p>\n${paragraphs.join('\n')}`);
}

function credits(stories) {
  const rows = stories.map(
    (story) =>
      `<li>${escape(story.title)}. ${escape(origin(story))}, oversatt av ${escape(story.translator)}. Kilde: ${escape(story.source)}. Lisens: ${story.licence} (${story.licenceUrl}).</li>`,
  );
  return `<h1>Om denne boka</h1>
<p>Fortellingene kommer fra African Storybook (https://africanstorybook.org/) og er oversatt til norsk for Global Storybooks (${SITE}). Her er bare teksten tatt med, uten bildene.</p>
<p>Hver fortelling har en Creative Commons-lisens som lar alle dele og endre den, så lenge de som skrev og oversatte den, blir nevnt.</p>
<ul>
${rows.join('\n')}
</ul>`;
}

export function buildBook(folder) {
  const stories = STORIES.map((id) => readStory(id, readFileSync(join(folder, `${id}.html`), 'utf8')));
  const chapters = stories.map((story, i) => ({ id: `story${i + 1}`, file: `story${i + 1}.xhtml`, title: story.title, html: storyPage(story) }));
  const book = {
    identifier: 'hilight-starter-nb-global-storybooks',
    title: TITLE,
    author: AUTHOR,
    language: 'nb',
    source: SITE,
    rights: 'Stories from African Storybook, translated for Global Storybooks, under CC BY 3.0 or CC BY 4.0 (each named on the last page)',
    contentsTitle: 'Innhold',
    modified: '2026-12-03T00:00:00Z',
  };
  return writeEpub(book, [...chapters, { id: 'credits', file: 'credits.xhtml', title: 'Om denne boka', html: norwegianPage('Om denne boka', credits(stories)) }]);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const folder = process.argv[2];
  if (!folder) throw new Error('Usage: node tools/starters/norwegian-book.mjs <folder of fetched pages>');
  writeFileSync(OUTPUT, buildBook(folder));
  console.log(`Wrote ${OUTPUT}`);
}
