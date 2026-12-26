/**
 * How much of the page a phone's keyboard leaves is worked out in one place, visible-area.ts. On 25 Dec 2026 it was
 * worked out in six, in three ways.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { placeMenu } from '../src/app/components/InkPill';

const { readdirSync, readFileSync } = await vi.importActual<{
  readdirSync(path: string, options: { recursive: true; encoding: 'utf8' }): string[];
  readFileSync(path: string, encoding: 'utf8'): string;
}>('node:fs');

afterEach(() => vi.unstubAllGlobals());

/** An element standing from `top` to `bottom`, on an iPhone 393 px wide. */
function standing(top: number, bottom: number): HTMLElement {
  const element = document.createElement('div');
  element.getBoundingClientRect = () => new DOMRect(0, top, 393, bottom - top);
  Object.defineProperty(element, 'offsetHeight', { value: bottom - top });
  return element;
}

function menuIn(frame: HTMLElement, height: number): HTMLElement {
  const menu = standing(0, height);
  Object.defineProperty(menu, 'offsetParent', { value: frame });
  return menu;
}

describe('a menu opened while the keyboard is up', () => {
  /** What the iPhone simulator says with the keyboard up: 377 of the window's 714 px are left to see. */
  function keyboardUp(pageMovedBy: number): void {
    vi.stubGlobal('visualViewport', { offsetLeft: 0, offsetTop: pageMovedBy, pageLeft: 0, pageTop: pageMovedBy, width: 393, height: 377 });
    vi.stubGlobal('scrollY', pageMovedBy);
  }

  it.each([
    ['the page stands still', 0],
    ['Safari has moved the page up', 337],
  ])('stays above the keyboard when %s', (_, pageMovedBy) => {
    keyboardUp(pageMovedBy);
    const menu = menuIn(standing(-pageMovedBy, 714 - pageMovedBy), 200);
    placeMenu(standing(300, 340), menu);
    const bottomOnScreen = parseFloat(menu.style.top) - pageMovedBy + 200;
    expect(bottomOnScreen).toBeLessThanOrEqual(300);
    expect(menu.style.maxHeight).toBe('');
  });
});

describe('the visible part of the page', () => {
  it('is asked for in visible-area.ts alone', () => {
    // page-scroll.ts puts back a page that Safari left scrolled: it follows the keyboard, and places nothing.
    // use-part-behind-keyboard.ts measures how much of a place the keyboard covers, so that the place can be shorter.
    const asking = readdirSync('src/app', { recursive: true, encoding: 'utf8' })
      .filter((file) => /\.tsx?$/.test(file) && /visualViewport/.test(readFileSync(`src/app/${file}`, 'utf8')))
      .sort();
    expect(asking).toEqual(['components/use-part-behind-keyboard.ts', 'page-scroll.ts', 'visible-area.ts']);
  });
});
