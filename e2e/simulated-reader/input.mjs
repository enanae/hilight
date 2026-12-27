/** The reader's hands: one finger on a touch screen, or a mouse. */
import { setTimeout as sleep } from 'node:timers/promises';

const MOVES = 12;
const FRAME_MS = 16;

/** Touch through the DevTools protocol, so that a finger can be held and moved: Playwright only taps. */
export class Finger {
  constructor(cdp) {
    this.cdp = cdp;
    this.at = null;
  }

  get isDown() {
    return this.at !== null;
  }

  async down(x, y) {
    this.at = { x, y };
    await this.send('touchStart', [this.at]);
  }

  async moveTo(x, y) {
    if (!this.at) throw new Error('no finger is on the screen');
    const from = this.at;
    for (let i = 1; i <= MOVES; i++) {
      this.at = { x: from.x + ((x - from.x) * i) / MOVES, y: from.y + ((y - from.y) * i) / MOVES };
      await this.send('touchMove', [this.at]);
      await sleep(FRAME_MS);
    }
  }

  async up() {
    if (!this.at) throw new Error('no finger is on the screen');
    this.at = null;
    await this.send('touchEnd', []);
  }

  send(type, touchPoints) {
    return this.cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  }
}

export class Mouse {
  constructor(mouse) {
    this.mouse = mouse;
    this.isDown = false;
  }

  async down(x, y) {
    await this.mouse.move(x, y);
    await this.mouse.down();
    this.isDown = true;
  }

  moveTo(x, y) {
    return this.mouse.move(x, y, { steps: MOVES });
  }

  async up() {
    await this.mouse.up();
    this.isDown = false;
  }
}
