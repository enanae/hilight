/**
 * The on-device translation engine takes turns with the other big workers (big-workers.ts). On an iPhone, Safari has
 * no translator of its own, so the engine (130 to 330 MB) runs beside a Korean book's language pack or a built-in
 * voice, and iOS closes the page at about 1,060 MB.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BigWorker } from '../src/big-workers';

vi.mock('../src/translate/files', () => ({
  fetchFiles: vi.fn(async (files: unknown[]) => files.map(() => new ArrayBuffer(8))),
  pruneStored: vi.fn(async () => {}),
  removeStored: vi.fn(async () => {}),
  storedOf: vi.fn(async () => new Set()),
}));

/** A stand-in for the engine's worker: it starts when sent its models and answers each translation when told to. */
class FakeWorker {
  static all: FakeWorker[] = [];
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: ((event: { message: string }) => void) | null = null;
  started = false;
  terminated = false;
  asked: number[] = [];
  constructor() {
    FakeWorker.all.push(this);
  }
  postMessage(request: { type: string; id?: number }): void {
    if (request.type === 'start') {
      this.started = true;
      queueMicrotask(() => this.onmessage?.({ data: { type: 'started' } }));
    } else this.asked.push(request.id!);
  }
  answer(): void {
    const id = this.asked.shift()!;
    this.onmessage?.({ data: { type: 'translated', id, text: `translated ${id}` } });
  }
  terminate(): void {
    this.terminated = true;
  }
}

/** Another big worker, a language pack, that is busy answering until told it is done. */
class Pack implements BigWorker {
  busy = false;
  ended = 0;
  sleepNow(): void {
    if (!this.busy) this.end();
  }
  end(): void {
    this.ended++;
    endTurn(this);
  }
}

const settled = async () => {
  for (let i = 0; i < 20; i++) await new Promise((resolve) => setTimeout(resolve, 0));
};

let bergamot: typeof import('../src/translate/bergamot');
/** Loaded with the engine's module, so both share one turn. */
let takeTurn: typeof import('../src/big-workers').takeTurn;
let endTurn: typeof import('../src/big-workers').endTurn;
let turnHolder: typeof import('../src/big-workers').turnHolder;

beforeEach(async () => {
  vi.resetModules();
  FakeWorker.all = [];
  vi.stubGlobal('Worker', FakeWorker);
  vi.stubEnv('VITE_TRANSLATION_MODELS', 'https://models.example/');
  vi.stubEnv('VITE_TRANSLATION_PAIRS', '');
  ({ takeTurn, endTurn, turnHolder } = await import('../src/big-workers'));
  bergamot = await import('../src/translate/bergamot');
});

afterEach(() => {
  bergamot.stopOnDevice();
  const holder = turnHolder();
  if (holder) endTurn(holder);
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('the on-device translation engine among the big workers', () => {
  it('loads its models only once a busy language pack has ended', async () => {
    const pack = new Pack();
    await takeTurn(pack);
    pack.busy = true;
    const translated = bergamot.translateOnDevice('hola', 'es', 'en');
    await settled();
    const [worker] = FakeWorker.all;
    expect(worker!.started).toBe(false);

    pack.busy = false;
    pack.end();
    await settled();
    expect(worker!.started).toBe(true);
    worker!.answer();
    await expect(translated).resolves.toBe('translated 1');
  });

  it('is not put to sleep while it translates, and ends right after its answer when a pack waits', async () => {
    const translated = bergamot.translateOnDevice('hola', 'es', 'en');
    await settled();
    const [worker] = FakeWorker.all;
    expect(worker!.asked).toHaveLength(1);

    const pack = new Pack();
    let packStarted = false;
    const packTurn = takeTurn(pack).then(() => (packStarted = true));
    await settled();
    expect(worker!.terminated).toBe(false);
    expect(packStarted).toBe(false);

    worker!.answer();
    await expect(translated).resolves.toBe('translated 1');
    await packTurn;
    expect(worker!.terminated).toBe(true);
    expect(turnHolder()).toBe(pack);
  });

  it('ends after a minute unasked, and starts again when next asked', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const first = bergamot.translateOnDevice('hola', 'es', 'en');
    await vi.advanceTimersByTimeAsync(0);
    FakeWorker.all[0]!.answer();
    await first;
    await vi.advanceTimersByTimeAsync(bergamot.SLEEP_AFTER_MS - 1000);
    expect(FakeWorker.all[0]!.terminated).toBe(false);
    await vi.advanceTimersByTimeAsync(1000);
    expect(FakeWorker.all[0]!.terminated).toBe(true);
    expect(turnHolder()).toBeNull();

    const second = bergamot.translateOnDevice('adiós', 'es', 'en');
    await vi.advanceTimersByTimeAsync(0);
    expect(FakeWorker.all).toHaveLength(2);
    FakeWorker.all[1]!.answer();
    await expect(second).resolves.toBe('translated 2');
  });

  it('gives the turn to a pack that asks while it sits idle', async () => {
    const translated = bergamot.translateOnDevice('hola', 'es', 'en');
    await settled();
    FakeWorker.all[0]!.answer();
    await translated;
    const pack = new Pack();
    await takeTurn(pack);
    expect(FakeWorker.all[0]!.terminated).toBe(true);
    expect(turnHolder()).toBe(pack);
  });
});
