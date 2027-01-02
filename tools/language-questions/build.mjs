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
  forms: () => offered(Object.keys(json('public/forms/tables.json').languages)),
  paradigms: () => LANGUAGES.filter((language) => existsSync(join(ROOT, `public/forms/paradigms.${language}.txt.gz`))),
  families: () => offered(Object.keys(json('src/app/language-files.json').families)),
  dictionaries: () => offered(Object.keys(json('src/app/language-files.json').dictionaries)),
  voices: () => offered(Object.keys(json('src/voice/voices.json').languages)),
  translation: () => LANGUAGES.filter((language) => `${language}en` in json('src/translate/models.json').pairs),
  'word classes': () => [...languagesInFolder('src/dictionary/word-types'), ...languagesInFolder('src/text/word-class')],
};

/** The descriptions in src/languages/, by language, both halves in one. */
async function readDescriptions() {
  const load = async (file) => {
    const { output } = await build({ input: join(ROOT, 'src/languages', file), write: false });
    return import(`data:text/javascript;base64,${Buffer.from(output[0].code).toString('base64')}`);
  };
  const [{ descriptionOf }, { readingDescriptionOf }] = [await load('all.ts'), await load('reading/all.ts')];
  return new Map(LANGUAGES.map((language) => [language, { ...descriptionOf(language), ...readingDescriptionOf(language) }]));
}
const descriptions = await readDescriptions();

/** A description's answer to a question: 'yes', 'no' or 'not checked'; words, a name or a measured "yes" are a yes. */
function describedAnswer({ goesIn, noIs = 'no' }, language) {
  const [area, field] = goesIn.split('.');
  const written = descriptions.get(language)[area][field];
  const answer = written.measured ? written.value : written;
  if (answer === 'not checked') return answer;
  return answer === noIs ? 'no' : 'yes';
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

function answersTo(question, byName) {
  const read = (id) => offered(id.split('+').flatMap((one) => codesOf(byName.get(one) ?? [])));
  const listed = (question.lists ?? []).flatMap(read);
  const known = [...listed, ...(question.goesIn ? describedAs(question, 'yes') : []), ...(question.data ? fromData(question.data) : [])];
  const nothingElse = !question.lists && !question.goesIn && !question.data;
  const languages = question.yes ?? (nothingElse ? (question.places ?? []).flatMap(read) : known);
  return offered([...languages, ...Object.keys(question.own ?? {})]);
}

const placesOf = (question) => [...(question.lists ?? []).flatMap((id) => id.split('+')), ...(question.places ?? [])];

/** The places of a question that the scan doesn't find. */
const foundByHand = (question) => question.alsoIn ?? [];
const ownFilesOf = (question) => Object.values(question.own ?? {}).flat();

/** What is in the code and unsorted, and what is sorted and gone from the code. */
function outOfStep(byName) {
  const sorted = new Set([...AREAS.flatMap(({ questions }) => questions.flatMap(placesOf)), ...ABOUT_ENGLISH_DEFINITIONS, ...NOT_A_LANGUAGE]);
  const unsorted = [...byName.keys()].filter((id) => !sorted.has(id) && !ownersOf(id));
  const gone = [...sorted].filter((id) => !byName.has(id));
  const asked = AREAS.flatMap(({ questions }) => questions);
  const goneByHand = [...asked.flatMap(foundByHand).filter((id) => !codeAt(id)), ...asked.flatMap(ownFilesOf).filter((file) => !existsSync(join(ROOT, 'src', file)))];
  return { unsorted, gone: [...gone, ...goneByHand] };
}

function read() {
  const byName = placesByName(scan(ROOT));
  const areas = AREAS.map(({ area, questions }) => ({
    area,
    questions: questions.map((question) => {
      const languages = answersTo(question, byName);
      return { ...question, languages, notChecked: question.goesIn ? describedAs(question, 'not checked') : [], from: [...placesOf(question), ...foundByHand(question), ...ownFilesOf(question)] };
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
    '<details><summary>Where the code asks, and which field of the descriptions has the answer</summary>',
    '',
    ...asked.map((question) => `- ${question.ask} ${question.goesIn ? `Answered in \`${question.goesIn}\`. Also asked` : `Not in the descriptions: ${question.staysOut} Asked`} in ${question.from.map((id) => `\`${id}\``).join(', ') || (question.goesIn ? 'no other place' : 'the file list')}${question.data ? `; data: \`${question.data}\`` : ''}${question.note ? ` ${question.note}` : ''}`),
    '',
    '</details>',
    '',
  ].join('\n'));
  return [
    '# What the code asks about each language',
    '',
    'Made by `node tools/language-questions/build.mjs`. Don’t edit it by hand: the questions are in `tools/language-questions/questions.mjs`.',
    '',
    `The code asks ${questions.length} questions about a language, in ${places} places in ${files.length} files. Files that belong to one language are not counted; they are listed at the end.`,
    '',
    'A dot means yes, or that the language has words, steps or files for it. A question mark means that nobody has looked, and an empty cell means no. Where the answer is not in the descriptions in `src/languages/`, an empty cell can also mean that nobody has looked.',
    '',
    ...tables,
    '## Files that belong to one language',
    '',
    ...own.filter(({ files: mine }) => mine.length > 0).map(({ language, files: mine }) => `- ${language}: ${mine.map((file) => `\`${file}\``).join(', ')}`),
    '',
  ].join('\n');
}

const table = read();
const problems = [...table.unsorted.map((id) => `Not sorted in questions.mjs: ${id}`), ...table.gone.map((id) => `No longer in the code: ${id}`)];
if (process.argv.includes('--json')) console.log(JSON.stringify(table));
else {
  if (!process.argv.includes('--count')) writeFileSync(join(ROOT, 'docs/language-questions.md'), page(table));
  console.log(`${table.files.length} files ask which language it is, in ${table.places} places.`);
}
for (const problem of problems) console.error(problem);
if (problems.length > 0) process.exitCode = 1;
