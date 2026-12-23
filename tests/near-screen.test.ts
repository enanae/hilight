import { describe, expect, it } from 'vitest';
import { nearScreen } from '../src/app/near-screen';

describe('near the screen', () => {
  it('is one signal per element, near where nothing can watch it', () => {
    const element = document.createElement('div');
    const near = nearScreen(element);
    expect(nearScreen(element)).toBe(near);
    expect(near.value).toBe(typeof IntersectionObserver === 'undefined');
  });
});
