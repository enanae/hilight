/**
 * The end of a session (story P7): for a warm-up, how much more of the
 * pages ahead the reader knows now, and how the saved phrases went; then
 * every word and phrase of the session with what the session did to its
 * step. A word that passed Say it gets "Keep practising" and "Known"; a word
 * that climbed into the next level's starting step gets "Keep <level>" and
 * "Move to <next level>" (story P8). The two sit side by side and stay in
 * place, so a choice can be changed until the screen is closed. Practice
 * changes no level by itself (design rule 4).
 */
import type { JSX } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Readiness } from '../../../practice/ahead';
import { STEP_NAMES, stepChangeText, type StartStep, type Step } from '../../../practice/steps';
import { suggestionExplained } from '../../../practice/settings';
import { KNOWN, type Level } from '../../../types';
import { formatCount } from '../../format';
import { levels } from '../../state';
import { LevelMark } from '../LevelMark';
import { PanelWord } from '../vocab/PanelWord';
import { ReadinessBar } from './ReadinessBar';

export interface EndRow {
  item: string;
  phrase: boolean;
  text: string;
  lang: string;
  /** The level the item had when the session took it. */
  level: Level;
  /** The step its first answer was given at, and whether it was right. */
  before: Step;
  correct: boolean;
  /** The level the end screen offers, or null. */
  offer: Level | null;
}

interface Props {
  rows: readonly EndRow[];
  /** What was practised and how it went, in one line: heard with the main button, and shown when there are no rows. */
  summary: string;
  starts: ReadonlyMap<Level, StartStep>;
  /** For a warm-up: the share known before and now, and how the phrases went. */
  warmUp: { before: Readiness; after: Readiness } | null;
  /** The main button: "Start chapter III", "Read on" or "Close". */
  doneLabel: string;
  onDone(): void;
  onAgain(): void;
  /** Set the item's level (the reader chose a level the screen offered, or went back to the one it had). */
  onLevel(row: EndRow, level: Level): void;
}

export function SessionEnd({ rows, summary, starts, warmUp, doneLabel, onDone, onAgain, onLevel }: Props): JSX.Element {
  const config = levels.value;
  const done = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => done.current?.focus({ preventScroll: true }), []);
  const [chosen, setChosen] = useState<ReadonlyMap<string, Level>>(new Map());
  // The first time a level is offered, one line says why (story P8).
  const [explain] = useState(() => !suggestionExplained.value);
  const firstOffer = rows.find((row) => row.offer !== null && row.offer !== KNOWN && !row.phrase);
  useLayoutEffect(() => {
    if (firstOffer) suggestionExplained.value = true;
  }, []);
  const name = (level: Level) => config.find((l) => l.id === level)?.name ?? '';
  const phrases = rows.filter((row) => row.phrase);

  function choose(row: EndRow, level: Level): void {
    setChosen(new Map(chosen).set(row.item, level));
    onLevel(row, level);
  }

  return (
    <>
      <h3 class="practice-end-title">Done for now</h3>
      <p id="practice-summary" class={rows.length > 0 ? 'visually-hidden' : 'practice-summary'}>
        {summary}
      </p>
      {warmUp && (
        <>
          <ReadinessBar readiness={warmUp.after} before={warmUp.before} />
          {phrases.length > 0 && (
            <p class="practice-note">
              Saved phrases in it you knew today: {formatCount(phrases.filter((row) => row.correct).length)} of {formatCount(phrases.length)}
            </p>
          )}
        </>
      )}
      {explain && firstOffer && (
        <p class="practice-note practice-explain">
          {name(firstOffer.offer!)} starts at {STEP_NAMES[starts.get(firstOffer.offer!) as Step]}, so <span lang={firstOffer.lang}>{firstOffer.text}</span> is ready for {name(firstOffer.offer!)}.
        </p>
      )}
      <ul class="practice-end-rows">
        {rows.map((row) => {
          const pick = chosen.get(row.item) ?? row.level;
          return (
            <li key={row.item}>
              <div class="practice-end-row">
                <span class="practice-end-item book-lang" lang={row.lang} dir="auto">
                  {row.phrase ? (
                    <LevelMark level={pick}>{row.text}</LevelMark>
                  ) : (
                    <PanelWord word={row.text} level={pick} lang={row.lang}>
                      {row.text}
                    </PanelWord>
                  )}
                </span>
                <span class="practice-end-change">{stepChangeText(row.before, row.correct)}</span>
              </div>
              {row.offer !== null && (
                <div class="practice-end-choice" role="group" aria-label={`Level of ${row.text}`}>
                  <button type="button" class="btn-secondary" aria-pressed={pick === row.level} onClick={() => choose(row, row.level)}>
                    {row.offer === KNOWN ? 'Keep practising' : `Keep ${name(row.level)}`}
                  </button>
                  <button type="button" class="btn-secondary" aria-pressed={pick === row.offer} onClick={() => choose(row, row.offer!)}>
                    {row.offer === KNOWN ? name(KNOWN) : `Move to ${name(row.offer)}`}
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <div class="practice-actions practice-end-actions">
        <button ref={done} type="button" class="btn-primary" aria-describedby="practice-summary" onClick={onDone}>
          {doneLabel}
        </button>
        <button type="button" class="btn-secondary" onClick={onAgain}>
          Practise again
        </button>
      </div>
    </>
  );
}
