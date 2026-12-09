import { cleanup, render } from '@testing-library/preact';
import { afterEach, describe, expect, it } from 'vitest';
import { useArrivesAfterWait, WAIT_SHOWN_MS } from '../src/app/use-arrives-after-wait';

let clock = 0;
const seen: boolean[] = [];
function Probe({ waiting }: { waiting: boolean }) {
  seen.push(useArrivesAfterWait(waiting, () => clock));
  return null;
}

function drawn(steps: Array<[boolean, number]>): boolean[] {
  seen.length = 0;
  clock = 0;
  const { rerender } = render(<Probe waiting={steps[0]![0]} />);
  for (const [waiting, at] of steps.slice(1)) {
    clock = at;
    rerender(<Probe waiting={waiting} />);
  }
  return [...seen];
}

describe('useArrivesAfterWait', () => {
  afterEach(cleanup);

  it('says nothing arrived after a wait too short to be shown', () => {
    expect(drawn([[true, 0], [false, WAIT_SHOWN_MS - 1]])).toEqual([false, false]);
  });

  it('says it arrived after a wait the reader saw, and keeps saying so until the next wait', () => {
    expect(drawn([[true, 0], [false, WAIT_SHOWN_MS], [false, WAIT_SHOWN_MS + 50], [true, 900]])).toEqual([false, true, true, false]);
  });

  it('never fades in what was there from the first draw', () => {
    expect(drawn([[false, 0], [false, 1000]])).toEqual([false, false]);
  });
});
