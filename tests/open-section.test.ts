import { describe, expect, it } from 'vitest';
import { createOpenSection, type ReadingScreen, type ShownSection } from '../src/reader/open-section';

const aSection = { section: { html: '<p>Hei.</p>' }, arrival: 'top', long: false } as unknown as ShownSection;
const aScreen = {} as ReadingScreen;

describe('the open section', () => {
  it('knows only the latest move, so that a section loaded late is dropped', () => {
    const open = createOpenSection();
    const first = open.beginMove();
    expect(open.isLatest(first)).toBe(true);
    const second = open.beginMove();
    expect(open.isLatest(first)).toBe(false);
    expect(open.isLatest(second)).toBe(true);
    expect(open.latestMove()).toBe(second);
  });

  it('shows no section once closed, and drops the one being loaded', () => {
    const open = createOpenSection();
    open.show(aSection);
    const move = open.beginMove();
    open.close();
    expect(open.shown).toBeNull();
    expect(open.isLatest(move)).toBe(false);
  });

  it('keeps the section and the place when the reading screen is taken away', () => {
    const open = createOpenSection();
    open.show(aSection);
    open.screenAdded(aScreen);
    open.returnAt({ fraction: 0.4 });
    open.screenRemoved();
    expect(open.screen).toBeNull();
    expect(open.shown).toEqual({ ...aSection, arrival: { fraction: 0.4 } });
  });

  it('has no place to return to before a section is shown', () => {
    const open = createOpenSection();
    open.returnAt('bottom');
    expect(open.shown).toBeNull();
  });

  it('counts a move as a jump, except one that reads on', () => {
    const open = createOpenSection();
    open.jumped();
    open.readOn(() => open.jumped());
    expect(open.jumps.value).toBe(1);
    open.jumped();
    expect(open.jumps.value).toBe(2);
  });

  it('counts jumps again after a move that failed while reading on', () => {
    const open = createOpenSection();
    expect(() => open.readOn(() => { throw new Error('no next section'); })).toThrow('no next section');
    open.jumped();
    expect(open.jumps.value).toBe(1);
  });
});
