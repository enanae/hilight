/**
 * Where an agent gets its cards and hands in its answers. A desk shows one card at a time, refuses an answer that leaves
 * something out, and in the first pass takes what happened only after what was expected.
 */
import { appendFileSync, mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { FORMS } from './cards.mjs';

/** What is wrong with an answer, in words the agent can act on. */
export function faultsIn(given, form) {
  return Object.entries(form).flatMap(([field, allowed]) => {
    const value = String(given[field] ?? '').trim();
    if (!value) return [`"${field}" is missing`];
    if (Array.isArray(allowed) && !allowed.includes(value)) return [`"${field}" must be one of: ${allowed.join(' / ')}`];
    return [];
  });
}

const STUCK_AFTER = 'two minutes';

class Refusal extends Error {}

const formShown = (form) => JSON.stringify(Object.fromEntries(Object.entries(form).map(([field, allowed]) => [field, Array.isArray(allowed) ? allowed.join(' / ') : allowed])), null, 1);

export class Desk {
  /**
   * @param {{ folder: string, cards: object[], device?: { howToUse: string, atCard: (card: object, number: number) => Promise<void>, replace: () => Promise<void> } }} options
   *   `device` is what the agent uses, told of each card and replaced when it is stuck; a rater has none.
   */
  constructor({ folder, cards, device }) {
    mkdirSync(folder, { recursive: true });
    this.file = join(folder, 'answers.jsonl');
    this.cards = cards;
    this.device = device;
    this.at = 0;
    this.findings = [];
    this.stepIsOpen = false;
    this.stepsOnCard = 0;
    this.finished = new Promise((resolve) => (this.finish = resolve));
  }

  get card() {
    return this.cards[this.at];
  }

  keep(kind, entry) {
    appendFileSync(this.file, `${JSON.stringify({ at: new Date().toISOString(), card: this.card?.id, kind, ...entry })}\n`);
  }

  take(given, form) {
    const faults = faultsIn(given, form);
    if (faults.length) throw new Refusal(`Not taken: ${faults.join('; ')}.`);
    return Object.fromEntries(Object.keys(form).map((field) => [field, String(given[field]).trim()]));
  }

  read() {
    if (!this.card) return 'That was the last card. Thank you. You are finished.';
    const ways = [`/answer  ${formShown(this.card.answer)}`];
    if (this.card.steps) ways.unshift(`/before  ${formShown(FORMS.before)}`, `/after  ${formShown(FORMS.after)}`);
    if (this.takesFindings) ways.push(`/finding  ${formShown(FORMS.finding)}`, '/findings  (GET) what you have written down so far');
    ways.push('/correct  {"card": number of an earlier card, ...all its answers again}, when you find that an answer you gave was wrong');
    if (this.device) ways.push(`/newdevice  {"what": "text: what you did last"}, only when the device has not answered for ${STUCK_AFTER}. The new one has nothing on it`);
    const device = this.device ? [`THE DEVICE: ${this.device.howToUse}`, ''] : [];
    return [`Card ${this.at + 1} of ${this.cards.length}`, '', this.card.text, '', ...device, 'HAND IN with POST, as JSON:', ...ways].join('\n');
  }

  get takesFindings() {
    return this.card.steps || /^(exploring|heuristic)/.test(this.card.id);
  }

  before(given) {
    if (!this.card?.steps) throw new Refusal('No steps are written down on this card.');
    if (this.stepIsOpen) throw new Refusal('Say what happened (/after) before you go on to the next step.');
    this.keep('before', this.take(given, FORMS.before));
    this.stepIsOpen = true;
    return 'Taken. Now press, and then send /after.';
  }

  after(given) {
    if (!this.stepIsOpen) throw new Refusal('Send /before first, before you press.');
    this.keep('after', this.take(given, FORMS.after));
    this.stepIsOpen = false;
    this.stepsOnCard++;
    return 'Taken.';
  }

  finding(given) {
    if (!this.card || !this.takesFindings) throw new Refusal('This card takes no findings.');
    const replaced = given.replaces === undefined ? undefined : Number(given.replaces);
    if (replaced !== undefined && !this.findings[replaced - 1]) throw new Refusal(`Not taken: there is no finding ${given.replaces}.`);
    const number = replaced ?? this.findings.length + 1;
    const finding = { number, ...this.take(given, FORMS.finding) };
    this.keep('finding', finding);
    this.findings[number - 1] = finding;
    return `Taken as number ${number}.`;
  }

  listFindings() {
    return this.findings.map(({ number, where, saw }) => `${number}. ${where}: ${saw}`).join('\n') || 'Nothing yet.';
  }

  async answer(given) {
    if (!this.card) return this.read();
    if (this.stepIsOpen) throw new Refusal('Say what happened (/after) before you end the task.');
    if (this.card.steps && this.stepsOnCard === 0) throw new Refusal('No step is written down for this task yet: /before, press, /after.');
    this.keep('answer', this.take(given, this.card.answer));
    await this.goOn();
    return this.read();
  }

  /** An earlier answer, given again. The record keeps both, and the last one counts. */
  correct(given) {
    const card = this.cards.slice(0, this.at)[Number(given.card) - 1];
    if (!card) throw new Refusal('Not taken: "card" must be the number of a card you have answered.');
    this.keep('answer', { ...this.take(given, card.answer), card: card.id });
    return 'Taken in place of your earlier answer.';
  }

  async newDevice(given) {
    if (!this.device) throw new Refusal('There is no device here.');
    this.keep('stuck', this.take(given, { what: 'text' }));
    await this.device.replace();
    if (this.card) await this.device.atCard(this.card, this.at + 1);
    return 'There is a new device at the same address.';
  }

  async goOn() {
    this.at++;
    this.stepsOnCard = 0;
    if (this.card) await this.device?.atCard(this.card, this.at + 1);
    else this.finish();
  }
}

async function bodyOf(request) {
  const parts = await request.toArray();
  try {
    return JSON.parse(Buffer.concat(parts).toString('utf8'));
  } catch {
    throw new Refusal('Not taken: the body must be JSON.');
  }
}

/** Serves each desk at its own address, `/<key>/`. */
export function openDesks(desks, port) {
  const server = createServer(async (request, response) => {
    const [, key, action = ''] = new URL(request.url, 'http://localhost').pathname.split('/');
    const desk = desks.get(key);
    const reply = (status, text) => response.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' }).end(`${text}\n`);
    const get = { '': () => desk.read(), findings: () => desk.listFindings() };
    const post = { before: (given) => desk.before(given), after: (given) => desk.after(given), finding: (given) => desk.finding(given), answer: (given) => desk.answer(given), correct: (given) => desk.correct(given), newdevice: (given) => desk.newDevice(given) };
    const answers = request.method === 'POST' ? post : get;
    if (!desk || !Object.hasOwn(answers, action)) return reply(404, 'There is nothing here.');
    try {
      reply(200, await answers[action](request.method === 'POST' ? await bodyOf(request) : undefined));
    } catch (error) {
      if (!(error instanceof Refusal)) console.error(error);
      reply(error instanceof Refusal ? 400 : 500, error.message);
    }
  });
  return new Promise((resolve, reject) => server.once('error', reject).listen(port, '127.0.0.1', () => resolve(server)));
}
