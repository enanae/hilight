/**
 * The end of a session (story P7): for a warm-up, how much more of the
 * pages ahead the reader knows now, and how the saved phrases went; then
 * every word and phrase of the session with what the session did to its
 * step. A word that passed Say it gets "Keep practising" and "Known"; a word
 * that climbed into the next level's starting step gets "Keep <level>" and
 * "Move to <next level>" (story P8), each under a line that says why. The two sit side by side and stay in
 * place, so a choice can be changed until the screen is closed. Practice
 * changes no level by itself (design rule 4). The first end screen in a
 * language says once what the three steps are (fix story FS10).
 */
import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Readiness } from '../../../practice/ahead';
import { stepsExplained } from '../../../practice/settings';
import { stepChangeText, type Step } from '../../../practice/steps';
import { KNOWN, type Level } from '../../../types';
import { formatCount } from '../../format';
import { levels } from '../../state';
import { LevelMark } from '../LevelMark';
import { PanelWord } from '../vocab/PanelWord';
import { BackButton } from './BackButton';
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
  /** "Ready for chapter III" after a warm-up, else "Done for now". */
  title: string;
  /** For a warm-up: the share known before and now, and what the line calls it ("Words you know in it"). */
  readyLabel: string;
  warmUp: { before: Readiness; after: Readiness } | null;
  /** For any other session: the language's name and how many of its saved words are Known and saved, before the session's choices. */
  known: { language: string; count: number; saved: number } | null;
  /** The main button: "Start chapter III", "Read on" or "Close". */
  doneLabel: string | null;
  onDone(): void;
  /** Set the item's level (the reader chose a level the screen offered, or went back to the one it had). */
  onLevel(row: EndRow, level: Level): void;
}

/** "One word is ready for a new level." (round 4); nothing when none is. */
function offersText(count: number): string | null {
  if (count === 0) return null;
  return count === 1 ? 'One word is ready for a new level.' : `${formatCount(count)} words are ready for a new level.`;
}

export function SessionEnd({ rows, summary, title, readyLabel, warmUp, known, doneLabel, onDone, onLevel }: Props): JSX.Element {
  const config = levels.value;
  const done = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => done.current?.focus({ preventScroll: true }), []);
  const [chosen, setChosen] = useState<ReadonlyMap<string, Level>>(new Map());
  const name = (level: Level) => config.find((l) => l.id === level)?.name ?? '';
  const phrases = rows.filter((row) => row.phrase);
  const offers = offersText(rows.filter((row) => row.offer !== null).length);
  // The first end screen in a language says what the steps are, once (fix story FS10).
  const lang = rows[0]?.lang;
  const [explain] = useState(() => lang !== undefined && !stepsExplained.peek().includes(lang));
  useEffect(() => {
    if (explain && lang !== undefined) stepsExplained.value = [...stepsExplained.peek(), lang];
  }, []);
  const madeKnown = rows.filter((row) => row.level !== KNOWN && chosen.get(row.item) === KNOWN && !row.phrase).length;

  function choose(row: EndRow, level: Level): void {
    setChosen(new Map(chosen).set(row.item, level));
    onLevel(row, level);
  }

  return (
    <>
      <div class="practice-end">
        {/* "‹ Undo" beside the result, away from Close in the last row (round E, CF9). */}
        <div class="practice-end-head">
          <h3 class="practice-end-title">{title}</h3>
          <BackButton small />
        </div>
        <p id="practice-summary" class={rows.length > 0 ? 'visually-hidden' : 'practice-summary'}>
          {summary}
        </p>
        {warmUp && (
          <ReadinessBar readiness={warmUp.after} before={warmUp.before} label={readyLabel}>
            {phrases.length > 0 && (
              <p class="practice-ready-line">
                <span>Saved phrases there you knew today</span>{' '}
                <b>
                  {formatCount(phrases.filter((row) => row.correct).length)} of {formatCount(phrases.length)}
                </b>
              </p>
            )}
          </ReadinessBar>
        )}
        {known && (
          <div class="practice-known">
            <p class="practice-known-line">
              {formatCount(known.count + madeKnown)} {known.count + madeKnown === 1 ? 'word' : 'words'} known in {known.language}
            </p>
            <div class="practice-ready-bar" aria-hidden="true">
              <i data-level={KNOWN} style={{ width: `${known.saved === 0 ? 0 : ((known.count + madeKnown) / known.saved) * 100}%` }} />
            </div>
          </div>
        )}
        {explain && (
          <p class="practice-note practice-explain">
            Each word climbs three steps: Recognise is picking its definition, Remember is recalling its definition, and Produce is recalling the word itself.
          </p>
        )}
        {offers && <p class="practice-calm">{offers}</p>}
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
                  <span class={'practice-end-change' + (row.correct ? ' climbed' : '')}>{stepChangeText(row.before, row.correct)}</span>
                </div>
                {row.offer !== null && (
                  <>
                    <p class="practice-end-ask">{row.offer === KNOWN ? 'Do you know it now?' : `Ready for ${name(row.offer)}?`}</p>
                    <div class="joined-row practice-end-choice" role="group" aria-label={`Level of ${row.text}`}>
                      {/* Each level named here wears its mark, as in the word panel's level row (CS2). */}
                      <button type="button" aria-pressed={pick === row.level} onClick={() => choose(row, row.level)}>
                        {row.offer === KNOWN ? (
                          'Keep practising'
                        ) : (
                          <span>
                            Keep <LevelMark level={row.level}>{name(row.level)}</LevelMark>
                          </span>
                        )}
                      </button>
                      <button type="button" aria-pressed={pick === row.offer} onClick={() => choose(row, row.offer!)}>
                        {row.offer === KNOWN ? (
                          <LevelMark level={KNOWN}>{name(KNOWN)}</LevelMark>
                        ) : (
                          <span>
                            Move to <LevelMark level={row.offer}>{name(row.offer)}</LevelMark>
                          </span>
                        )}
                      </button>
                    </div>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      {/* The main action ("Read on", "Start chapter III") above the Close row; with none, no second Close (CF9). */}
      {doneLabel !== null && (
        <div class="practice-actions practice-end-actions">
          <button ref={done} type="button" class="btn-primary" aria-describedby="practice-summary" onClick={onDone}>
            {doneLabel}
          </button>
        </div>
      )}
    </>
  );
}
