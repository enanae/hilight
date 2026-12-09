import { describe, expect, it } from 'vitest';
import { comeInFromClosed } from '../src/app/comes-in';

describe('a panel coming in the first time (comes-in.ts)', () => {
  it('is worked out closed, with nothing moving, before it opens', () => {
    const panel = document.createElement('div');
    panel.className = 'toc-panel open';
    document.body.append(panel);
    const seen: string[] = [];
    const real = window.getComputedStyle;
    window.getComputedStyle = (el: Element) => {
      seen.push(`${el.className} transition:${(el as HTMLElement).style.transition}`);
      return real(el);
    };
    try {
      comeInFromClosed(panel);
    } finally {
      window.getComputedStyle = real;
    }
    expect(seen).toEqual(['toc-panel transition:none']);
    expect(panel.className).toBe('toc-panel open');
    expect(panel.style.transition).toBe('');
    panel.remove();
  });
});
