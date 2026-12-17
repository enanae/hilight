import { describe, expect, it, vi } from 'vitest';

describe('mouse or finger', () => {
  it('follows what the reader last pressed with, for every word the app shows', async () => {
    vi.resetModules();
    const { pressWord, pointsWithMouse } = await import('../src/app/input-modality');
    window.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'mouse' }));
    expect(pointsWithMouse()).toBe(true);
    expect(pressWord()).toBe('Click');
    window.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch' }));
    expect(pointsWithMouse()).toBe(false);
    expect(pressWord()).toBe('Tap');
  });
});
