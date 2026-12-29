/**
 * The device an agent uses: started for it, and started again as new when a card asks. Usually it is
 * e2e/simulated-reader.mjs. A plan may name another one, such as a drawing on a page, as `device.command`.
 */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CLOSES_WITHIN_MS = 15_000;
const TOOL = fileURLToPath(new URL('../../e2e/simulated-reader.mjs', import.meta.url));

/** The plan's choices as the tool's options. "version" needs a name there, which the agent never sees. */
export function deviceOptions({ version, ...others }) {
  const named = version ? ['--version', `walked=${version}`] : [];
  return [...named, ...Object.entries(others).flatMap(([name, value]) => (value === true ? [`--${name}`] : [`--${name}`, String(value)]))];
}

/**
 * How the device is started. `{port}` and `{record}` in a command of the plan's own stand for what each device is given.
 * @param {{ command?: string[] }} choices the plan's `device`
 */
export function startOf(choices, { port, record }) {
  if (!choices.command) return [process.execPath, TOOL, ...deviceOptions(choices), '--port', String(port), '--record', record];
  return choices.command.map((part) => part.replaceAll('{port}', String(port)).replaceAll('{record}', record));
}

/** A device prints a line once it can be used. Its output is read to the end, so that it never waits for us. */
function isReady(process) {
  return new Promise((resolve, reject) => {
    process.stdout.on('data', (text) => /address|ready/.test(String(text)) && resolve());
    process.once('exit', () => reject(new Error('the device did not start')));
  });
}

export class WalkDevice {
  static async start(options) {
    const device = new WalkDevice(options);
    await device.open();
    return device;
  }

  /** @param {{ choices: object, folder: string, port: number }} options the device takes `port` and the one after it */
  constructor({ choices, folder, port }) {
    Object.assign(this, { choices, folder, port, opened: 0, isNew: true });
    this.address = `http://127.0.0.1:${port}/`;
    this.howToUse = choices.guide ? `${this.address}\n${choices.guide}` : `${this.address} says how to use it.`;
  }

  async open() {
    this.opened++;
    const record = join(this.folder, `device-${this.opened}`);
    mkdirSync(record, { recursive: true });
    const [command, ...rest] = startOf(this.choices, { port: this.port, record });
    this.process = spawn(command, rest, { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
    await isReady(this.process);
    this.isNew = true;
  }

  /** A device that does not close by itself in time is stopped with its browser, which it started in the same group. */
  async close() {
    if (this.process.exitCode !== null || this.process.signalCode !== null) return;
    const gone = once(this.process, 'exit');
    this.process.kill('SIGTERM');
    const stop = setTimeout(() => process.kill(-this.process.pid, 'SIGKILL'), CLOSES_WITHIN_MS);
    await gone;
    clearTimeout(stop);
  }

  async replace() {
    await this.close();
    await this.open();
  }

  /** Puts the card and its number into the device's record, so that the strain on thumb, keys and eyes is told task by task. */
  async atCard(card, number) {
    if (card.freshDevice && !this.isNew) await this.replace();
    this.isNew = false;
    // A device that is stuck must not hold up the card: the agent finds out, and asks for a new one.
    await fetch(`${this.address}task?n=${number}&note=${encodeURIComponent(card.id)}`, { signal: AbortSignal.timeout(CLOSES_WITHIN_MS) }).catch((error) => console.error(`${this.address} did not take ${card.id}: ${error.message}`));
  }
}
