/**
 * The language packs' workers and a built-in voice take turns (big-workers.ts): a Korean book crashed on an iPhone
 * with Kiwi and the Supertonic voice running at once (Ane, 17 Dec 2026).
 */
import { afterEach, describe, expect, it } from 'vitest';
import { endTurn, someoneWaits, takeTurn, turnHolder, type BigWorker } from '../src/big-workers';

/** A worker that ends when asked unless it is answering, and then once its answer is given if someone waits. */
class Fake implements BigWorker {
  busy = false;
  ended = 0;
  sleepNow(): void {
    if (!this.busy) this.end();
  }
  finishAnswer(): void {
    this.busy = false;
    if (someoneWaits()) this.end();
  }
  end(): void {
    this.ended++;
    endTurn(this);
  }
}

const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

afterEach(() => {
  const holder = turnHolder();
  if (holder) endTurn(holder);
});

describe('the big workers', () => {
  it('start at once when no other holds the turn', async () => {
    const kiwi = new Fake();
    await takeTurn(kiwi);
    expect(turnHolder()).toBe(kiwi);
  });

  it('put an idle holder to sleep before starting', async () => {
    const kiwi = new Fake();
    const voice = new Fake();
    await takeTurn(kiwi);
    await takeTurn(voice);
    expect(kiwi.ended).toBe(1);
    expect(turnHolder()).toBe(voice);
  });

  it('wait while the holder answers, and start only once it has ended: never both at once', async () => {
    const kiwi = new Fake();
    const voice = new Fake();
    await takeTurn(voice);
    voice.busy = true;
    let started = false;
    const turn = takeTurn(kiwi).then(() => (started = true));
    await settled();
    expect(started).toBe(false);
    expect(turnHolder()).toBe(voice);
    voice.finishAnswer();
    await turn;
    expect(voice.ended).toBe(1);
    expect(turnHolder()).toBe(kiwi);
  });

  it('let a worker take the turn again that already holds it', async () => {
    const voice = new Fake();
    await takeTurn(voice);
    await takeTurn(voice);
    expect(voice.ended).toBe(0);
    expect(turnHolder()).toBe(voice);
  });
});
