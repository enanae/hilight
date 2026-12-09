// The word's sheet stays at the bottom while iOS pulls the whole page past its edge (Ane, 4 Dec), and the page has
// no pull past its edges.
import { describe, expect, it, vi } from 'vitest';
import { clearOfSides, visibleAreaOf } from '../src/app/components/popup-place';

const { readFileSync } = await vi.importActual<{ readFileSync(path: string): Uint8Array }>('node:fs');

const view = (offsetTop: number, height = 812) => ({ offsetLeft: 0, offsetTop, width: 393, height });

describe('the visible area for the sheet', () => {
  it('stays the window while the page is pulled down past its top', () => {
    expect(visibleAreaOf(view(-111), 393, 812)).toEqual({ left: 0, top: 0, right: 393, bottom: 812 });
  });

  it('follows the visual viewport while a keyboard is up, also where iOS scrolled the page for it', () => {
    expect(visibleAreaOf(view(120, 450), 393, 812)).toEqual({ left: 0, top: 120, right: 393, bottom: 570 });
    // Measured on iOS with the Note box focused: the page scrolled by 315, the window 497 tall.
    expect(visibleAreaOf(view(315, 390), 393, 497)).toEqual({ left: 0, top: 315, right: 393, bottom: 705 });
  });

  it('is the window without a visual viewport', () => {
    expect(visibleAreaOf(null, 393, 812)).toEqual({ left: 0, top: 0, right: 393, bottom: 812 });
  });

  it('keeps clear of a notch at the sides (a phone on its side)', () => {
    expect(clearOfSides({ left: 0, top: 0, right: 812, bottom: 375 }, { left: 47, right: 47 })).toEqual({ left: 47, top: 0, right: 765, bottom: 375 });
  });
});

describe('the page', () => {
  it('is not pulled past its edges', () => {
    const css = new TextDecoder().decode(readFileSync('src/styles/style.css'));
    const root = /html, body \{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(root).toMatch(/overscroll-behavior: none/);
  });
});
