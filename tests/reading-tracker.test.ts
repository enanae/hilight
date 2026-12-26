/**
 * A chapter is read when its end came on screen while reading on through it (story RK1): a jump never adds or removes
 * a tick, a short chapter is read once it was on screen while reading on, and the story is finished the same way (RK3).
 */
import { describe, expect, it } from 'vitest';
import { readOn, storiesFinished, withParents, type Run } from '../src/app/reading-tracker';
import type { TocItem } from '../src/types';

// Three chapters, ending at 3,000, 4,000 (a short one) and 9,000 characters; the story ends with the third.
const ENDS = [
  { key: '0', end: 3000 },
  { key: '1', end: 4000 },
  { key: '2', end: 9000 },
];
const STORY_END = 9000;

/** Screens of 1,200 characters looked at in turn, each after a jump or not and a minute after the last; the entries read. */
function walk(screens: { from: number; jumped?: boolean }[], secondsEach = 60): { read: Set<string>; finished: boolean } {
  let run: Run | null = null;
  const read = new Set<string>();
  let finished = false;
  let now = 0;
  for (const { from, jumped = false } of screens) {
    now += secondsEach * 1000;
    const step = readOn(run, { from, to: from + 1200 }, jumped, ENDS, STORY_END, now);
    run = step.run;
    step.read.forEach((key) => read.add(key));
    finished ||= step.finished;
  }
  return { read, finished };
}

describe('reading on through a chapter', () => {
  it('ticks a chapter once its end comes on screen while reading on from earlier in it', () => {
    expect(walk([{ from: 0, jumped: true }, { from: 1000 }, { from: 2000 }]).read).toEqual(new Set(['0']));
  });

  it('ticks nothing on a jump ahead, even past the ends of chapters', () => {
    expect(walk([{ from: 0, jumped: true }, { from: 5000, jumped: true }]).read).toEqual(new Set());
  });

  it('ticks nothing for a screen that does not follow the last one, as after a jump the reader cannot see', () => {
    expect(walk([{ from: 0, jumped: true }, { from: 6000 }]).read).toEqual(new Set());
  });

  it('ticks a short chapter read on into the next, not one landed on by a jump with its end already on screen', () => {
    expect(walk([{ from: 3100, jumped: true }]).read).toEqual(new Set());
    expect(walk([{ from: 3100, jumped: true }, { from: 3300 }]).read).toEqual(new Set(['1']));
  });

  it('ticks a chapter that fits on one screen once there was time to read it, not after a look at it', () => {
    const opened = [{ from: 3100, jumped: true }, { from: 3100 }];
    expect(walk(opened, 2).read).toEqual(new Set());
    expect(walk(opened, 30).read).toEqual(new Set(['1']));
  });

  it('says when to look again at a chapter that fits on one screen', () => {
    const { run, lookAgainAt } = readOn(null, { from: 3000, to: 4200 }, true, ENDS, STORY_END, 0);
    expect(lookAgainAt).toBe(25_000);
    expect(readOn(run, { from: 3000, to: 4200 }, false, ENDS, STORY_END, 25_000)).toMatchObject({ read: ['1'], lookAgainAt: null });
  });

  it('finishes the story only by reading on to its last page', () => {
    expect(walk([{ from: 8500, jumped: true }]).finished).toBe(false);
    expect(walk([{ from: 7000, jumped: true }, { from: 7900 }]).finished).toBe(true);
  });
});

describe('a part with chapters under it', () => {
  const item = (label: string, section: number | null, children: TocItem[] = []): TocItem => ({ label, location: section === null ? null : { sectionIndex: section, fragment: null }, children });
  const toc = [item('Part one', 0, [item('I', 0), item('II', 1)]), item('Part two', null, [item('III', 2)])];

  it('is read once every chapter under it is read', () => {
    expect(withParents(toc, new Set(['0/0']))).toEqual(new Set(['0/0']));
    expect(withParents(toc, new Set(['0/0', '0/1']))).toEqual(new Set(['0/0', '0/1', '0']));
    expect(withParents(toc, new Set(['1/0']))).toEqual(new Set(['1/0', '1']));
  });
});

describe('a book of short stories', () => {
  const stories = ['0', '1', '2', '3'];

  it('is not finished by a look at its last story', () => {
    expect(storiesFinished(stories, new Set(['3']), true)).toBe(false);
  });

  it('is finished at its last page once half of its stories are read, or when the last one left is read', () => {
    expect(storiesFinished(stories, new Set(['0', '3']), true)).toBe(true);
    expect(storiesFinished(stories, new Set(stories), false)).toBe(true);
    expect(storiesFinished(stories, new Set(['0', '1', '3']), false)).toBe(false);
  });

  it('is finished at its last page while its stories are not known yet', () => {
    expect(storiesFinished([], new Set(), true)).toBe(true);
  });
});
