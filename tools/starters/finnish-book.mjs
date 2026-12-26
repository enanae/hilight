/**
 * Builds the Finnish starter book from "Opiskelijan hetkiä" 1 and 2 (VIERKO 2, 2025 and 2026): short stories in easy
 * Finnish about students at vocational schools, written by their teachers, under CC BY-SA 4.0. Global Storybooks and
 * Let's Read have no Finnish, and Project Gutenberg's Finnish books are in old spelling. The introductions, questions,
 * word lists, Swedish stories and pictures are left out.
 *
 * Usage: node tools/starters/finnish-book.mjs <folder>
 * The folder holds 1.txt and 2.txt: the two PDF files (see SOURCES) made into text with `pdftotext -layout`.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { escape, page, writeEpub } from './epub.mjs';

const LICENCE = 'CC BY-SA 4.0';
const LICENCE_URL = 'https://creativecommons.org/licenses/by-sa/4.0/deed.fi';
const RECORD = 'https://www.finna.fi/L1Record/aoe.5200';

/**
 * The stories, easiest first: by the length of their sentences and how common their words are (the files give the
 * stories no levels), with the shortest of the easy ones to begin with. The story told in spoken Finnish ("mä", "sä")
 * comes last. `volume` and `number` say where a story is in the files, and `notesBeside` that its page has notes.
 */
const STORIES = [
  { volume: 1, number: 1, title: 'Päivän yllätys', writer: 'Kaisa Riihimäki' },
  { volume: 1, number: 3, title: 'Ihan yksinkertaista', writer: 'Kaisa Riihimäki' },
  { volume: 2, number: 5, title: 'Minä ymmärsin kaiken', writer: 'Kaisa Riihimäki' },
  { volume: 1, number: 8, title: 'Mahmud ja työkaverin sormi', writer: 'Kirsi Juujärvi' },
  { volume: 2, number: 1, title: 'Minä pidän kokkaamisesta', writer: 'Jaana Kauhanen' },
  { volume: 2, number: 2, title: 'Serhiin unelma', writer: 'Anna Toriseva' },
  { volume: 1, number: 5, title: 'Uusi koti', writer: 'Kirsi Kannas' },
  { volume: 1, number: 9, title: 'Arviointi yllättää', writer: 'Tuija Takala' },
  { volume: 2, number: 9, title: 'Hoitaja näkee kaiken', writer: 'Jonna Kajander' },
  { volume: 1, number: 7, title: 'Hoitaja puhelimessa', writer: 'Tuija Takala' },
  { volume: 2, number: 7, title: 'Lämpimämpi', writer: 'Ilona Reinikka' },
  { volume: 2, number: 8, title: 'Minusta tulee myyjä', writer: 'Anna Toriseva' },
  { volume: 2, number: 11, title: 'Aina kannattaa yrittää', writer: 'Kirsi Juujärvi' },
  { volume: 2, number: 10, title: 'Hengetön', writer: 'Tuija Takala' },
  { volume: 1, number: 6, title: 'Cola maistuu ihmeeltä', writer: 'Heikki Romppainen' },
  { volume: 2, number: 3, title: 'Unelmia tietokoneluokassa', writer: 'Heikki Romppainen' },
  { volume: 1, number: 4, title: 'Autohallin siivouspäivä', writer: 'Hanna Järvisalo' },
  { volume: 2, number: 4, title: 'Sanat sekaisin', writer: 'Anne Willemsen-Puranen' },
  { volume: 2, number: 14, title: 'Sola ravintolassa', writer: 'Tuija Takala', notesBeside: true },
  { volume: 1, number: 2, title: 'Leo ja Mats', writer: 'Anni Heiska' },
  { volume: 2, number: 6, title: 'Hyrisen kuin moottori', writer: 'Hanna Järvisalo' },
];

/** Slips in the files, put right. */
const CORRECTIONS = [
  ['Conficence', 'Confidence'],
  ['mitä hänelle kuului\n', 'mitä hänelle kuului.\n'],
  ['Tuula kysyy\n', 'Tuula kysyy:\n'],
  ['Sanomme no niin,\nKun', 'Sanomme no niin,\nkun'],
  ['kuulapäävasara\n', 'kuulapäävasara,\n'],
];

/** Lines where the story goes on after something said, with no space before them in the files. */
const AFTER_SPEECH = [
  'Mats ei vastannut.',
  'Nousen seisomaan',
  'Minkä numeron minä sain?',
  'Hinata tiesi,',
  'Hinata hymyili ja nosti peukalon,',
  'Amina nostaa kulmiaan',
  'Olin oikeasti ostamassa sämpylää.',
  'Iso karhumainen mies avaa sylin.',
  'Asiakkaat kertoivat myös naapureille ja ystäville,',
  'Osaan',
];

/** Lines at the top of a page where the speech at the foot of the page before goes on. */
const SPEECH_GOES_ON = ['Esimerkiksi sinä huokaat vähän vihaisena,', 'Tosi kiva, että tulet auttamaan mua!', 'Rakentajakuja 3, punainen talo,'];

const SCENE_BREAK = '*';
const ENDS_SENTENCE = /[.!?…:]["”]?$/;
const SPEECH = /^[–-]\s*/;
const LIST_ITEM = /^▪\s*/;

/** The story's column of a page with notes on how stories are told beside it: its space between paragraphs is two empty lines. */
function withoutNotes(text) {
  const lines = text.split('\n').slice(1).map((line) => (/^\s{20,}/.test(line) ? '' : line.trim().split(/\s{2,}/)[0]));
  return lines.filter((line, i) => line !== 'Sola ravintolassa' && (line !== '' || lines[i - 1] === '')).join('\n');
}

/** The lines of one story, as printed, with '' where the file leaves space between two paragraphs. */
export function storyLines(text, { number, title, writer, notesBeside }) {
  const heading = new RegExp(`^\\s*${number}\\.\\s*${title}\\s*$`, 'm');
  const start = text.match(heading);
  if (!start) throw new Error(`No story "${title}"`);
  const rest = text.slice(start.index + start[0].length);
  const end = rest.search(/^\s*Kirjoittaja:/m);
  if (!rest.slice(end, end + 200).includes(writer)) throw new Error(`"${title}" is not by ${writer}`);
  const printed = rest.slice(0, end).replaceAll('\f', '').trim();
  const lines = (notesBeside ? withoutNotes(printed) : printed).split('\n').map((line) => line.trim()).filter((line) => !/^\d+$/.test(line));
  return CORRECTIONS.reduce((all, [wrong, right]) => all.replaceAll(wrong, right), lines.join('\n')).split('\n');
}

/** Whether the sentence that starts at line `i` only says who speaks next ("Opettaja vastaa:"). */
function introducesSpeech(lines, i) {
  const last = lines.findIndex((line, j) => j >= i && ENDS_SENTENCE.test(line));
  return last !== -1 && lines[last].endsWith(':') && SPEECH.test(lines.slice(last + 1).find((line) => line !== '') ?? '');
}

/**
 * The paragraphs of a story. Easy-language books break a sentence over several short lines; on a phone those lines
 * would be broken a second time, so the lines of a paragraph are joined.
 */
export function paragraphsOf(lines) {
  const paragraphs = [];
  let open = false;
  for (const [i, line] of lines.entries()) {
    if (SPEECH_GOES_ON.includes(line)) open = true;
    if (line === '') {
      // Space in the middle of a sentence is only the foot of a page.
      if (open && ENDS_SENTENCE.test(paragraphs.at(-1))) open = false;
      continue;
    }
    const alone = line === SCENE_BREAK || LIST_ITEM.test(line);
    const spoken = SPEECH.test(line);
    const speechEnded = open && SPEECH.test(paragraphs.at(-1)) && ENDS_SENTENCE.test(paragraphs.at(-1));
    const afterSpeech = AFTER_SPEECH.includes(line) || (speechEnded && introducesSpeech(lines, i));
    if (!open || alone || spoken || afterSpeech) paragraphs.push(line.replace(LIST_ITEM, '').replace(SPEECH, '– '));
    else paragraphs[paragraphs.length - 1] += ` ${line}`;
    open = !alone;
  }
  return paragraphs;
}

const ABOUT = 'Tietoja kirjasta';

function storyPage(story, i) {
  const body = story.paragraphs.map((text) => (text === SCENE_BREAK ? '<p class="center">*</p>' : `<p>${escape(text)}</p>`)).join('\n');
  return { id: `story${i + 1}`, file: `story${i + 1}.xhtml`, title: story.title, html: page(story.title, `<h1>${escape(story.title)}</h1>\n${body}`, 'fi') };
}

function creditsPage(stories) {
  const intro = [
    `Kertomukset ovat kokoelmista Opiskelijan hetkiä 1 (2025) ja Opiskelijan hetkiä 2 (2026). Ne on tehty VIERKO 2 -hankkeessa, ja ne on toimittanut Tuija Takala. Lähde: ${RECORD}`,
    `Kokoelmien lisenssi on ${LICENCE} (${LICENCE_URL}). Myös tällä kirjalla on sama lisenssi: kuka tahansa saa jakaa kirjaa ja muuttaa sitä, jos hän kertoo kirjoittajien nimet ja käyttää samaa lisenssiä.`,
    'Kertomuksia on muutettu näin: ne ovat uudessa järjestyksessä, lyhyet rivit on yhdistetty kappaleiksi ja muutama kirjoitusvirhe on korjattu. Kuvat, kysymykset ja ruotsinkieliset kertomukset on jätetty pois.',
  ];
  const html = `<h1>${ABOUT}</h1>
${intro.map((text) => `<p>${escape(text)}</p>`).join('\n')}
<ul>
${stories.map((story) => `<li>${escape(`${story.title}. Kirjoittaja: ${story.writer}. Opiskelijan hetkiä ${story.volume}.`)}</li>`).join('\n')}
</ul>`;
  return { id: 'credits', file: 'credits.xhtml', title: ABOUT, html: page(ABOUT, html, 'fi') };
}

/** The stories with their paragraphs, read from the two text files in `folder`. */
export function readStories(folder) {
  const volumes = { 1: readFileSync(join(folder, '1.txt'), 'utf8'), 2: readFileSync(join(folder, '2.txt'), 'utf8') };
  return STORIES.map((story) => ({ ...story, paragraphs: paragraphsOf(storyLines(volumes[story.volume], story)) }));
}

function buildBook(stories) {
  const book = {
    identifier: 'hilight-starter-fi-opiskelijan-hetkia',
    title: 'Opiskelijan hetkiä',
    author: 'VIERKO 2 -hanke',
    language: 'fi',
    source: RECORD,
    rights: `Stories from Opiskelijan hetkiä 1 and 2 (VIERKO 2) under ${LICENCE} (each writer named on the last page); this book is under ${LICENCE} too`,
    contentsTitle: 'Sisällys',
    modified: '2026-12-25T00:00:00Z',
  };
  return writeEpub(book, [...stories.map(storyPage), creditsPage(stories)]);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [folder] = process.argv.slice(2);
  if (!folder) throw new Error('Usage: node tools/starters/finnish-book.mjs <folder with 1.txt and 2.txt>');
  const stories = readStories(folder);
  writeFileSync('public/starters/fi.epub', buildBook(stories));
  console.log(`Wrote public/starters/fi.epub: ${stories.length} stories`);
}
