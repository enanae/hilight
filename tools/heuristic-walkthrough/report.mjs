/** The report of a walkthrough, in Markdown: what was found, how sure it is, and what was not looked at. */
import { HOW_FAR } from './cards.mjs';
import { agentsOf, answersOf, checksOf, findingsOf, isTakenFurther, pressesInTasks, readGroups, wasSeenAgain } from './record.mjs';

export function median(numbers) {
  const sorted = numbers.toSorted((one, other) => one - other);
  const middle = sorted.length / 2;
  return sorted.length % 2 ? sorted[Math.floor(middle)] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/**
 * How alike the evaluators' findings are: of what either of two found, how much both found, averaged over every two of
 * them (the any-two agreement of Hertzum and Jacobsen). Low is usual, also among people.
 */
export function agreement(finders, evaluators) {
  const shares = [];
  evaluators.forEach((one, i) => {
    for (const other of evaluators.slice(i + 1)) {
      const either = finders.filter((by) => by.has(one) || by.has(other)).length;
      if (either) shares.push(finders.filter((by) => by.has(one) && by.has(other)).length / either);
    }
  });
  return shares.length ? shares.reduce((sum, share) => sum + share, 0) / shares.length : null;
}

/** A folder that holds only findings we invented has no answers, and is not counted as an evaluator. */
const hasAnswered = ({ entries }) => entries.some(({ kind }) => kind === 'answer');
const finderOf = (key) => key.split('/')[0];
const inTable = (text) => String(text).replaceAll('|', '\\|').replaceAll('\n', ' ');
const row = (...cells) => `| ${cells.map(inTable).join(' | ')} |`;
const table = (heads, rows) => [row(...heads), row(...heads.map(() => '---')), ...rows.map((cells) => row(...cells))].join('\n');

function rated(record, groups) {
  const raters = agentsOf(record, 'rater').map(answersOf);
  const checks = checksOf(record);
  return groups.map((group) => {
    const ratings = raters.map((answers) => answers[`rate-${group.key}`]).filter(Boolean);
    const severities = ratings.map(({ severity }) => Number(severity));
    return { ...group, check: checks[group.key], ratings, severities, severity: severities.length ? median(severities) : null, finders: new Set(group.findings.map(finderOf)) };
  });
}

function problem(group, count, findings) {
  const { finding, check, severities, severity, ratings } = group;
  return [
    `### ${group.title}`,
    `Severity ${severity} of 4 (given: ${severities.join(', ')}). Found by ${group.finders.size} of ${count}. ${check.same === 'partly' ? `Partly seen again: ${check.why}` : 'Seen again by someone who was told only the steps.'}`,
    ...(group.decided ? [`**Decided earlier:** ${group.decided}`] : []),
    `- Where: ${finding.where}`,
    `- Steps: ${finding.steps}`,
    `- On the screen: ${finding.saw}`,
    `- Expected: ${finding.expected}`,
    `- Why it matters: ${finding.matters}`,
    `- What speaks against it: ${finding.against}`,
    `- The raters: ${ratings.map(({ why }) => why).join(' / ')}`,
    `- Written down on: ${group.findings.map((key) => `${findings.get(key).card} (${key})`).join(', ')}`,
  ].join('\n');
}

function tasksTable(plan, evaluators) {
  const rows = plan.tasks.map((task, i) => [task.goal, ...evaluators.map((evaluator) => reachedBy(answersOf(evaluator)[`task-${i + 1}`]))]);
  return table(['Task', ...evaluators.map(({ name }) => name)], rows);
}

const reachedBy = (answer) => (answer ? `${answer.reached}${answer.gaveUp === 'yes' ? ', gave up' : ''}` : 'not done');

function heuristicsTable(plan, evaluators) {
  const answers = evaluators.map(answersOf);
  return table(['Heuristic', ...HOW_FAR], plan.heuristics.map(({ id, name }) => {
    const given = answers.map((answer) => answer[`heuristic-${id}`]?.holds);
    return [name, ...HOW_FAR.map((value) => given.filter((one) => one === value).length)];
  }));
}

function howTheyWorked(record, evaluators) {
  return table(['Evaluator', 'Presses in the tasks', 'Steps with what they expected first', 'Knew before', 'Was told elsewhere', 'Did not open'], evaluators.map((evaluator) => {
    const { presses, steps } = pressesInTasks(record, evaluator);
    const answers = answersOf(evaluator);
    return [evaluator.name, presses, steps, answers.briefing?.knewAlready ?? '', answers.ending?.toldElsewhere ?? 'did not finish', answers.exploring?.notReached ?? ''];
  }));
}

export function report(record, plan) {
  const writers = agentsOf(record, 'evaluator');
  const findings = findingsOf(writers);
  const evaluators = writers.filter(hasAnswered);
  const groups = rated(record, readGroups(record, findings));
  const seenAgain = groups.filter(({ check, severity }) => wasSeenAgain(check) && severity !== null);
  const problems = seenAgain.filter(({ severity }) => severity > 0).toSorted((one, other) => other.severity - one.severity || other.finders.size - one.finders.size);
  const alike = agreement(groups.filter(isTakenFurther).map(({ finders }) => finders), evaluators.map(({ name }) => name));
  const others = groups.filter((group) => !problems.includes(group));
  return [
    '# Heuristic walkthrough',
    `${evaluators.length} Claude agents inspected the product, each alone. They are not users: nothing here says how many people would meet a problem. ${findings.size} findings were put together into ${groups.length}. ${problems.length} of these were seen again from the steps alone and rated as a problem.`,
    '## Problems, the most serious first',
    ...problems.map((group) => problem(group, evaluators.length, findings)),
    '## Written down, but not counted as problems',
    table(['What', 'Why not', 'Found by'], others.map((group) => [group.title, whyNot(group), group.finders.size])),
    '## The tasks',
    tasksTable(plan, evaluators),
    '## The heuristics',
    heuristicsTable(plan, evaluators),
    '## How the evaluators worked',
    howTheyWorked(record, evaluators),
    alike === null ? '' : `Two evaluators shared ${Math.round(alike * 100)} of 100 findings on average, counted among those that were taken further. Among people it is between 5 and 65 (Hertzum and Jacobsen), so a problem found by one evaluator is not less real, and there are more that nobody found.`,
  ].join('\n\n');
}

function whyNot({ check, severity, leftOut }) {
  if (leftOut) return `left out: ${leftOut}`;
  if (!check) return 'nobody has tried to see it again';
  if (!wasSeenAgain(check)) return `not seen again: ${check.why}`;
  return severity === null ? 'not rated yet' : 'the raters did not think it a problem for these users';
}
