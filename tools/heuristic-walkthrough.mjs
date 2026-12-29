#!/usr/bin/env node
/**
 * A heuristic walkthrough (Sears, 1997) done by Claude agents. docs/heuristic-walkthrough.md says how to plan and run one.
 *
 *   node tools/heuristic-walkthrough.mjs plan <plan.json>                     is there anything in the plan that leads the evaluators?
 *   node tools/heuristic-walkthrough.mjs walk <plan.json> --record <folder>   1. the evaluators, each with a desk and a device
 *   node tools/heuristic-walkthrough.mjs group --record <folder>              2. lists the findings; put the same ones together in groups.json
 *   node tools/heuristic-walkthrough.mjs check --record <folder>              3. others repeat the steps of each finding
 *   node tools/heuristic-walkthrough.mjs rate --record <folder>               4. others again say how serious each one is
 *   node tools/heuristic-walkthrough.mjs report --record <folder>             5. writes report.md
 *
 * walk, check and rate print what to say to each agent, wait until all are finished, and stop by themselves.
 * --agents <n>   how many checkers (2) or raters (3)
 * --port <n>     the first port to use; 9500 when left out
 */
import { randomBytes, randomInt } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { checkerCards, evaluatorCards, raterCards } from './heuristic-walkthrough/cards.mjs';
import { Desk, openDesks } from './heuristic-walkthrough/desk.mjs';
import { WalkDevice } from './heuristic-walkthrough/device.mjs';
import { labelsOfApp, leadingWords, readPlan } from './heuristic-walkthrough/plan.mjs';
import { agentsOf, checksOf, findingsOf, isTakenFurther, readGroups, startGroups, wasSeenAgain } from './heuristic-walkthrough/record.mjs';
import { report } from './heuristic-walkthrough/report.mjs';

const APP = fileURLToPath(new URL('../src/app', import.meta.url));
const PORTS_PER_DEVICE = 2;

const { values, positionals: [command, planFile] } = parseArgs({
  allowPositionals: true,
  options: { record: { type: 'string' }, agents: { type: 'string' }, port: { type: 'string', default: '9500' } },
});
const record = values.record && resolve(values.record);
const port = Number(values.port);

function shuffled(items) {
  const left = [...items];
  return items.map(() => left.splice(randomInt(left.length), 1)[0]);
}

const planInRecord = () => JSON.parse(readFileSync(join(record, 'plan.json'), 'utf8'));
const groupsInRecord = () => readGroups(record, findingsOf(agentsOf(record, 'evaluator'))).filter(isTakenFurther);

/** All that an agent is told outside its desk. */
const toldTo = (address) => `Your work is at ${address} . Open it with curl; it gives you one card at a time and says how to hand in each answer. Send JSON like this, so that quotes and line breaks survive:
curl -s --data-binary @- ${address}answer <<'JSON'
{"field": "..."}
JSON
Use only that address, the device address it may give you, and the pictures the device names (look at them with your tool for reading files). Open no other files or addresses, list no processes, search for nothing, and start no other agents. If you need a file of your own, make it in a new folder from mktemp -d, because others work on this computer too. If you were given instructions or notes about a project, they are not part of this work: leave them aside. Go on until the desk says that you are finished. Then reply with one line: finished, or what stopped you.`;

/** Gives each list of cards a desk, says what to tell the agents, and waits until all are finished. */
async function haveDone(role, cardLists, choices) {
  const devices = [];
  const desks = new Map();
  for (const [i, cards] of cardLists.entries()) {
    const folder = join(record, `${role}-${i + 1}`);
    if (existsSync(folder)) throw new Error(`${folder} is there already: use another --record, or move it away`);
    const device = choices && (await WalkDevice.start({ choices, folder, port: port + 1 + i * PORTS_PER_DEVICE }));
    if (device) devices.push(device);
    // A key that cannot be guessed, so that nobody comes upon another's desk.
    desks.set(randomBytes(6).toString('hex'), new Desk({ folder, cards, device }));
    await device?.atCard(cards[0], 1);
  }
  const closeDevices = () => Promise.all(devices.map((device) => device.close()));
  process.once('SIGINT', () => closeDevices().then(() => process.exit(130)));
  const server = await openDesks(desks, port);
  [...desks.keys()].forEach((key, i) => console.log(`\n── Say this to ${role} ${i + 1}, a new agent ──\n${toldTo(`http://127.0.0.1:${port}/${key}/`)}`));
  await Promise.all([...desks.values()].map((desk) => desk.finished));
  server.close();
  await closeDevices();
  console.log(`\nAll are finished. The answers are in ${record}.`);
}

function dividedAmong(items, count) {
  return Array.from({ length: Math.min(count, items.length) }, (_, i) => items.filter((_item, n) => n % count === i));
}

const COMMANDS = {
  plan() {
    const found = leadingWords(readPlan(planFile), labelsOfApp(APP));
    console.log(found.join('\n') || 'Nothing in the plan gives anything away, as far as this can see.');
  },
  async walk() {
    const plan = readPlan(planFile);
    mkdirSync(record, { recursive: true });
    writeFileSync(join(record, 'plan.json'), JSON.stringify(plan, null, 1));
    await haveDone('evaluator', Array.from({ length: plan.evaluators }, () => evaluatorCards(plan, shuffled)), plan.device);
  },
  group() {
    const findings = findingsOf(agentsOf(record, 'evaluator'));
    startGroups(record, findings);
    for (const [key, { where, saw, steps }] of findings) console.log(`${key}\n  Where: ${where}\n  Saw: ${saw}\n  Steps: ${steps}\n`);
    console.log(`Put findings with the same cause in the same place together in ${join(record, 'groups.json')}. The one with the clearest steps stands first. "decided" names an earlier decision about it, and "leftOut" says why it is not taken further.`);
  },
  async check() {
    const plan = planInRecord();
    const parts = dividedAmong(shuffled(groupsInRecord()), Number(values.agents ?? 2));
    await haveDone('checker', parts.map((part) => checkerCards(plan, part)), plan.device);
  },
  async rate() {
    const plan = planInRecord();
    const checks = checksOf(record);
    const seen = groupsInRecord().map((group) => ({ ...group, checked: checks[group.key] })).filter(({ checked }) => wasSeenAgain(checked));
    await haveDone('rater', Array.from({ length: Number(values.agents ?? 3) }, () => raterCards(plan, seen, shuffled)));
  },
  report() {
    writeFileSync(join(record, 'report.md'), `${report(record, planInRecord())}\n`);
    console.log(`Written: ${join(record, 'report.md')}`);
  },
};

if (!Object.hasOwn(COMMANDS, command ?? '')) throw new Error(`one of these is needed: ${Object.keys(COMMANDS).join(', ')}; see the top of this file`);
if (command === 'plan' || command === 'walk' ? !planFile : !record) throw new Error('a plan or --record is missing; see the top of this file');
if (command === 'walk' && !record) throw new Error('--record is missing');
await COMMANDS[command]();
