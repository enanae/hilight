/**
 * The server's side of the hand in the simulator (Finger.swift): an order of the page becomes a file, and the file
 * beside it is the answer. Orders are numbered, one at a time.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** A Mac that is still busy after starting the simulator can take two minutes for one order. */
const LONGEST_MS = 180_000;
/** Safari's menus on the way to the Home Screen take two minutes by themselves (28 Dec 2026). */
const LONGEST_BY_ACTION = { 'open-from-home-screen': 400_000 };
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

async function until(path, ms) {
  for (const end = Date.now() + ms; Date.now() < end; await wait(40)) if (existsSync(path)) return true;
  return false;
}

export function handIn(folder) {
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  let last = Promise.resolve();
  let number = 0;
  /** Once an order gets no answer, none after it does: each would hold the Mac for three minutes more. */
  let stopped = false;

  async function give(order) {
    if (stopped) return { ok: false, error: 'the finger stopped earlier' };
    // The first order waits for the hand itself, which Xcode builds and starts meanwhile.
    if (number === 0 && !(await until(join(folder, 'ready'), 5 * LONGEST_MS))) return { ok: false, error: 'the hand never started' };
    number += 1;
    const path = join(folder, `order-${number}.json`);
    writeFileSync(`${path}.part`, JSON.stringify(order));
    renameSync(`${path}.part`, path);
    const answer = join(folder, `answer-${number}.json`);
    if (!(await until(answer, LONGEST_BY_ACTION[order.action] ?? LONGEST_MS))) {
      stopped = true;
      return { ok: false, error: `no answer to ${JSON.stringify(order)}` };
    }
    return JSON.parse(readFileSync(answer, 'utf8'));
  }

  /** Gives the order once those before it are done; resolves with its answer. */
  const ask = (order) => (last = last.then(() => give(order)));

  const answers = new Map();
  let asked = 0;
  return {
    ask,
    /** For the page, which asks for the answer later: Safari gives up a request that waits long. Takes the order and gives its number at once. */
    take(order) {
      const mine = (asked += 1);
      void ask(order).then((answer) => answers.set(mine, answer));
      return { number: mine };
    },
    /** The answer to that order, once there is one. */
    answerTo: (mine) => answers.get(mine) ?? null,
  };
}
