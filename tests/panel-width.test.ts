// The vocabulary panel's width: its bounds for a window, and the width kept for next time.
import { beforeEach, describe, expect, it } from 'vitest';
import { clampWidth, PANEL_WIDTH_KEY, PLACE_LIMITS_REM, readPanelWidth, savePanelWidth, widthBounds } from '../src/app/panel-width';

describe('widthBounds', () => {
  it('runs from the panel’s own width to 48rem on a wide window', () => {
    expect(widthBounds(1440, 16)).toEqual({ min: 375, max: 768 });
  });

  it('leaves the book 22.5rem on a narrower window', () => {
    expect(widthBounds(1000, 16)).toEqual({ min: 375, max: 640 });
  });

  it('never goes below the panel’s own width, however narrow the window', () => {
    expect(widthBounds(600, 16)).toEqual({ min: 375, max: 375 });
  });

  it('grows with the text size', () => {
    expect(widthBounds(2000, 20)).toEqual({ min: 468.75, max: 960 });
  });

  it('lets Sort narrow below its own width, to 30rem, and widen to 60rem', () => {
    expect(widthBounds(1440, 16, 640, PLACE_LIMITS_REM.sort)).toEqual({ min: 480, max: 960 });
  });

  it('still leaves the book 22.5rem beside Sort', () => {
    expect(widthBounds(1280, 16, 640, PLACE_LIMITS_REM.sort)).toEqual({ min: 480, max: 920 });
  });
});

describe('clampWidth', () => {
  const bounds = { min: 375, max: 768 };
  it('keeps a width inside the bounds, in whole pixels', () => {
    expect(clampWidth(500.4, bounds)).toBe(500);
  });
  it('stops at each end', () => {
    expect(clampWidth(100, bounds)).toBe(375);
    expect(clampWidth(2000, bounds)).toBe(768);
  });
});

describe('the kept width', () => {
  beforeEach(() => localStorage.clear());

  it('is none at first', () => {
    expect(readPanelWidth()).toBeNull();
  });

  it('is read back as it was saved', () => {
    savePanelWidth(512.6);
    expect(localStorage.getItem(PANEL_WIDTH_KEY)).toBe('513');
    expect(readPanelWidth()).toBe(513);
  });

  it('goes back to none when the panel goes back to its own width', () => {
    savePanelWidth(512);
    savePanelWidth(null);
    expect(readPanelWidth()).toBeNull();
  });

  it('ignores what is not a width', () => {
    localStorage.setItem(PANEL_WIDTH_KEY, 'wide');
    expect(readPanelWidth()).toBeNull();
  });
});
