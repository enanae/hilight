// The word's sheet stays at the bottom while iOS pulls the whole page past its edge (Ane, 4 Dec), and the page has
// no pull past its edges.
import { describe, expect, it, vi } from 'vitest';
import { visibleAreaOf } from '../src/app/components/DefinitionPopup';

const { readFileSync } = await vi.importActual<{ readFileSync(path: string): Uint8Array }>('node:fs');

const view = (offsetTop: number, height = 812) => ({ offsetLeft: 0, offsetTop, width: 393, height });

describe('the visible area for the sheet', () => {
  it('stays the window while the page is pulled down or up past its edge', () => {
    expect(visibleAreaOf(view(-111), 393, 812)).toEqual({ left: 0, top: 0, right: 393, bottom: 812 });
    expect(visibleAreaOf(view(71), 393, 812)).toEqual({ left: 0, top: 0, right: 393, bottom: 812 });
  });

  it('follows the visual viewport while a keyboard makes it shorter', () => {
    expect(visibleAreaOf(view(120, 450), 393, 812)).toEqual({ left: 0, top: 120, right: 393, bottom: 570 });
  });

  it('is the window without a visual viewport', () => {
    expect(visibleAreaOf(null, 393, 812)).toEqual({ left: 0, top: 0, right: 393, bottom: 812 });
  });
});

describe('the page', () => {
  it('is not pulled past its edges', () => {
    const css = new TextDecoder().decode(readFileSync('src/styles/style.css'));
    const root = /html, body \{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(root).toMatch(/overscroll-behavior: none/);
  });
});
