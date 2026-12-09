import { afterEach, describe, expect, it } from 'vitest';
import { foldAfterScroll, foldTabLabelsOnScroll, tabRowsFor } from '../src/app/fold-tab-labels';

describe('tab words fold while scrolling down (fold-tab-labels.ts)', () => {
  afterEach(() => document.body.replaceChildren());

  it('folds on a scroll down past the top, and unfolds on a scroll up or at the top', () => {
    expect(foldAfterScroll(30, 60, 500)).toBe('fold');
    expect(foldAfterScroll(0, 10, 500)).toBeNull(); // still near the top
    expect(foldAfterScroll(60, 62, 500)).toBeNull(); // a wobble
    expect(foldAfterScroll(120, 100, 500)).toBe('unfold');
    expect(foldAfterScroll(10, 0, 500)).toBe('unfold');
    expect(foldAfterScroll(30, 60, 40)).toBeNull(); // too little to scroll to be worth it
  });

  it("finds the place's own tab rows, not another place's", () => {
    document.body.innerHTML = `
      <dialog class="one"><div class="body"></div><nav class="place-tabs"></nav>
        <div class="hl-popup"><nav class="place-tabs inner"></nav></div></dialog>`;
    const rows = tabRowsFor(document.querySelector('.body')!);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.classList.contains('inner')).toBe(false);
  });

  it('a click stops the rows following the scroll, so a tab just pressed stays where it is', () => {
    document.body.innerHTML = `<dialog><div class="body"></div><nav class="place-tabs"></nav></dialog>`;
    const body = document.querySelector('.body')!;
    const row = document.querySelector('.place-tabs')!;
    Object.defineProperties(body, { scrollHeight: { value: 1000 }, clientHeight: { value: 400 } });
    const stop = foldTabLabelsOnScroll(document);
    const scrollTo = (top: number) => {
      body.scrollTop = top;
      body.dispatchEvent(new Event('scroll'));
    };
    body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    scrollTo(0);
    scrollTo(100);
    expect(row.hasAttribute('data-folded')).toBe(true);
    // A tab pressed: its part opens at the top. The row stays folded until the reader scrolls again.
    row.dispatchEvent(new Event('click', { bubbles: true }));
    scrollTo(0);
    expect(row.hasAttribute('data-folded')).toBe(true);
    body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    scrollTo(0);
    expect(row.hasAttribute('data-folded')).toBe(false);
    stop();
  });
});
