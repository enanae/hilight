/** Room at a panel's foot, so that what was pressed can stay under the finger (src/app/keep-under-finger.ts). */
import { describe, expect, it } from 'vitest';
import { makeRoomToScrollTo } from '../src/app/keep-under-finger';

/** More readings of the panel's height than any press needs: a loop that never ends stops here instead of hanging. */
const TOO_MANY_READINGS = 1000;

/** A panel `view` px high whose content makes way for any room it is given, so that it never scrolls further. */
function panelThatNeverGrows(view: number): HTMLElement {
  const panel = document.createElement('div');
  document.body.append(panel);
  let readings = 0;
  const height = () => {
    if (++readings > TOO_MANY_READINGS) throw new Error('makeRoomToScrollTo does not end');
    return view;
  };
  Object.defineProperties(panel, { clientHeight: { get: () => view }, scrollHeight: { get: height } });
  return panel;
}

describe('makeRoomToScrollTo', () => {
  it.each([700, 700.4, 700.6])('gives up, and takes its room back, in a panel that cannot scroll to %s px', (top) => {
    const panel = panelThatNeverGrows(500);
    makeRoomToScrollTo(panel, top, panel);
    expect(panel.style.paddingBottom).toBe('');
  });
});
