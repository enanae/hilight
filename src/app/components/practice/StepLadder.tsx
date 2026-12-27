/**
 * What a session did to the words' steps, drawn (grey-text story GT2, in place of the paragraph that explained the
 * steps): four columns in one row (story CH6), Recognise, Remember, Choose and Produce, each under its step circle (a
 * quarter, a half, three quarters, full), holding the words that climbed INTO that step today as chips with ↑. A word
 * that was right at Produce, the last step, is listed under the ladder with how far it is from Known (WayToKnown). A
 * chip is the word wearing its level, and answers a tap like any such word.
 */
import type { JSX } from 'preact';
import { RECOGNISE, STEP_NAMES, type Step } from '../../../practice/steps';
import { ClimbChip, type Climb } from './ClimbChip';
import { WayToKnown } from './WayToKnown';

export function StepLadder({ climbs }: { climbs: readonly Climb[] }): JSX.Element | null {
  const right = climbs.filter((climb) => climb.correct);
  const into = (step: Step) => right.filter((climb) => !climb.passed && climb.after === step);
  const passed = right.filter((climb) => climb.passed);
  if (right.length === 0) return null;
  return (
    <div class="step-ladder">
      <ol class="step-ladder-steps">
        {STEP_NAMES.map((name, step) => (
          <li key={name}>
            <StepCircle step={step as Step} />
            <span class="step-ladder-name">{name}</span>
            {step !== RECOGNISE &&
              into(step as Step).map((climb) => (
                <ClimbChip key={climb.item} climb={climb}>
                  <span aria-hidden="true"> ↑</span>
                  <span class="visually-hidden"> moved up to {name}</span>
                </ClimbChip>
              ))}
          </li>
        ))}
      </ol>
      {passed.length > 0 && <WayToKnown climbs={passed} />}
    </div>
  );
}

/** Each step's fill as a path inside the circle, clockwise from the top: a quarter, a half, three quarters; Produce is full. */
const FILLS = ['M12 12V3A9 9 0 0 1 21 12Z', 'M12 3A9 9 0 0 1 12 21Z', 'M12 12V3A9 9 0 1 1 3 12Z', null] as const;

/** A step's circle, filled a quarter, a half, three quarters or fully: the same fills as the session's dots. */
export function StepCircle({ step, size = 22 }: { step: Step; size?: number }): JSX.Element {
  const fill = FILLS[step];
  return (
    <svg class="step-ladder-circle" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="9" fill={fill ? 'none' : 'currentColor'} stroke="currentColor" stroke-width="1.75" />
      {fill && <path d={fill} fill="currentColor" />}
    </svg>
  );
}
