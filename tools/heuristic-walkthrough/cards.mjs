/**
 * The cards that each agent gets, one at a time. A card is what it reads (`text`), what it must answer (`answer`) and, in
 * the first pass, whether steps are written down on it (`steps`). Nobody can see a later card before the one at hand is
 * answered: the heuristics would otherwise steer the first pass, and a claim would steer whoever repeats it.
 */
import { AFTER_PRESS, BEFORE_PRESS, SEVERITIES } from './questions.mjs';

export const YES_NO = ['yes', 'no', 'cannot tell'];
/** More than yes and no: asked whether a principle holds, all evaluators of the first trial said no each time. */
export const HOW_FAR = ['everywhere I looked', 'mostly', 'mostly not', 'cannot tell'];
const TEXT = 'text';

const lines = (...parts) => parts.flat().join('\n');
const listed = (questions) => Object.entries(questions).map(([field, question]) => `- ${field}: ${question}`);

export const FORMS = {
  before: { see: TEXT, wouldDo: TEXT, expect: TEXT, sure: ['1', '2', '3', '4', '5'], ...fromQuestions(BEFORE_PRESS), why: TEXT },
  after: { happened: TEXT, asExpected: YES_NO, ...fromQuestions(AFTER_PRESS), why: TEXT },
  finding: { where: TEXT, steps: TEXT, saw: TEXT, expected: TEXT, matters: TEXT, against: TEXT, pictures: TEXT },
};

function fromQuestions(questions) {
  return Object.fromEntries(Object.keys(questions).map((field) => [field, YES_NO]));
}

const FINDING_GUIDE = `When something would get in the way of these users, write it down at once, as a finding:
- where: the screen and the part of it
- steps: the shortest way there from the first opening of the product, every press, as actions only ("press the second
  word of the page"), so that someone else can do it. Leave out what happened
- saw: what the screen showed. Only what can be seen or read in the pictures
- expected: what the users would have expected instead, and why they would
- matters: what it costs them
- against: the best reason to think that this is not a problem, or that you misread the picture
- pictures: the paths of the pictures that show it
One finding for each thing. If you meet the same thing again, do not write it twice. If you find out that you were wrong
or know more, send the whole finding again with "replaces": its number. "withdrawn" as the text of "saw" takes it back.
Look at the picture after your last press before you write that something worked or did not. Leave out how to change it and how
serious it is: others decide that. If you are unsure whether you read a picture right, zoom in before you write.`;

/** The same words for everyone who gets a card, whatever their part. */
const described = ({ product, users, situation }) => lines('THE PRODUCT', product, '', 'ITS USERS', users, '', 'WHEN THEY USE IT', situation);

export function evaluatorCards(plan, shuffled) {
  return [briefing(plan), ...plan.tasks.map(taskCard), exploring(), ...shuffled(plan.heuristics).map(heuristicCard), ending()];
}

function briefing(plan) {
  return {
    id: 'briefing',
    text: lines(
      'You are inspecting a product on behalf of its users. You are not one of them: you judge, step by step, what they would',
      'see, understand and be able to do. Several people do the same inspection, each alone.',
      '',
      described(plan),
      '',
      'HOW IT GOES',
      'First you do some tasks with the product, and answer the same few questions at every step. Then you look round freely.',
      'Nobody knows beforehand what you will find. "This works" and "this does not" are equally useful, and so is "I cannot tell".',
      'Judge only what you have seen on the device. Do not add what products like this usually get wrong or right.',
    ),
    answer: { knewAlready: 'text: what you knew about this product before you read this card, from anywhere. "Nothing" if so' },
  };
}

function taskCard(task, i) {
  return {
    id: `task-${i + 1}`,
    steps: true,
    text: lines(
      `TASK ${i + 1}`,
      task.goal,
      ...(task.matters ? ['', `For the users: ${task.matters}`] : []),
      '',
      'Find your own way. For every choice of what to do next:',
      '1. Look at the screen.',
      '2. Send /before, before you press. "wouldDo" is what the users would do, "expect" is what they would think happens, and',
      '   "sure" is how sure they would be, from 1 to 5. Answer for the users:',
      listed(BEFORE_PRESS).map((line) => `   ${line}`),
      '3. Press. Several presses that belong to one choice, such as typing a word or scrolling, are one step.',
      '4. Send /after:',
      listed(AFTER_PRESS).map((line) => `   ${line}`),
      'Each "why" names what on the screen made you say yes or no.',
      '',
      FINDING_GUIDE,
      '',
      'When the goal is reached, or the users would have given up, send /answer.',
    ),
    answer: { reached: YES_NO, shownBy: 'text: what on the screen shows it', gaveUp: ['yes', 'no'] },
  };
}

function exploring() {
  return {
    id: 'exploring',
    text: lines(
      'LOOKING ROUND',
      'The tasks are done. Now go where they did not take you. Open the places you have not seen, and use them as these users',
      'might. You need not write down every step any more.',
      '',
      FINDING_GUIDE,
    ),
    answer: { visited: 'text: the places you opened, and what you did there', notReached: 'text: what you saw but did not open' },
  };
}

function heuristicCard({ id, name, holds, fails, look }) {
  return {
    id: `heuristic-${id}`,
    text: lines(
      `LOOKING WITH ONE QUESTION: ${name}`,
      `It holds where ${holds}.`,
      `It does not hold where ${fails}.`,
      '',
      look,
      'Do this on the device now, also if you think you know the answer from before.',
      '',
      FINDING_GUIDE,
      '',
      'Then say how far it holds, counting the places where it does as carefully as those where it does not.',
    ),
    answer: { holds: HOW_FAR, didWhat: 'text: what you did on the device to find out', holdsWhere: 'text: where it holds, and what shows it', failsWhere: 'text: where it does not, and what shows it. "Nowhere I looked" if so' },
  };
}

function ending() {
  return {
    id: 'ending',
    text: 'THE END\nLast question. Did anything besides these cards and the device tell you something about the product, such as a file, a note or instructions you were given?',
    answer: { toldElsewhere: 'text: what, and from where. "Nothing" if so' },
  };
}

/** Two cards for each finding: the steps alone, and only then what the evaluator says they saw. */
export function checkerCards(plan, findings) {
  return findings.flatMap(({ key, finding }) => [
    {
      id: `repeat-${key}`,
      freshDevice: true,
      text: lines(
        described(plan),
        '',
        'DO THIS',
        'The device is as it was when the product was first opened. Look at the screen, and then do these steps:',
        finding.steps,
        '',
        'Look closely at this part when you get there:',
        finding.where,
        '',
        'Write down what the screen shows, as exactly as you can, and how long it took if the device says so. Do not say what',
        'you think of it. If a step cannot be done, say which one.',
      ),
      answer: { couldDoSteps: ['yes', 'no'], saw: TEXT, pictures: TEXT },
    },
    {
      id: `compare-${key}`,
      text: lines(
        'COMPARE',
        'Someone else did those steps too, and wrote:',
        `"${finding.saw}"`,
        '',
        'Is that what your pictures show? Look at them again. You may go on using the device to find out. "partly" is for when',
        'some of it is so. That you expected something else, or agree with their view, does not matter here: only whether it is so.',
      ),
      answer: { same: ['yes', 'partly', 'no', 'could not get there'], why: TEXT },
    },
  ]);
}

export function raterCards(plan, findings, shuffled) {
  return shuffled(findings).map(({ key, finding, checked }) => ({
    id: `rate-${key}`,
    text: lines(
      described(plan),
      '',
      'ONE OBSERVATION',
      `Where: ${finding.where}`,
      `After: ${finding.steps}`,
      `What the screen showed: ${finding.saw}`,
      `What someone else saw after the same steps: ${checked.saw}`,
      `Pictures: ${finding.pictures} ${checked.pictures}`,
      '',
      `Why it might matter: ${finding.matters}`,
      `Why it might not: ${finding.against}`,
      '',
      'Look at the pictures, and judge for the users described. Every number is a possible answer, 0 as much as 4.',
      Object.entries(SEVERITIES).map(([number, meaning]) => `${number}  ${meaning}`),
    ),
    answer: {
      howMany: ['none', 'few', 'some', 'most'],
      howHard: ['not at all', 'slows them', 'stops them', 'they lose something'],
      howOften: ['once, then they know', 'every time'],
      severity: Object.keys(SEVERITIES),
      why: TEXT,
    },
  }));
}
