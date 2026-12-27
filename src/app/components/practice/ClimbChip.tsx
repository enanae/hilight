/** A word or phrase at the end of a session, wearing its level; a word answers a tap as any marked word does. */
import type { ComponentChildren, JSX } from 'preact';
import type { Step } from '../../../practice/steps';
import type { Level } from '../../../types';
import { shownForm } from '../../../vocab/shown-forms';
import { LevelMark } from '../LevelMark';
import { PanelWord } from '../vocab/PanelWord';

/** What the session's first answer did to an item. */
export interface Climb {
  item: string;
  text: string;
  lang: string;
  phrase: boolean;
  level: Level;
  /** The step of its first answer, whether that answer was right, the step it went to, and whether it passed Produce. */
  before: Step;
  correct: boolean;
  after: Step;
  passed: boolean;
  /** How many times in a row it has been right at Produce when it was due (schedule.ts). */
  passes: number;
}

export function ClimbChip({ climb, children }: { climb: Climb; children?: ComponentChildren }): JSX.Element {
  return (
    <span class="step-ladder-chip book-lang" data-level={climb.level} lang={climb.lang} dir="auto">
      {climb.phrase ? (
        <LevelMark level={climb.level}>{climb.text}</LevelMark>
      ) : (
        <PanelWord word={climb.text} level={climb.level} lang={climb.lang} opens>
          {shownForm(climb.lang, climb.text)}
        </PanelWord>
      )}
      {children}
    </span>
  );
}
