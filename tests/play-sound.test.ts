import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { waveFile } from '../src/voice/wave-file';

const SAFARI = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Safari/605.1.15';
const CHROME = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Mobile/15E148 Safari/604.1';
const IPHONE_HOME_SCREEN = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const IPHONE_CHROME = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/159.0.0.0 Mobile/15E148 Safari/604.1';
const FIREFOX = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:152.0) Gecko/20100101 Firefox/152.0';
const WORD = { samples: new Float32Array([0, 0.5, -0.5, 2]), sampleRate: 44100 };

/** The page's sound elements and what each was asked to do; `refuse` makes the next play fail. */
const elements: { src: string; asked: string[] }[] = [];
let refuse: Error | null = null;
const contexts = vi.fn();
const starts = vi.fn();

beforeEach(() => {
  elements.length = 0;
  refuse = null;
  let files = 0;
  vi.stubGlobal('URL', Object.assign(class extends URL {}, { createObjectURL: () => `blob:${++files}`, revokeObjectURL: vi.fn() }));
  vi.stubGlobal(
    'Audio',
    class {
      src = '';
      asked: string[] = [];
      constructor() {
        elements.push(this);
      }
      async play() {
        this.asked.push(`play ${this.src}`);
        if (refuse) throw refuse;
      }
      pause() {
        this.asked.push('pause');
      }
    },
  );
  vi.stubGlobal(
    'AudioContext',
    class {
      state = 'running';
      destination = {};
      constructor() {
        contexts();
      }
      createBuffer = () => ({ copyToChannel: () => {} });
      createBufferSource = () => ({ connect: () => {}, start: starts, stop: () => {} });
    },
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

async function playerIn(userAgent: string, maxTouchPoints = 0) {
  vi.resetModules();
  vi.stubGlobal('navigator', { userAgent, maxTouchPoints, audioSession: { type: 'auto' } });
  return import('../src/voice/play-sound');
}

describe('how a built-in voice is played', () => {
  it('as a sound file in Safari, and in every browser on an iPhone, where a page can lose the sound of Web Audio', async () => {
    for (const [userAgent, touch] of [[SAFARI, 0], [SAFARI, 5], [IPHONE, 5], [IPHONE_HOME_SCREEN, 5], [IPHONE_CHROME, 5]] as const) {
      const { play } = await playerIn(userAgent, touch);
      await play(WORD);
    }
    expect(elements).toHaveLength(5);
    expect(contexts).not.toHaveBeenCalled();
  });

  it('with one sound element, which the first press readies', async () => {
    const { unlockAudio, play } = await playerIn(SAFARI);
    unlockAudio();
    await play(WORD);
    await play(WORD);
    expect(contexts).not.toHaveBeenCalled();
    expect(elements).toHaveLength(1);
    expect(elements[0]!.asked).toEqual(['play blob:1', 'pause', 'play blob:2', 'pause', 'play blob:3']);
  });

  it("from its samples in Chrome's engine and in Firefox", async () => {
    for (const userAgent of [CHROME, FIREFOX]) {
      const { play } = await playerIn(userAgent);
      await play(WORD);
    }
    expect(starts).toHaveBeenCalledTimes(2);
    expect(elements).toHaveLength(0);
  });

  it("follows an iPhone's silent switch, and mixes with other apps' music", async () => {
    const { unlockAudio } = await playerIn(IPHONE, 5);
    unlockAudio();
    expect((navigator as unknown as { audioSession: { type: string } }).audioSession.type).toBe('ambient');
  });

  it('says so when Safari refuses to play, but not when the reader has stopped the word meanwhile', async () => {
    const { unlockAudio, play, stopPlaying } = await playerIn(SAFARI);
    unlockAudio();
    refuse = new Error('not allowed');
    await expect(play(WORD)).rejects.toThrow('not allowed');
    const stopped = play(WORD);
    stopPlaying();
    await expect(stopped).resolves.toBeUndefined();
  });
});

describe('the sound file', () => {
  it('has the samples as 16-bit numbers after a header, the loudest cut at the most a file can hold', async () => {
    const view = new DataView(await waveFile(WORD).arrayBuffer());
    const text = (at: number, length: number) => Array.from({ length }, (_, i) => String.fromCharCode(view.getUint8(at + i))).join('');
    expect([text(0, 4), text(8, 8), text(36, 4)]).toEqual(['RIFF', 'WAVEfmt ', 'data']);
    expect([view.byteLength, view.getUint32(4, true), view.getUint32(24, true), view.getUint32(40, true)]).toEqual([52, 44, 44100, 8]);
    expect([0, 1, 2, 3].map((i) => view.getInt16(44 + i * 2, true))).toEqual([0, 16383, -16383, 32767]);
  });
});
