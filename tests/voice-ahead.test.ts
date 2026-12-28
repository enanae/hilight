/**
 * How long a reader waits for a word in a slow built-in voice: words are made ahead, never in front of the one the reader
 * asked for, and without the silence the voice begins with (28 Dec 2026).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SpeechTurns } from '../src/voice/speech-turns';
import { withoutQuietStart } from '../src/voice/quiet-start';

const files = vi.hoisted(() => ({ stored: true }));
vi.mock('../src/voice/voice-table', async (original) => ({
  ...(await original<typeof import('../src/voice/voice-table')>()),
  hasBuiltInVoices: () => true,
  builtInVoice: () => ({ id: 'slow-voice', engine: 'supertonic', files: [], downloadMb: 1, memoryMb: 1 }),
}));
vi.mock('../src/downloads/file-store', () => ({
  createFileStore: () => ({
    keepFiles: async (list: unknown[]) => list.map(() => new ArrayBuffer(1)),
    fetchFiles: async (list: unknown[]) => list.map(() => new ArrayBuffer(1)),
    storedOf: async (list: unknown[]) => new Set(files.stored ? list : []),
    forget: () => {},
  }),
}));

const settled = () => new Promise((resolve) => setTimeout(resolve, 5));

describe('the words a voice is making', () => {
  /** Makes each word in three steps, and keeps the order in which they are done. */
  function maker() {
    const turns = new SpeechTurns();
    const done: string[] = [];
    const make = async (text: string, ahead: boolean) => {
      const speech = { text, lang: 'fi' };
      turns.begin(speech, ahead);
      for (let step = 0; step < 3; step++) await turns.turnOf(speech);
      done.push(text);
      turns.end(speech);
    };
    return { turns, done, make };
  }

  it('let the one the reader asks for go first, and then go on', async () => {
    const { done, make } = maker();
    await Promise.all([make('ahead', true), make('asked', false)]);
    expect(done).toEqual(['asked', 'ahead']);
  });

  it('make the newest word asked for first, as only that one is read', async () => {
    const { done, make } = maker();
    await Promise.all([make('older', false), make('newer', false)]);
    expect(done).toEqual(['newer', 'older']);
  });

  it('stop when one made ahead is dropped, but not once the reader has asked for it', async () => {
    const { turns, done, make } = maker();
    const dropped = make('ahead', true).catch(() => 'dropped');
    const asked = make('asked', false);
    turns.drop({ text: 'ahead', lang: 'fi' });
    turns.drop({ text: 'asked', lang: 'fi' });
    expect(await dropped).toBe('dropped');
    await asked;
    expect(done).toEqual(['asked']);
  });

  it('put a word made ahead first once the reader asks for it', async () => {
    const { turns, done, make } = maker();
    const both = Promise.all([make('older', false), make('next', true)]);
    turns.askFor({ text: 'next', lang: 'fi' });
    await both;
    expect(done).toEqual(['next', 'older']);
  });
});

describe('a sound', () => {
  it('begins just before the first thing heard, and keeps its end', () => {
    const samples = new Float32Array(1000);
    samples.fill(0.001, 0, 400);
    samples.fill(0.5, 400, 900);
    expect(withoutQuietStart(samples, 1000).length).toBe(1000 - 400 + 60);
  });

  it('is left as it is when it begins at once or is silent', () => {
    expect(withoutQuietStart(new Float32Array(10).fill(0.5), 1000).length).toBe(10);
    expect(withoutQuietStart(new Float32Array(10), 1000).length).toBe(10);
  });
});

describe('words made ahead', () => {
  type Message = { type: string; id: number; text: string; ahead?: boolean };
  let workers: FakeWorker[] = [];

  /** Loads at once, and says a word when the test lets it. */
  class FakeWorker {
    onmessage: ((event: { data: unknown }) => void) | null = null;
    readonly asked: Message[] = [];
    ended = false;
    constructor() {
      workers.push(this);
    }
    postMessage(message: Message): void {
      if (message.type === 'load') queueMicrotask(() => this.onmessage?.({ data: { type: 'loaded' } }));
      else this.asked.push(message);
    }
    said(text: string): void {
      const { id } = this.asked.find((message) => message.type === 'say' && message.text === text)!;
      this.onmessage?.({ data: { type: 'said', id, samples: new Float32Array(1), sampleRate: 1 } });
    }
    terminate(): void {
      this.ended = true;
    }
    texts = (): string[] => this.asked.filter((message) => message.type === 'say').map((message) => message.text);
  }

  beforeEach(() => {
    vi.resetModules();
    workers = [];
    files.stored = true;
    vi.stubGlobal('Worker', FakeWorker);
  });
  afterEach(() => vi.unstubAllGlobals());

  /** A voice whose reader has heard one word. */
  async function listening() {
    const voice = await import('../src/voice/built-in-voice');
    const { takeTurn, turnHolder } = await import('../src/big-workers');
    const heard = voice.soundOf('first', 'fi');
    await settled();
    workers[0]!.said('first');
    await heard;
    return { ...voice, takeTurn, turnHolder, worker: workers[0]! };
  }

  it('are not made for a reader who has not listened', async () => {
    const { sayAhead } = await import('../src/voice/built-in-voice');
    sayAhead(['yö'], 'fi');
    await settled();
    expect(workers).toEqual([]);
  });

  it('are made one at a time, and give way to newer ones', async () => {
    const { sayAhead, worker } = await listening();
    sayAhead(['a', 'b', 'c'], 'fi');
    await settled();
    expect(worker.texts()).toEqual(['first', 'a']);
    sayAhead(['d'], 'fi');
    await settled();
    expect(worker.asked.slice(1)).toMatchObject([{ type: 'say', text: 'a' }, { type: 'drop', text: 'a' }, { type: 'say', text: 'd' }]);
    expect(worker.ended).toBe(false);
  });

  it('are finished when the likeliest of the newer ones is ready, or when they are still wanted', async () => {
    const { sayAhead, worker } = await listening();
    sayAhead(['a'], 'fi');
    await settled();
    sayAhead(['first'], 'fi');
    sayAhead(['b', 'a'], 'fi');
    await settled();
    expect(worker.asked.map(({ type }) => type)).toEqual(['say', 'say']);
  });

  it('are not dropped once the reader has asked for them', async () => {
    const { sayAhead, soundOf, worker } = await listening();
    sayAhead(['a'], 'fi');
    await settled();
    const sound = soundOf('a', 'fi');
    sayAhead(['b'], 'fi');
    worker.said('a');
    await expect(sound).resolves.toBeDefined();
  });

  it('are asked for only once, and go first when the reader wants one that is under way', async () => {
    const { sayAhead, soundOf, worker } = await listening();
    sayAhead(['a'], 'fi');
    await settled();
    const sound = soundOf('a', 'fi');
    await settled();
    expect(worker.asked.slice(1)).toMatchObject([{ type: 'say', text: 'a', ahead: true }, { type: 'first', text: 'a' }]);
    worker.said('a');
    await sound;
  });

  it('start a sleeping voice again for a reader who listened lately, not for one who stopped listening', async () => {
    const { sayAhead, turnHolder } = await listening();
    turnHolder()!.sleepNow();
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 6 * 60_000);
    sayAhead(['a'], 'fi');
    await settled();
    expect(workers).toHaveLength(1);
    vi.restoreAllMocks();
    sayAhead(['a'], 'fi');
    await settled();
    expect(workers[1]?.texts()).toEqual(['a']);
  });

  it('never download a voice the browser has cleared', async () => {
    const { sayAhead, turnHolder } = await listening();
    turnHolder()!.sleepNow();
    files.stored = false;
    sayAhead(['a'], 'fi');
    await settled();
    expect(workers).toHaveLength(1);
  });

  it('do not keep a language pack waiting', async () => {
    const { sayAhead, takeTurn, worker } = await listening();
    sayAhead(['a'], 'fi');
    await settled();
    await takeTurn({ sleepNow: () => {} });
    expect(worker.ended).toBe(true);
  });

  it('do not end the voice for a language pack before a word the reader asked for is finished', async () => {
    const { sayAhead, soundOf, takeTurn, worker } = await listening();
    const pack = { sleepNow: () => {} };
    sayAhead(['a'], 'fi');
    await settled();
    const asked = soundOf('b', 'fi');
    await settled();
    const turn = takeTurn(pack);
    expect(worker.ended).toBe(false);
    worker.said('b');
    await asked;
    worker.said('a');
    await turn;
    expect(worker.ended).toBe(true);
  });
});
