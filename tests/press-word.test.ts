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

  it('says Click for a pen, which the page takes as a mouse (a pen tap is a click, a pen hold opens the definition)', async () => {
    vi.resetModules();
    const { pressWord } = await import('../src/app/input-modality');
    window.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch' }));
    expect(pressWord()).toBe('Tap');
    window.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'pen' }));
    expect(pressWord()).toBe('Click');
  });
});
