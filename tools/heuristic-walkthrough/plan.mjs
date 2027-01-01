/** The plan of a walkthrough: who the users are, what they want to do, and which build is walked through. */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { HEURISTICS } from './questions.mjs';

const NEEDED = ['product', 'users', 'situation', 'tasks', 'device'];
const FEWEST_EVALUATORS = 3;

/** Words that tell an evaluator what to find, or what whoever wrote the plan thinks. */
const LEADING = /\b(problems?|bugs?|faults?|broken|issues?|errors?|confus\w+|unclear|hard to|difficult\w*|easy|easily|simply|just|new|redesign\w*|improved?|better|worse|test(?:s|ed|ing)?|should|intuitive\w*)\b/gi;
const QUOTED = /["“”][^"“”]+["“”]/g;
/** Text between tags, and the names given to buttons, in the source of the app. */
const LABELS = [/>\s*([A-Z][^<>{}\n]{2,40}?)\s*</g, /(?:aria-label|title|label)="([A-Z][^"]{2,40})"/g];

export function readPlan(file) {
  const plan = { evaluators: 4, heuristics: HEURISTICS, ...JSON.parse(readFileSync(file, 'utf8')) };
  const missing = NEEDED.filter((key) => !plan[key]?.length && typeof plan[key] !== 'object');
  if (missing.length) throw new Error(`the plan needs ${missing.join(', ')}; see docs/heuristic-walkthrough.md`);
  if (plan.evaluators < FEWEST_EVALUATORS) throw new Error(`at least ${FEWEST_EVALUATORS} evaluators are needed: one alone misses most of what there is to find`);
  for (const key of ['version', 'dictionary', 'storage', 'files']) {
    if (plan.device[key]) plan.device[key] = resolve(dirname(file), plan.device[key]);
  }
  return plan;
}

function sourceFiles(folder) {
  return readdirSync(folder, { recursive: true }).filter((name) => /\.tsx$/.test(name)).map((name) => join(folder, name));
}

export function labelsInSource(text) {
  return LABELS.flatMap((pattern) => [...text.matchAll(pattern)].map((match) => match[1].trim()));
}

export function labelsOfApp(folder) {
  return new Set(sourceFiles(folder).flatMap((file) => labelsInSource(readFileSync(file, 'utf8'))));
}

const LONG_LABEL_WORDS = 3;

/** A long label gives itself away in any case, a shorter one only when written as the label is. */
function namesLabel(text, label) {
  if (label.split(' ').length >= LONG_LABEL_WORDS) return text.toLowerCase().includes(label.toLowerCase());
  return new RegExp(`(?<=[a-z,] )${label.replace(/[^\w\s]/g, '\\$&')}\\b`).test(text);
}

/** What in the plan could tell an evaluator what to find or where to press. */
export function leadingWords(plan, labels = []) {
  const shown = { product: plan.product, users: plan.users, situation: plan.situation };
  plan.tasks.forEach((task, i) => (shown[`task ${i + 1}`] = `${task.goal} ${task.matters ?? ''}`));
  return Object.entries(shown).flatMap(([place, text]) => [
    ...[...text.matchAll(LEADING)].map(([word]) => `${place}: "${word}" tells the evaluators what to expect`),
    ...[...text.matchAll(QUOTED)].map(([quote]) => `${place}: ${quote} may stand on the screen`),
    ...[...labels].filter((label) => !plan.product.startsWith(label) && namesLabel(text, label)).map((label) => `${place}: "${label}" stands on a button or a heading`),
  ]);
}
