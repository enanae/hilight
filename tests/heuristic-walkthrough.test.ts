import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
// @ts-expect-error: a plain JavaScript tool, without types
import { checkerCards, evaluatorCards, raterCards } from '../tools/heuristic-walkthrough/cards.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { Desk, openDesks } from '../tools/heuristic-walkthrough/desk.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { labelsInSource, leadingWords } from '../tools/heuristic-walkthrough/plan.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { HEURISTICS } from '../tools/heuristic-walkthrough/questions.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { faultsInGroups, findingsOf, pressesInTasks } from '../tools/heuristic-walkthrough/record.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { agreement, median, report } from '../tools/heuristic-walkthrough/report.mjs';

const asTheyAre = <T>(items: T[]) => items;
const plan = {
  product: 'Reader, an app for reading.',
  users: 'People who learn Spanish.',
  situation: 'On a bus.',
  tasks: [{ goal: 'Find a story.' }, { goal: 'Keep a word.' }],
  heuristics: HEURISTICS,
};
const finding = { where: 'the list', steps: 'press the first row', saw: 'an empty page', expected: 'the story', matters: 'they cannot read', against: 'it may be slow', pictures: '/1.png' };
const before = { see: 'a list', wouldDo: 'press a row', expect: 'a story', sure: '4', knowsWhatToDo: 'yes', seesControl: 'yes', understandsControl: 'no', why: 'rows' };
const after = { happened: 'a story', asExpected: 'yes', seesProgress: 'yes', why: 'title' };
const reached = { reached: 'yes', shownBy: 'the title', gaveUp: 'no' };

let folder: string;
beforeEach(() => (folder = mkdtempSync(join(tmpdir(), 'walkthrough-'))));
afterEach(() => rmSync(folder, { recursive: true }));

const deskFor = (cards: object[], name = 'evaluator-1') => new Desk({ folder: join(folder, name), cards });

describe('the plan', () => {
  it('is searched for words that say what to find or where to press', () => {
    const leading = { ...plan, tasks: [{ goal: 'Open Vocabulary and see whether the new list is confusing.' }] };
    const found = leadingWords(leading, ['Vocabulary', 'Reader']);
    expect(found).toHaveLength(3);
    expect(found.join()).toMatch(/"new".*"confusing".*"Vocabulary" stands on a button/);
  });

  it('may use ordinary words', () => {
    expect(leadingWords(plan, ['Start reading', 'Story'])).toEqual([]);
  });

  it('is compared with the text on the buttons and headings of the app', () => {
    expect(labelsInSource('<h2>Sort words</h2><button aria-label="Next word" class="Big">')).toEqual(['Sort words', 'Next word']);
  });
});

describe('the cards of an evaluator', () => {
  it('ask about all tasks before the first heuristic is named', () => {
    const ids = evaluatorCards(plan, asTheyAre).map(({ id }: { id: string }) => id);
    expect(ids.slice(0, 5)).toEqual(['briefing', 'task-1', 'task-2', 'exploring', 'heuristic-status']);
    expect(ids).toHaveLength(2 + 2 + 1 + HEURISTICS.length);
  });
});

describe('the cards of a checker', () => {
  it('show the steps first, and what was claimed only on the next card', () => {
    const [repeat, compare] = checkerCards(plan, [{ key: 'evaluator-1-1', finding }]);
    expect(repeat.text).toContain('press the first row');
    expect(repeat.text).not.toContain('an empty page');
    expect(repeat.text).not.toContain('the story');
    expect(compare.text).toContain('an empty page');
  });
});

describe('the cards of a rater', () => {
  it('say what speaks for and against, but not how many found it', () => {
    const [card] = raterCards(plan, [{ key: 'k', title: 'Our title', finders: 3, finding, checked: { saw: 'white', pictures: '/2.png' } }], asTheyAre);
    expect(card.text).toContain('they cannot read');
    expect(card.text).toContain('it may be slow');
    expect(card.text).not.toMatch(/Our title|evaluator/);
  });
});

describe('a desk', () => {
  it('takes what happened only after what was expected', async () => {
    const desk = deskFor(evaluatorCards(plan, asTheyAre));
    await desk.answer({ knewAlready: 'Nothing' });
    expect(() => desk.after(after)).toThrow(/before you press/);
    await expect(desk.answer(reached)).rejects.toThrow(/No step/);
    desk.before(before);
    expect(() => desk.before(before)).toThrow(/what happened/);
    desk.after(after);
    expect(await desk.answer(reached)).toContain('TASK 2');
  });

  it('says what is missing in an answer', () => {
    const desk = deskFor([{ id: 'task-1', steps: true, text: '', answer: {} }]);
    expect(() => desk.before({ ...before, sure: '9', why: ' ' })).toThrow(/"sure" must be one of.*"why" is missing/);
  });

  it('lets an agent correct a finding, take it back, and correct an earlier answer', async () => {
    const desk = deskFor(evaluatorCards(plan, asTheyAre));
    await desk.answer({ knewAlready: 'Nothing' });
    desk.finding(finding);
    desk.finding(finding);
    desk.finding({ ...finding, saw: 'a page with one line', replaces: 1 });
    desk.finding({ ...finding, saw: 'withdrawn', replaces: 2 });
    desk.correct({ card: 1, knewAlready: 'A little' });
    const entries = readFileSync(desk.file, 'utf8').trim().split('\n').map((line) => JSON.parse(line));
    const findings = findingsOf([{ name: 'evaluator-1', entries }]);
    expect([...findings.values()].map(({ saw }) => saw)).toEqual(['a page with one line']);
    expect(entries.at(-1)).toMatchObject({ card: 'briefing', knewAlready: 'A little' });
  });

  it('is served at an address of its own', async () => {
    const desk = deskFor([{ id: 'only', text: 'The only card', answer: { why: 'text' } }]);
    const server = await openDesks(new Map([['key', desk]]), 0);
    const address = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const send = (body: string) => fetch(`${address}/key/answer`, { method: 'POST', body });
    try {
      expect(await (await fetch(`${address}/key/`)).text()).toContain('The only card');
      expect((await fetch(`${address}/other/`)).status).toBe(404);
      expect((await send('not JSON')).status).toBe(400);
      expect(await (await send('{"why": "so"}')).text()).toContain('You are finished');
      await desk.finished;
    } finally {
      server.close();
    }
  });
});

describe('putting findings together', () => {
  it('may not lose one or use it twice', () => {
    const findings = new Map([['a/1', {}], ['a/2', {}], ['b/1', {}]]);
    expect(faultsInGroups([{ findings: ['a/1', 'b/1'] }, { findings: ['a/1', 'c/9'] }], findings)).toEqual(['a/2 is in no group', 'a/1 is in two groups', 'there is no c/9']);
  });
});

describe('the presses in the tasks', () => {
  it('are counted by our cards, whatever the agent notes on the device', () => {
    const device = join(folder, 'evaluator-1', 'device-1');
    mkdirSync(device, { recursive: true });
    const actions = [{ action: 'task', note: 'task-1' }, { action: 'task', note: 'start' }, { action: 'tap' }, { action: 'scroll' }, { action: 'task', note: 'exploring' }, { action: 'tap' }];
    writeFileSync(join(device, 'actions.jsonl'), actions.map((action) => JSON.stringify(action)).join('\n'));
    expect(pressesInTasks(folder, { name: 'evaluator-1', entries: [{ kind: 'before' }] })).toEqual({ presses: 1, steps: 1 });
  });
});

describe('the report', () => {
  const lines = (entries: object[]) => entries.map((entry) => JSON.stringify(entry)).join('\n');
  function handIn(name: string, entries: object[]) {
    mkdirSync(join(folder, name));
    writeFileSync(join(folder, name, 'answers.jsonl'), lines(entries));
  }

  it('tells a problem from what was not seen again and what the raters did not agree with', () => {
    const written = ['Empty page', 'Slow page', 'Small text', 'Known choice'].map((where, i) => ({ kind: 'finding', card: 'task-1', number: i + 1, ...finding, where }));
    const heuristic = plan.heuristics[0];
    handIn('evaluator-1', [...written, { kind: 'answer', card: `heuristic-${heuristic.id}`, holds: 'mostly' }]);
    handIn('evaluator-9', [{ kind: 'finding', card: 'task-1', number: 1, ...finding, where: 'Invented' }]);
    writeFileSync(join(folder, 'groups.json'), JSON.stringify([
      ...written.map(({ where }, i) => ({ title: where, findings: [`evaluator-1/${i + 1}`], leftOut: i === 3 ? 'it was chosen' : '' })),
      { title: 'Invented', findings: ['evaluator-9/1'], leftOut: '' },
    ]));
    handIn('checker-1', ['yes', 'no', 'yes'].flatMap((same, i) => [
      { kind: 'answer', card: `repeat-evaluator-1-${i + 1}`, saw: 'white', pictures: '/2.png' },
      { kind: 'answer', card: `compare-evaluator-1-${i + 1}`, same, why: 'I looked' },
    ]));
    handIn('rater-1', [3, 0].map((severity, i) => ({ kind: 'answer', card: `rate-evaluator-1-${i * 2 + 1}`, severity: String(severity), why: 'because' })));
    const [problems, others] = report(folder, plan).split('## Written down, but not counted as problems');
    expect(problems).toContain('### Empty page\nSeverity 3 of 4 (given: 3). Found by 1 of 1.');
    expect(problems).not.toContain('### Slow page');
    expect(others).toContain('| Slow page | not seen again: I looked | 1 |');
    expect(others).toContain('| Small text | the raters did not think it a problem for these users | 1 |');
    expect(others).toContain(`| ${heuristic.name} | 0 | 1 | 0 | 0 |`);
    expect(others).toContain('| Known choice | left out: it was chosen | 1 |');
  });

  it('gives the middle of the ratings', () => {
    expect([median([4, 1, 2]), median([1, 2])]).toEqual([2, 1.5]);
  });

  it('says how alike two evaluators are on average', () => {
    const finders = [new Set(['a', 'b']), new Set(['a']), new Set(['c'])];
    expect(agreement(finders, ['a', 'b', 'c'])).toBeCloseTo((1 / 2 + 0 + 0) / 3);
    expect(agreement([], ['a', 'b'])).toBeNull();
  });
});
