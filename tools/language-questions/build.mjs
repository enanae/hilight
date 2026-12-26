/**
 * Writes docs/language-questions.md: every question HiLight's code asks about a language, and each language's answer.
 *
 *   node tools/language-questions/build.mjs           write the page
 *   node tools/language-questions/build.mjs --count   only say how many files still ask which language it is
 *   node tools/language-questions/build.mjs --json    print the table as JSON
 *
 * scan.mjs finds the places in src/ that ask; questions.mjs says what each one wants to know. A place that is in the
 * code and not in questions.mjs, or the other way round, is named in the output and makes the command fail, so that
 * the page can't quietly fall behind the code.
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'rolldown';
import { ABOUT_ENGLISH_DEFINITIONS, AREAS, NOT_A_LANGUAGE, OWN_FILES } from './questions.mjs';
import { LANGUAGES, placeId, scan } from './scan.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));

/** HiLight reads both kinds of Norwegian as one language, and Chinese in both scripts as one. */
const asOffered = (code) => (code === 'no' || code === 'nn' ? 'nb' : code.toLowerCase().split('-')[0]);
const offered = (codes) => LANGUAGES.filter((language) => codes.some((code) => asOffered(code) === language));

const json = (path) => JSON.parse(readFileSync(join(ROOT, path), 'utf8'));
const languagesInFolder = (path) => offered(readdirSync(join(ROOT, path)).flatMap((name) => /(?:^|-)([a-z]{2})(?:-[a-z]+)?\.txt$/u.exec(name)?.[1] ?? []));

/** What the data files say, for the questions they answer. */
const DATA = {
  forms: () => offered(Object.keys(json('public/forms/index.json').languages)),
  paradigms: () => LANGUAGES.filter((language) => existsSync(join(ROOT, `public/forms/paradigms.${language}.txt.gz`))),
  families: () => offered(Object.keys(json('src/app/language-files.json').families)),
  dictionaries: () => offered(Object.keys(json('src/app/language-files.json').dictionaries)),
  voices: () => offered(Object.keys(json('src/voice/voices.json').languages)),
  translation: () => LANGUAGES.filter((language) => `${language}en` in json('src/translate/models.json').pairs),
  'word classes': () => [...languagesInFolder('src/dictionary/word-types'), ...languagesInFolder('src/text/word-class')],
  // The table in text/script.ts gives each alphabet its language as a value, which the scan doesn't read.
  alphabet: () => ['ko', 'ja', 'zh', 'ar', 'ru', 'uk', 'hi', 'th'],
};

/** The descriptions in src/languages/, by language. */
async function readDescriptions() {
  const { output } = await build({ input: join(ROOT, 'src/languages/all.ts'), write: false });
  const { descriptionOf } = await import(`data:text/javascript;base64,${Buffer.from(output[0].code).toString('base64')}`);
  return new Map(LANGUAGES.map((language) => [language, descriptionOf(language)]));
}
const descriptions = await readDescriptions();

/** A description's answer to a question that has moved there: 'yes', 'no' or 'not checked'; words, a name or a measured "yes" are a yes. */
function describedAnswer({ goesIn, described }, language) {
  const [area, field] = goesIn.split('.');
  const written = descriptions.get(language)[area][field];
  const answer = written.measured ? written.value : written;
  if (answer === 'not checked') return answer;
  return (answer === 'no') === (described === 'no') ? 'yes' : 'no';
}
const describedAs = (question, answer) => LANGUAGES.filter((language) => describedAnswer(question, language) === answer);

const fromData = (name) => (DATA[name] ? DATA[name]() : languagesInFolder(name));

const ownersOf = (file) => OWN_FILES.find(([pattern]) => pattern.test(file))?.[1] ?? null;

/** The places in the code by name, each with the languages it names. */
function placesByName(found) {
  const byName = new Map();
  for (const place of found) byName.set(placeId(place), [...(byName.get(placeId(place)) ?? []), place]);
  return byName;
}

/** The languages a place names; a language only passed on to another function counts where there is nothing else. */
function codesOf(places) {
  const telling = places.filter((place) => place.kind !== 'named');
  return offered((telling.length > 0 ? telling : places).flatMap((place) => place.codes));
}

const declaration = (file, owner) => new RegExp(`(?:const|function) ${owner}\\b[\\s\\S]*?\\n(?=\\S|$)(?:[)}\\]].*\\n)?`, 'u').exec(readFileSync(join(ROOT, 'src', file), 'utf8'))?.[0];

/** The code of a place the scan doesn't find, by its name; undefined when it is gone. */
function codeAt(id) {
  const [file, owner] = id.split('#');
  return existsSync(join(ROOT, 'src', file)) ? declaration(file, owner) : undefined;
}

/** The languages whose word, one of `sought`, is in the pattern at `id`. */
const languagesInPattern = (id, sought) => LANGUAGES.filter((language) => sought[language] && new RegExp(`[(|:^]${sought[language]}`, 'u').test(codeAt(id) ?? ''));

function answersTo(question, byName) {
  const read = (id) => offered(id.split('+').flatMap((one) => codesOf(byName.get(one) ?? [])));
  const without = (languages) => LANGUAGES.filter((language) => !languages.includes(language));
  const lists = (question.lists ?? []).map((id) => (id.startsWith('!') ? { id: id.slice(1), languages: without(read(id.slice(1))) } : { id, languages: read(id) }));
  if (question.described) lists.unshift({ id: `languages/*.ts#${question.goesIn}`, languages: describedAs(question, 'yes') });
  if (question.data) lists.push({ id: question.data, languages: fromData(question.data) });
  for (const id of question.patterns ?? []) lists.push({ id, languages: languagesInPattern(id, question.sought) });
  const languages = question.yes ?? (lists.length > 0 ? lists.flatMap((list) => list.languages) : (question.places ?? []).flatMap(read));
  return { languages: offered([...languages, ...Object.keys(question.own ?? {})]), lists };
}

/** Languages that some of a question's lists have and others lack. */
function differences(lists) {
  if (lists.length < 2) return [];
  return LANGUAGES.filter((language) => new Set(lists.map((list) => list.languages.includes(language))).size > 1).map((language) => ({
    language,
    yes: lists.filter((list) => list.languages.includes(language)).map((list) => list.id),
    no: lists.filter((list) => !list.languages.includes(language)).map((list) => list.id),
  }));
}

const placesOf = (question) => [...(question.lists ?? []).flatMap((id) => id.replace('!', '').split('+')), ...(question.places ?? [])];

/** The places of a question that the scan doesn't find. */
const foundByHand = (question) => [...(question.patterns ?? []), ...(question.alsoIn ?? [])];
const ownFilesOf = (question) => Object.values(question.own ?? {}).flat();

/** What is in the code and unsorted, and what is sorted and gone from the code. */
function outOfStep(byName) {
  const sorted = new Set([...AREAS.flatMap(({ questions }) => questions.flatMap(placesOf)), ...ABOUT_ENGLISH_DEFINITIONS, ...NOT_A_LANGUAGE]);
  const unsorted = [...byName.keys()].filter((id) => !sorted.has(id) && !ownersOf(id));
  const gone = [...sorted].filter((id) => !byName.has(id));
  const asked = AREAS.flatMap(({ questions }) => questions);
  const goneByHand = [...asked.flatMap(foundByHand).filter((id) => !codeAt(id)), ...asked.flatMap(ownFilesOf).filter((file) => !existsSync(join(ROOT, 'src', file)))];
  const shape = readFileSync(join(ROOT, 'docs/language-description/shape.ts'), 'utf8');
  const noField = asked.filter(({ goesIn, described }) => goesIn && !described && !new RegExp(`\\b${goesIn.split('.')[1]}: `, 'u').test(shape)).map(({ goesIn }) => goesIn);
  return { unsorted, noField, gone: [...gone, ...goneByHand] };
}

function read() {
  const byName = placesByName(scan(ROOT));
  const areas = AREAS.map(({ area, questions }) => ({
    area,
    questions: questions.map((question) => {
      const { languages, lists } = answersTo(question, byName);
      return { ...question, languages, notChecked: question.described ? describedAs(question, 'not checked') : [], differ: differences(lists), from: [...placesOf(question), ...foundByHand(question), ...ownFilesOf(question)] };
    }),
  }));
  const ignored = new Set(NOT_A_LANGUAGE);
  const asking = [...byName].filter(([id, places]) => !ignored.has(id) && !ownersOf(id) && places.some((place) => place.kind !== 'folder'));
  const files = new Set(asking.map(([id]) => id.split('#')[0]));
  const own = LANGUAGES.map((language) => ({ language, files: ownFiles(language) }));
  return { areas, own, files: [...files], places: asking.length, ...outOfStep(byName) };
}

const allFiles = readdirSync(join(ROOT, 'src'), { recursive: true }).filter((file) => /\.tsx?$/u.test(file)).sort();
const ownFiles = (language) => allFiles.filter((file) => ownersOf(file)?.includes(language));

const cellOf = ({ languages, notChecked }, language) => (languages.includes(language) ? '●' : notChecked.includes(language) ? '?' : '');

const KIND = { setting: 'setting', words: 'words', code: 'own steps', file: 'file', measured: 'measured' };

function page({ areas, own, files, places }) {
  const questions = areas.flatMap((area) => area.questions);
  const row = (cells) => `| ${cells.join(' | ')} |`;
  const tables = areas.map(({ area, questions: asked }) => [
    `## ${area}`,
    '',
    row(['Question', 'Answer is', ...LANGUAGES]),
    row(['---', '---', ...LANGUAGES.map(() => ':-:')]),
    ...asked.map((question) => row([question.ask, KIND[question.answer], ...LANGUAGES.map((language) => cellOf(question, language))])),
    '',
    '<details><summary>Where the code asks, and where the answer goes in a description of a language</summary>',
    '',
    ...asked.map((question) => `- ${question.ask} ${question.goesIn ? `Goes in \`${question.goesIn}\`.` : `Stays out of the description: ${question.staysOut}`} ${question.described ? 'Answered there now. Also asked' : 'Asked'} in ${question.from.map((id) => `\`${id}\``).join(', ') || (question.described ? 'no other place' : 'the file list')}${question.data ? `; data: \`${question.data}\`` : ''}${question.note ? ` ${question.note}` : ''}`),
    '',
    '</details>',
    '',
  ].join('\n'));
  const differing = questions.filter((question) => question.differ.length > 0);
  return [
    '# What the code asks about each language',
    '',
    'Made by `node tools/language-questions/build.mjs`. Don’t edit it by hand: the questions are in `tools/language-questions/questions.mjs`.',
    '',
    `The code asks ${questions.length} questions about a language, in ${places} places in ${files.length} files. Files that belong to one language are not counted; they are listed at the end.`,
    '',
    'A dot means yes, or that the language has words, steps or files for it. An empty cell means no, or that nobody has looked yet: the code doesn’t tell the two apart. Where the answer has moved to the descriptions in `src/languages/`, a question mark means that nobody has looked, and an empty cell means no.',
    '',
    ...tables,
    '## Where two lists answer the same question differently',
    '',
    'Some of these are meant. Each is worth a look before the lists become one.',
    '',
    ...differing.flatMap((question) => [`- **${question.ask}**`, ...question.differ.map(({ language, yes, no }) => `  - ${language}: yes in ${yes.map((id) => `\`${id}\``).join(', ')}; no in ${no.map((id) => `\`${id}\``).join(', ')}`)]),
    '',
    '## Files that belong to one language',
    '',
    ...own.filter(({ files: mine }) => mine.length > 0).map(({ language, files: mine }) => `- ${language}: ${mine.map((file) => `\`${file}\``).join(', ')}`),
    '',
  ].join('\n');
}

const table = read();
const problems = [...table.unsorted.map((id) => `Not sorted in questions.mjs: ${id}`), ...table.gone.map((id) => `No longer in the code: ${id}`), ...table.noField.map((field) => `Not in docs/language-description/shape.ts: ${field}`)];
if (process.argv.includes('--json')) console.log(JSON.stringify(table));
else {
  if (!process.argv.includes('--count')) writeFileSync(join(ROOT, 'docs/language-questions.md'), page(table));
  console.log(`${table.files.length} files ask which language it is, in ${table.places} places.`);
}
for (const problem of problems) console.error(problem);
if (problems.length > 0) process.exitCode = 1;
