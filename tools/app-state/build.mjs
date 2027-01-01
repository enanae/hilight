/**
 * Writes docs/app-state.md: everything HiLight keeps track of, by the question it answers, the worst first.
 *
 *   node tools/app-state/build.mjs           write the page
 *   node tools/app-state/build.mjs --count   only say how many things there are and how many questions have one answer
 *   node tools/app-state/build.mjs --json    print the table as JSON
 *
 * scan.mjs finds what is kept in src/; questions.mjs says what each one is for. Something that is in the code and not
 * in questions.mjs, or the other way round, is named in the output and makes the command fail, so that the page can't
 * quietly fall behind the code.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { QUESTIONS } from './questions.mjs';
import { scan } from './scan.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));

/** The worst first. */
const AGREE = {
  fault: 'Goes wrong for a reader now',
  open: 'Can differ, and is not settled yet',
  fixed: 'Went wrong, and is put right',
  meant: 'Can differ, and should',
  one: 'Has one answer',
};

const matches = (pattern, id) => (pattern.endsWith('*') ? id.startsWith(pattern.slice(0, -1)) : id === pattern);
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function read() {
  const found = scan(ROOT);
  const patterns = QUESTIONS.flatMap(({ kept }) => kept);
  const sorted = (id) => patterns.filter((pattern) => matches(pattern, id));
  const questions = QUESTIONS.map((question) => {
    const kept = found.filter(({ id }) => question.kept.some((pattern) => matches(pattern, id)));
    const filesOf = (field) => [...new Set(kept.filter(({ kind }) => kind === 'memory').flatMap((one) => one[field]))].sort();
    return { ...question, kept, changedIn: filesOf('changes'), readIn: filesOf('reads') };
  });
  const problems = [
    ...found.filter(({ id }) => sorted(id).length === 0).map(({ id }) => `Not sorted in questions.mjs: ${id}`),
    ...found.filter(({ id }) => sorted(id).length > 1).map(({ id }) => `Sorted twice in questions.mjs: ${id}`),
    ...patterns.filter((pattern) => !found.some(({ id }) => matches(pattern, id))).map((pattern) => `No longer in the code: ${pattern}`),
  ];
  return { found, questions, problems };
}

const inFiles = (files) => (files.length === 0 ? 'none found' : `${count(files.length, 'file')}`);

function block(question) {
  const { ask, how, notices, home, done, since, kept, changedIn, readIn } = question;
  const memory = kept.filter(({ kind }) => kind === 'memory');
  const device = kept.filter(({ kind }) => kind === 'device');
  return [
    `### ${ask}`,
    '',
    `- **Kept in:** ${count(memory.length, 'value')} in memory and ${count(device.length, 'name')} on the device.`,
    `- **Changed in:** ${inFiles(changedIn)}. **Read in:** ${inFiles(readIn)}.`,
    `- **Can two places disagree?** ${since ? `Until ${since}. ` : ''}${how}`,
    ...(notices ? [`- **What a reader ${since ? 'noticed' : 'would notice'}:** ${notices}`] : []),
    `- **${done ? 'Its one home' : 'The home it is to have'}:** ${home}`,
    '',
    '<details><summary>Everything that holds it</summary>',
    '',
    ...memory.map(({ id, changes, reads }) => `- \`${id}\`: changed in ${count(changes.length, 'file')}, read in ${count(reads.length, 'file')}`),
    ...device.map(({ id, reads }) => `- \`${id}\` on the device: named in ${reads.map((file) => `\`${file}\``).join(', ')}`),
    '',
    '</details>',
    '',
  ].join('\n');
}

function page({ found, questions }) {
  const inMemory = found.filter(({ kind }) => kind === 'memory').length;
  return [
    '# What HiLight keeps track of',
    '',
    'Made by `node tools/app-state/build.mjs`. Don’t edit it by hand: the questions are in `tools/app-state/questions.mjs`.',
    '',
    `HiLight keeps ${count(found.length, 'thing')}: ${inMemory} values in memory that screens follow, and ${found.length - inMemory} names on the device. They answer ${count(questions.length, 'question')}.`,
    '',
    'The rule: each question has one place that answers it. A screen asks that place, and does not work the answer out again.',
    '',
    'Not in the table: a value one file keeps to itself and no screen follows, such as a result kept to save work. A value that is changed only through a function shows as changed in no file but its own.',
    '',
    ...Object.entries(AGREE).flatMap(([agree, title]) => {
      const these = questions.filter((question) => question.agree === agree);
      return these.length === 0 ? [] : [`## ${title}`, '', ...these.map(block)];
    }),
  ].join('\n');
}

const table = read();
if (process.argv.includes('--json')) console.log(JSON.stringify(table));
else {
  if (!process.argv.includes('--count')) writeFileSync(join(ROOT, 'docs/app-state.md'), page(table));
  const done = table.questions.filter((question) => question.done).length;
  console.log(`${table.found.length} things kept, for ${table.questions.length} questions; ${done} have their one home.`);
}
for (const problem of table.problems) console.error(problem);
if (table.problems.length > 0) process.exitCode = 1;
