/**
 * How much of the page a phone's keyboard leaves is worked out in one place, visible-area.ts. On 25 Dec 2026 it was
 * worked out in six, in three ways, and a menu forgot that Safari moves the page up over the keyboard.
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
  it('uses all the room above the keyboard when Safari has moved the page up', () => {
    // 390 px are left to see, and Safari shows the page from 315 px down: what is seen ends at 705 px.
    vi.stubGlobal('visualViewport', { offsetLeft: 0, offsetTop: 315, width: 393, height: 390 });
    const menu = menuIn(standing(0, 812), 200);
    placeMenu(standing(400, 440), menu);
    expect(parseFloat(menu.style.top)).toBeGreaterThan(440);
    expect(menu.style.maxHeight).toBe('');
  });
});

describe('the visible part of the page', () => {
  it('is asked for in visible-area.ts alone', () => {
    // page-scroll.ts puts back a page that Safari left scrolled: it follows the keyboard, and places nothing.
    const asking = readdirSync('src/app', { recursive: true, encoding: 'utf8' })
      .filter((file) => /\.tsx?$/.test(file) && /visualViewport/.test(readFileSync(`src/app/${file}`, 'utf8')))
      .sort();
    expect(asking).toEqual(['page-scroll.ts', 'visible-area.ts']);
  });
});
