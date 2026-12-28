import { afterEach, describe, expect, it, vi } from 'vitest';

const suspended = vi.fn();

/** A Web Audio context that records what was scheduled. */
function fakeAudio() {
  const ramps: [string, number, number][] = [];
  const sources: { rate: number; start: number; stop: number }[] = [];
  const param = (name: string) => ({
    value: 1,
    setValueAtTime: (v: number, t: number) => ramps.push([`${name} set`, v, t]),
    linearRampToValueAtTime: (v: number, t: number) => ramps.push([`${name} ramp`, v, t]),
  });
  class Context {
    state = 'running';
    currentTime = 10;
    destination = {};
    resume = vi.fn(async () => undefined);
    suspend = async () => void suspended();
    decodeAudioData = async () => ({ duration: 1 });
    createGain() {
      return { gain: param('gain'), connect: (next: unknown) => next };
    }
    createBufferSource() {
      const source = { buffer: null, playbackRate: { value: 1 }, connect: (next: unknown) => next, start: (t: number) => sources.push({ rate: source.playbackRate.value, start: t, stop: NaN }), stop: (t: number) => (sources.at(-1)!.stop = t) };
      return source;
    }
  }
  vi.stubGlobal('AudioContext', Context);
  vi.stubGlobal('fetch', async () => ({ arrayBuffer: async () => new ArrayBuffer(8) }));
  return { ramps, sources };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetModules();
});

describe('playClip', () => {
  it('plays the share asked for, ending in a fade', async () => {
    const { ramps, sources } = fakeAudio();
    vi.spyOn(Math, 'random').mockReturnValue(0.5); // no variation
    const { playClip } = await import('../src/sound/player');
    await playClip('stroke', { share: 0.5 });
    expect(sources).toEqual([{ rate: 1, start: 10, stop: 10.5 }]);
    expect(ramps.at(-1)).toEqual(['gain ramp', 0, 10.5]);
  });

  it('starts later when asked, and plays slower for a lower rate', async () => {
    const { sources } = fakeAudio();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const { playClip } = await import('../src/sound/player');
    await playClip('page', { delay: 0.35, rate: 0.5 });
    expect(sources[0]).toEqual({ rate: 0.5, start: 10.35, stop: 12.35 });
  });

  it('varies the speed of each play by at most 3 %', async () => {
    const { sources } = fakeAudio();
    const { playClip } = await import('../src/sound/player');
    vi.spyOn(Math, 'random').mockReturnValue(0);
    await playClip('tick');
    vi.spyOn(Math, 'random').mockReturnValue(1);
    await playClip('tick');
    expect(sources.map((s) => s.rate)).toEqual([0.97, 1.03]);
  });

  it('stays silent where there is no Web Audio', async () => {
    vi.stubGlobal('AudioContext', undefined);
    const { playClip } = await import('../src/sound/player');
    await expect(playClip('tick')).resolves.toBeUndefined();
  });

  it('is put to rest while another app is open, where Safari can lose its sound', async () => {
    fakeAudio();
    const { playClip } = await import('../src/sound/player');
    await playClip('tick');
    expect(suspended).not.toHaveBeenCalled();
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(suspended).toHaveBeenCalled();
  });
});
