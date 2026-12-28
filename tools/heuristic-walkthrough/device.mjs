/** The device an agent uses, from e2e/simulated-reader.mjs: started for it, and started again as new when a card asks. */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const TOOL = fileURLToPath(new URL('../../e2e/simulated-reader.mjs', import.meta.url));

/** The plan's choices as the tool's options. "version" needs a name there, which the agent never sees. */
export function deviceOptions({ version, ...others }) {
  const named = version ? ['--version', `walked=${version}`] : [];
  return [...named, ...Object.entries(others).flatMap(([name, value]) => (value === true ? [`--${name}`] : [`--${name}`, String(value)]))];
}

/** The tool prints the device's address once it can be used. Its output is read to the end, so that it never waits for us. */
function isReady(process) {
  return new Promise((resolve, reject) => {
    process.stdout.on('data', (text) => String(text).includes('address') && resolve());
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
  }

  async open() {
    this.opened++;
    const record = join(this.folder, `device-${this.opened}`);
    this.process = spawn(process.execPath, [TOOL, ...deviceOptions(this.choices), '--port', String(this.port), '--record', record], { stdio: ['ignore', 'pipe', 'inherit'] });
    await isReady(this.process);
    this.isNew = true;
  }

  async close() {
    if (this.process.exitCode !== null) return;
    this.process.kill('SIGTERM');
    await once(this.process, 'exit');
  }

  /** Puts the card into the device's record, so that presses can be told apart by task. */
  async atCard(card) {
    if (card.freshDevice && !this.isNew) {
      await this.close();
      await this.open();
    }
    this.isNew = false;
    await fetch(`${this.address}task?n=1&note=${encodeURIComponent(card.id)}`);
  }
}
