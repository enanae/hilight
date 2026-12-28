/**
 * Which verb a finished (perfective) verb is the finished form of, for Ukrainian, Russian and Polish: випити of пити,
 * взяти of брати, zrobić of robić. The word panel and the word's page in Vocabulary show it as grammar
 * (src/families/verb-parts.ts). It is kept in the language's family file, which is on the device already.
 *
 *   node tools/verb-partners.mjs <uk|ru|pl> <kaikki-export.jsonl>
 *
 * writes it into public/families/<language>.json.gz and leaves the rest of that file as it is; tools/build-families.mjs
 * does the same when it builds the whole file.
 *
 * Only a partner that Wiktionary names in the heading of a verb's entry is taken. A prefix alone says little: it makes
 * a finished form of the same action about one time in four (28 Dec 2026), and another verb the other times (запити,
 * "to wash something down", is not the finished form of пити).
 */
import { createReadStream, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';

export const PARTNER_LANGUAGES = ['uk', 'ru', 'pl'];

/**
 * Finished verbs whose named partner was found wrong or misleading by reading them in sentences: зазнати "to undergo"
 * is not знати "to know", dojrzeć is mostly "to ripen". They get no line.
 */
const LEFT_OUT = {
  uk: ['зазнати', 'чекнути', 'загнати'],
  ru: [],
  pl: ['dojrzeć', 'poważyć', 'rozmówić', 'pomówić', 'wrazić'],
};

/**
 * The usual partner, where Wiktionary names a rare one or the one of another definition: przestraszyć goes with
 * straszyć, not with the rare przestraszać, and узнать "to find out" with узнавать, not with знать "to know". Found by a
 * second reader and by counting both verbs in novels (28 Dec 2026).
 */
const USUAL = {
  uk: 'навчити:вчити навчитися:вчитися поділити:ділити розбудити:будити поїсти:їсти загинути:гинути послати:посилати',
  ru: 'положить:класть покрыть:покрывать покрыться:покрываться связать:связывать узнать:узнавать послать:посылать прислать:присылать соблюсти:соблюдать пропитать:пропитывать прожить:проживать умыть:умывать умыться:умываться сдержать:сдерживать сжать:сжимать проклясть:проклинать навязать:навязывать обучить:обучать побудить:побуждать погрести:погребать налить:наливать вылить:выливать вытечь:вытекать стечь:стекать разорвать:разрывать содрать:сдирать',
  pl: 'nauczyć:uczyć zakończyć:kończyć zbudzić:budzić przestraszyć:straszyć zgromadzić:gromadzić zablokować:blokować wyprostować:prostować skrzywić:krzywić spalić:palić rozdrażnić:drażnić skierować:kierować zastosować:stosować załadować:ładować zaparzyć:parzyć zaszczepić:szczepić zamaskować:maskować zaszyfrować:szyfrować schłodzić:chłodzić odizolować:izolować spaść:spadać skrócić:skracać wspiąć:wspinać powlec:powlekać zaprowadzić:zaprowadzać zaprzeczyć:zaprzeczać zawiązać:zawiązywać zadłużyć:zadłużać',
};

/** Polish verbs that stand with się at least 85 times in 100 (counted in 18 novels), so that the line shows them with it. */
const WITH_SIE = new Set(
  'odezwać uśmiechnąć dowiedzieć zgodzić zbliżyć rozlec zjawić ocknąć domyślić opamiętać rozejrzeć ożenić postarać rozejść przydać ozwać otrząsnąć pozbyć podziać rozpłakać ukłonić pojawić wymknąć wzdrygnąć zakochać odważyć przyjrzeć zorientować przyczynić przeżegnać rozpłynąć wedrzeć wspiąć osunąć zachcieć przedrzeć zaroić zżyć ukorzyć żachnąć spodobać zaopiekować potknąć rozsiąść zająknąć naradzić rozgadać wdać wzbić zapodziać zlitować przedostać rozbiec wyzbyć zakraść zaprzyjaźnić przyczaić wkraść wyspać zdrzemnąć doszukać'.split(' '),
);

/**
 * Verbs with -ся that say the reader does it to themselves, and nothing else in common use, checked by hand one by one.
 * Most verbs with -ся do not (сміятися "to laugh", зустрічатися "to meet"), and a dictionary's definitions do not tell
 * them apart: "yourself" taken from them was wrong about three times in eight.
 */
const YOURSELF = {
  uk: 'одягатися роздягатися вдягатися переодягатися взуватися роззуватися митися умиватися вмиватися голитися бритися ховатися захищатися рятуватися готуватися грітися зігріватися стримуватися тренуватися витиратися причісуватися зачісуватися заспокоюватися розважатися озброюватися',
  ru: 'одеваться раздеваться переодеваться обуваться разуваться мыться умываться бриться прятаться защищаться обороняться спасаться готовиться греться согреваться вытираться причёсываться успокаиваться сдерживаться тренироваться развлекаться наряжаться маскироваться кутаться закутываться пудриться накрываться освобождаться вооружаться',
  pl: '',
};

const RARE = new Set(['obsolete', 'archaic', 'dated', 'dialectal', 'colloquial', 'rare', 'nonstandard', 'regional', 'proscribed']);
const PARTNER_TAGS = new Set(['suppletive', 'usually', 'especially']);
const SMALL_WORDS = new Set('to the a an of or and in on by for with something someone somebody be get make oneself one up out off away'.split(' '));

/** A word without its stress marks, which Ukrainian and Russian dictionaries print and books do not. Polish ó and ć are letters. */
const plain = (language, word) => (language === 'pl' ? word.normalize('NFC') : word.normalize('NFD').replace(/[\u0300\u0301]/gu, '').normalize('NFC'));

/** 'finished', 'ongoing', 'both', or null where the entry's heading does not say. */
function aspectOf(entry) {
  const said = new Set();
  for (const template of entry.head_templates ?? []) {
    if (!template.name?.endsWith('-verb')) continue;
    for (const value of [template.args?.['1'], template.args?.['2']]) {
      const aspect = /^(impf|pf|both|biasp)/u.exec(value ?? '')?.[1];
      if (aspect) said.add({ impf: 'ongoing', pf: 'finished' }[aspect] ?? 'both');
    }
  }
  return said.size === 1 ? [...said][0] : said.size > 1 ? 'both' : null;
}

/** The verbs the heading names as the other aspect; rare and dated ones are left out. */
function namedPartners(language, entry, tag) {
  return (entry.forms ?? [])
    .filter((form) => !form.source && form.tags?.includes(tag) && form.tags.every((one) => one === tag || PARTNER_TAGS.has(one)))
    .map((form) => plain(language, form.form));
}

/** The words of an entry's definitions, to tell whether two verbs say the same. */
const definitionWords = (entry) =>
  new Set((entry.senses ?? []).flatMap((sense) => (sense.glosses?.at(-1) ?? '').replace(/\([^)]*\)/gu, '').toLowerCase().match(/[a-z]+/gu) ?? []).filter((word) => !SMALL_WORDS.has(word)));

/**
 * "To begin to bark" (залаять), "to read for some time" (poczytać): what the prefix adds there is not that it is
 * finished. Words in brackets do not count: "to think (for a while)" is the finished form of thinking.
 */
const BEGINS_OR_LASTS = /^to (?:begin|start)\b|\bfor (?:a|some) (?:while|time)$/u;
const beginsOrLasts = (entry) => BEGINS_OR_LASTS.test((entry.senses?.find((sense) => sense.glosses)?.glosses.at(-1) ?? '').replace(/\s*\([^)]*\)/gu, ''));

const shareDefinition = (one, other) => [...one.says].some((word) => other.says.has(word));

async function readVerbs(language, input) {
  const verbs = new Map();
  for await (const line of createInterface({ input: createReadStream(input) })) {
    if (!line.includes('"pos": "verb"')) continue;
    const entry = JSON.parse(line);
    const word = plain(language, entry.word);
    const aspect = aspectOf(entry);
    if (entry.pos !== 'verb' || word.includes(' ') || aspect === null) continue;
    const senses = (entry.senses ?? []).filter((sense) => sense.glosses).length;
    const known = verbs.get(word);
    const partners = namedPartners(language, entry, aspect === 'finished' ? 'imperfective' : 'perfective');
    // Two verbs spelt alike: the one with more definitions counts, and their partners go together where the aspect is the same.
    if (known && known.aspect === aspect) known.partners.push(...partners);
    if (!known || senses > known.senses) verbs.set(word, { aspect, senses, partners: known?.aspect === aspect ? known.partners : partners, says: definitionWords(entry), beginsOrLasts: beginsOrLasts(entry) });
  }
  return verbs;
}

/**
 * The ongoing verb a finished one is shown with. A verb can have two (створити: творити and створювати): the one it is
 * made from by a prefix, which the reader can see in it, else the one Wiktionary names first; in both cases one that
 * shares a definition with it, if any does (zawrzeć, "to contain", goes with zawierać and not with wrzeć, "to boil").
 */
function partnerOf(word, verb, verbs) {
  const candidates = verb.partners.filter((partner, i) => {
    const other = verbs.get(partner);
    if (verb.beginsOrLasts && !other?.beginsOrLasts) return false;
    if (partner === word || other?.aspect !== 'ongoing' || verb.partners.indexOf(partner) !== i) return false;
    return other.partners.includes(word) || shareDefinition(verb, other);
  });
  const alike = candidates.filter((partner) => shareDefinition(verb, verbs.get(partner)));
  return alike.find((partner) => word.endsWith(partner)) ?? alike[0] ?? candidates[0];
}

/** What the family file holds: each finished verb with its ongoing one (with się where Polish needs it), and each checked verb with -ся with its verb without, where the dictionary has both. */
export async function verbPartners(language, input) {
  const verbs = await readVerbs(language, input);
  const usual = new Map(USUAL[language].split(' ').map((pair) => pair.split(':')));
  for (const [word, partner] of usual) if (verbs.get(partner)?.aspect !== 'ongoing') throw new Error(`${partner}, the usual partner of ${word}, is not an ongoing verb`);
  const finished = {};
  for (const [word, verb] of [...verbs].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const partner = verb.aspect === 'finished' && !LEFT_OUT[language].includes(word) ? (usual.get(word) ?? partnerOf(word, verb, verbs)) : undefined;
    if (partner) finished[word] = language === 'pl' && WITH_SIE.has(word) ? `${partner} się` : partner;
  }
  const yourself = Object.fromEntries(
    YOURSELF[language]
      .split(' ')
      .filter((word) => verbs.has(word) && verbs.has(word.slice(0, -2)))
      .map((word) => [word, word.slice(0, -2)]),
  );
  return { finished, yourself };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [language, input] = process.argv.slice(2);
  if (!PARTNER_LANGUAGES.includes(language) || !input) {
    console.error('Usage: node tools/verb-partners.mjs <uk|ru|pl> <kaikki-export.jsonl>');
    process.exit(1);
  }
  const file = new URL(`../public/families/${language}.json.gz`, import.meta.url);
  const before = readFileSync(file);
  const data = { ...JSON.parse(gunzipSync(before)), ...(await verbPartners(language, input)) };
  const after = gzipSync(JSON.stringify(data), { level: 9 });
  writeFileSync(file, after);
  console.log(`${language}: ${Object.keys(data.finished).length} finished verbs; ${(before.length / 1024).toFixed(0)} -> ${(after.length / 1024).toFixed(0)} KB`);
}
