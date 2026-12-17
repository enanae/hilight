// Making room for the Contents or Vocabulary column wider than a phone (story W1).
import { describe, expect, it } from 'vitest';
import { clearsBySliding, pageShift } from '../src/app/page-room';

// A 1280 px window with a 720 px text centred in it: a right margin of 280 px.
const laptop = { roomLeft: 0, roomRight: 1280, textLeft: 280, textRight: 1000 };

describe('pageShift', () => {
  it('leaves the page where it is with no column open', () => {
    expect(pageShift({ ...laptop, column: 0 })).toBe(0);
  });

  it('leaves the page where it is when the margin is wide enough for the column', () => {
    expect(pageShift({ roomLeft: 0, roomRight: 1440, textLeft: 360, textRight: 1080, column: 340 })).toBe(0);
  });

  it('centres the text in the room left of the column when the margin is too narrow (the frame: 170 px)', () => {
    expect(pageShift({ ...laptop, column: 340 })).toBe(-170);
  });

  it('keeps the text 16 px from the window edge when the room is too small for both', () => {
    expect(pageShift({ roomLeft: 0, roomRight: 900, textLeft: 90, textRight: 810, column: 340 })).toBe(-74);
  });

  it('never moves the page right', () => {
    expect(pageShift({ roomLeft: 0, roomRight: 900, textLeft: 10, textRight: 890, column: 340 })).toBe(0);
  });

  it('in a right-to-left book on a computer, slides the page right, clear of a column on the left', () => {
    expect(pageShift({ ...laptop, column: 340, side: 'left' })).toBe(170);
  });

  it('with a column on the left, keeps the text 16 px from the right edge and never moves the page left', () => {
    expect(pageShift({ roomLeft: 0, roomRight: 900, textLeft: 90, textRight: 810, column: 340, side: 'left' })).toBe(74);
    expect(pageShift({ roomLeft: 0, roomRight: 900, textLeft: 10, textRight: 890, column: 340, side: 'left' })).toBe(0);
    expect(pageShift({ roomLeft: 0, roomRight: 1440, textLeft: 360, textRight: 1080, column: 340, side: 'left' })).toBe(0);
  });

  it('steps a block of vertical columns left as one piece (story V5: 16 columns of 42 px in a 1280 px window)', () => {
    expect(pageShift({ roomLeft: 0, roomRight: 1280, textLeft: 304, textRight: 976, column: 340 })).toBe(-170);
  });
});

describe('clearsBySliding', () => {
  it('slides when the text fits in the room left of the column (a laptop: 720 px of text, 840 px of room)', () => {
    expect(clearsBySliding(720, 840)).toBe(true);
  });
  it('rewraps when no slide can clear the column (a tablet: 700 px of text, 360 px of room; design check, 17 Dec)', () => {
    expect(clearsBySliding(700, 360)).toBe(false);
  });
  it('slides, as before, while the text is not laid out yet', () => {
    expect(clearsBySliding(0, 360)).toBe(true);
  });
});
