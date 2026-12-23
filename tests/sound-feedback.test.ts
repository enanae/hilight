// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { levels } from '../src/app/state';
import { DEFAULT_LEVELS } from '../src/levels/config';
import { answerShown, holdTook, levelSet, meaningOpened, phraseSaved, practiceAnswered, practiceRoundDone, startSoundFeedback, strokeShare, turnSoundsOn } from '../src/app/sound-feedback';
import { playClip, preloadClips } from '../src/sound/player';
import { soundsOn, vibrationOn } from '../src/sound/settings';
import { vibrate } from '../src/sound/vibration';

const heard = vi.hoisted(() => ({ listener: null as null | ((set: { level: number }) => void) }));

vi.mock('../src/sound/player', () => ({ playClip: vi.fn(async () => undefined), preloadClips: vi.fn() }));
vi.mock('../src/sound/vibration', () => ({ vibrate: vi.fn(), canVibrate: () => true }));
vi.mock('../src/app/level-source', () => ({
  onLevelSet: (listener: (set: { level: number }) => void) => {
    heard.listener = listener;
    return () => void (heard.listener = null);
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
  soundsOn.value = true;
  vibrationOn.value = true;
  levels.value = DEFAULT_LEVELS;
});

afterEach(() => {
  soundsOn.value = false;
});

describe('strokeShare', () => {
  it('gives Unknown a short dab and Known the whole stroke, the levels between in even steps', () => {
    expect(strokeShare(0, 3)).toBeCloseTo(0.3);
    expect(strokeShare(1, 3)).toBeCloseTo(0.65);
    expect(strokeShare(2, 3)).toBe(1);
  });

  it('plays the whole stroke when there is only one level', () => {
    expect(strokeShare(0, 1)).toBe(1);
  });
});

describe('the moments', () => {
  it('sounds a level with a stroke as long as the level is far along', () => {
    levelSet(1); // Learning, of Unknown, Learning, Known
    levelSet(0);
    expect(playClip).toHaveBeenNthCalledWith(1, 'stroke', { share: expect.closeTo(0.65) });
    expect(playClip).toHaveBeenNthCalledWith(2, 'stroke', { share: expect.closeTo(0.3) });
  });

  it('ticks Known, the last level, as a known answer is ticked', () => {
    levelSet(2);
    expect(playClip).toHaveBeenCalledWith('tick');
  });

  it('turns a page when a meaning opens and when an answer is shown', () => {
    meaningOpened();
    answerShown();
    expect(vi.mocked(playClip).mock.calls).toEqual([['page'], ['page']]);
  });

  it('sounds a saved phrase with a whole, slower stroke', () => {
    phraseSaved();
    expect(playClip).toHaveBeenCalledWith('stroke', { rate: 0.9 });
  });

  it('ticks a known answer and touches the paper for a missed one', () => {
    practiceAnswered(true);
    practiceAnswered(false);
    expect(vi.mocked(playClip).mock.calls.map(([clip]) => clip)).toEqual(['tick', 'touch']);
  });

  it('turns a page and vibrates when a round is done', () => {
    practiceRoundDone();
    expect(playClip).toHaveBeenCalledWith('page', { delay: 0.35 });
    expect(vibrate).toHaveBeenCalledTimes(1);
  });

  it('vibrates once when a hold opens the levels, and makes no sound', () => {
    holdTook();
    expect(vibrate).toHaveBeenCalledWith([12]);
    expect(playClip).not.toHaveBeenCalled();
  });
});

describe('the switches', () => {
  it('makes no sound while sounds are off, and still vibrates', () => {
    soundsOn.value = false;
    levelSet(1);
    phraseSaved();
    practiceAnswered(true);
    meaningOpened();
    answerShown();
    practiceRoundDone();
    expect(playClip).not.toHaveBeenCalled();
    expect(vibrate).toHaveBeenCalledTimes(1);
  });

  it('does not vibrate while vibration is off, and still sounds', () => {
    vibrationOn.value = false;
    practiceRoundDone();
    holdTook();
    expect(vibrate).not.toHaveBeenCalled();
    expect(playClip).toHaveBeenCalledTimes(1);
  });

  it('loads the clips and plays a sample when sounds are switched on', () => {
    soundsOn.value = false;
    turnSoundsOn();
    expect(soundsOn.value).toBe(true);
    expect(preloadClips).toHaveBeenCalled();
    expect(playClip).toHaveBeenCalledWith('stroke');
  });
});

describe('startSoundFeedback', () => {
  it('sounds each level set on the page until stopped', () => {
    const stop = startSoundFeedback();
    heard.listener?.({ level: 0 });
    expect(playClip).toHaveBeenCalledWith('stroke', { share: expect.closeTo(0.3) });
    stop();
    expect(heard.listener).toBeNull();
  });
});
