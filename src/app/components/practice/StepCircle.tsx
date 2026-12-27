/** The circle that stands for one of Practice's four steps: a quarter, a half, three quarters or fully filled. */
import type { JSX } from 'preact';
import type { Step } from '../../../practice/steps';

/** Each step's fill as a path inside the circle, clockwise from the top: a quarter, a half, three quarters; Produce is full. */
const FILLS = ['M12 12V3A9 9 0 0 1 21 12Z', 'M12 3A9 9 0 0 1 12 21Z', 'M12 12V3A9 9 0 1 1 3 12Z', null] as const;

/** A step's circle, filled a quarter, a half, three quarters or fully: the same fills as the session's dots. */
export function StepCircle({ step, size = 22 }: { step: Step; size?: number }): JSX.Element {
  const fill = FILLS[step];
  return (
    <svg class="step-circle" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="9" fill={fill ? 'none' : 'currentColor'} stroke="currentColor" stroke-width="1.75" />
      {fill && <path d={fill} fill="currentColor" />}
    </svg>
  );
}
