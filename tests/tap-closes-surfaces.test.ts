import { beforeEach, describe, expect, it, vi } from 'vitest';
import { closeLightSurfaces, deskOpen, shelfOpen, textSheetOpen } from '../src/app/light-surfaces';
import { gestureScheme } from '../src/app/gesture-scheme';
import { clickChangesLevel } from '../src/app/level-ring';
import { definition } from '../src/app/state';

const { captured } = vi.hoisted(() => ({ captured: { onTapWord: undefined as undefined | ((span: HTMLElement) => boolean) } }));
vi.mock('../src/reader/reader', () => ({
  createReader: (options: { onTapWord: (span: HTMLElement) => boolean }) => {
    captured.onTapWord = options.onTapWord;
    return { book: { value: null }, close: vi.fn(), setLanguage: vi.fn() };
  },
}));
await import('../src/app/actions');

const word = () => document.createElement('span');

beforeEach(() => {
  closeLightSurfaces();
  definition.value = null;
});

describe('a tap on a word while the desk, the shelf or the Text sheet is open', () => {
  it('only closes the desk, and does not change the word', () => {
    deskOpen.value = true;
    expect(captured.onTapWord!(word())).toBe(true);
    expect(deskOpen.value).toBe(false);
  });

  it('only closes the shelf', () => {
    shelfOpen.value = true;
    expect(captured.onTapWord!(word())).toBe(true);
    expect(shelfOpen.value).toBe(false);
  });

  it('only closes the Text sheet', () => {
    textSheetOpen.value = true;
    expect(captured.onTapWord!(word())).toBe(true);
    expect(textSheetOpen.value).toBe(false);
  });

  it("leaves an ordinary tap to the reader when nothing is open, where a tap and a click change the level", () => {
    gestureScheme.value = 'ring';
    clickChangesLevel.value = true;
    expect(captured.onTapWord!(word())).toBe(false);
    gestureScheme.value = 'hold-menu';
    clickChangesLevel.value = false;
  });
});
