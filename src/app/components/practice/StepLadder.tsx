/**
 * What a session did to the words' steps, drawn (grey-text story GT2, in place of the paragraph that explained the
 * three steps): three columns, Recognise, Remember and Produce, each under its step circle (a quarter, a half, full),
 * holding the words that climbed INTO that step today as chips with ↑. A word that passed all three is listed under
 * the ladder with "passed all three". A chip is the word wearing its level, and answers a tap like any such word.
 */
import type { JSX } from 'preact';
import { RECOGNISE, SAY_IT, STEP_NAMES, type Step } from '../../../practice/steps';
import type { Level } from '../../../types';
import { LevelMark } from '../LevelMark';
import { PanelWord } from '../vocab/PanelWord';

export interface Climb {
  item: string;
  text: string;
  lang: string;
  phrase: boolean;
  level: Level;
  /** The step of its first answer, and whether that answer was right. */
  before: Step;
  correct: boolean;
}

export function StepLadder({ climbs }: { climbs: readonly Climb[] }): JSX.Element | null {
  const right = climbs.filter((climb) => climb.correct);
  const into = (step: Step) => right.filter((climb) => climb.before + 1 === step);
  const passed = right.filter((climb) => climb.before === SAY_IT);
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
                <Chip key={climb.item} climb={climb}>
                  <span aria-hidden="true"> ↑</span>
                  <span class="visually-hidden"> moved up to {name}</span>
                </Chip>
              ))}
          </li>
        ))}
      </ol>
      {passed.length > 0 && (
        <p class="step-ladder-passed">
          {passed.map((climb) => (
            <Chip key={climb.item} climb={climb}>
              <span aria-hidden="true"> ✓</span>
            </Chip>
          ))}
          <span>passed all three steps</span>
        </p>
      )}
    </div>
  );
}

function Chip({ climb, children }: { climb: Climb; children: JSX.Element | JSX.Element[] }): JSX.Element {
  return (
    <span class="step-ladder-chip book-lang" data-level={climb.level} lang={climb.lang} dir="auto">
      {climb.phrase ? (
        <LevelMark level={climb.level}>{climb.text}</LevelMark>
      ) : (
        <PanelWord word={climb.text} level={climb.level} lang={climb.lang} opens>
          {climb.text}
        </PanelWord>
      )}
      {children}
    </span>
  );
}

/** A step's circle, filled a quarter, a half or fully: the same fills as the session's dots. */
function StepCircle({ step }: { step: Step }): JSX.Element {
  const fill = step === 0 ? 'M12 12V3A9 9 0 0 1 21 12Z' : step === 1 ? 'M12 3A9 9 0 0 1 12 21Z' : null;
  return (
    <svg class="step-ladder-circle" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="9" fill={fill ? 'none' : 'currentColor'} stroke="currentColor" stroke-width="1.75" />
      {fill && <path d={fill} fill="currentColor" />}
    </svg>
  );
}
