import { afterEach, describe, expect, it } from 'vitest';
import { fitInView } from '../src/app/fit-in-view';

/** A sheet laid out at `top` in a window 812 px tall, drawn `shift` px lower by its rise (motion.css). */
function sheet(top: number, height: number, shift: number): HTMLElement {
  const el = document.createElement('div');
  document.body.append(el);
  el.getBoundingClientRect = () => new DOMRect(0, top + shift, 375, height);
  Object.defineProperties(el, { offsetParent: { value: null }, offsetTop: { value: top }, offsetLeft: { value: 0 } });
  return el;
}

describe('keeping a sheet in view (fit-in-view.ts)', () => {
  afterEach(() => document.body.replaceChildren());

  it('fits a sheet by where it comes to rest, not where its rise starts below the screen', () => {
    innerHeight = 812;
    const rising = sheet(400, 400, 412);
    fitInView(rising);
    expect(rising.style.maxHeight).toBe('');
  });

  it('still gives a sheet taller than the room below its top a height to scroll in', () => {
    innerHeight = 812;
    const tall = sheet(512, 400, 0);
    fitInView(tall);
    expect(tall.style.maxHeight).toBe('292px');
  });
});
