import { beforeEach, describe, expect, it, vi } from 'vitest';
import { closeLightSurfaces, deskOpen, shelfOpen, textSheetOpen } from '../src/app/light-surfaces';
import { gestureScheme } from '../src/app/gesture-scheme';
import { clickChangesLevel } from '../src/app/level-ring';
import { definition } from '../src/app/state';

const { captured } = vi.hoisted(() => ({ captured: { onTapWord: undefined as undefined | ((span: HTMLElement) => void), setLevel: vi.fn(async () => {}) } }));
vi.mock('../src/reader/reader', () => ({
  createReader: (options: { onTapWord: (span: HTMLElement) => void }) => {
    captured.onTapWord = options.onTapWord;
    return { book: { value: null }, close: vi.fn(), setLanguage: vi.fn(), stepsStartAt: vi.fn(), levelAfter: () => 1, setLevel: captured.setLevel };
  },
}));
await import('../src/app/actions');

const word = () => {
  const span = document.createElement('span');
  span.className = 'hl-word';
  span.dataset.word = 'casa';
  return span;
};

beforeEach(() => {
  closeLightSurfaces();
  definition.value = null;
  captured.setLevel.mockClear();
  gestureScheme.value = 'ring';
  clickChangesLevel.value = true;
});

describe('a tap on a word while the desk, the shelf or the Text sheet is open', () => {
  it('only closes the desk, and does not change the word', () => {
    deskOpen.value = true;
    captured.onTapWord!(word());
    expect(captured.setLevel).not.toHaveBeenCalled();
    expect(definition.value).toBeNull();
    expect(deskOpen.value).toBe(false);
  });

  it('only closes the shelf', () => {
    shelfOpen.value = true;
    captured.onTapWord!(word());
    expect(captured.setLevel).not.toHaveBeenCalled();
    expect(definition.value).toBeNull();
    expect(shelfOpen.value).toBe(false);
  });

  it('only closes the Text sheet', () => {
    textSheetOpen.value = true;
    captured.onTapWord!(word());
    expect(captured.setLevel).not.toHaveBeenCalled();
    expect(definition.value).toBeNull();
    expect(textSheetOpen.value).toBe(false);
  });

  it('changes the level when nothing is open, where a click does that', () => {
    captured.onTapWord!(word());
    expect(captured.setLevel).toHaveBeenCalledOnce();
  });
});
