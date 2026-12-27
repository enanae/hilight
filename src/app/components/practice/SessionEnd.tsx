/**
 * The end of a session (story P7): for a warm-up, how much more of the
 * pages ahead the reader knows now, and how the saved phrases went; then
 * what the session did to each word, drawn as stairs up to Known (WordStairs), and a row for each
 * word that moved to a new level or is ready for one. A word that passed Produce gets "Keep practising" and "Known"; a word
 * that climbed into the next level's starting step gets "Keep <level>" and
 * "Move to <next level>" (story P8), each under a line that says why. The two sit side by side and stay in
 * place, so a choice can be changed until the screen is closed. With "Let
 * Practice move words between levels" on (the default, Ane 10 Dec), Practice
 * has already moved those words: each such row says it moved up or down, and a
 * joined row of its two levels, the new one chosen, puts it back with one tap. A warm-up's share is one bar with "54% → 57%" and a key of totals.
 */
import type { ComponentChildren, JSX } from 'preact';
import { useContext, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Readiness } from '../../../practice/ahead';
import { KNOWN, type Level } from '../../../types';
import { formatCount } from '../../format';
import { languageName, levels, showUndo, vocabularyVersion } from '../../state';
import { Icon } from '../Icon';
import { savedWordCount } from '../../../vocab/word-count';
import { middleLevels } from '../../known-words';
import { offPath } from '../../level-order';
import { PickOne } from '../PickOne';
import { LevelMark } from '../LevelMark';
import { PanelWord } from '../vocab/PanelWord';
import { shownForm } from '../../../vocab/shown-forms';
import { PanelTapHint } from '../vocab/PanelTapHint';
import { KnownShareBar, share } from './KnownShareBar';
import { WordStairs, type StairWord } from './WordStairs';
import { DoneToday } from './DoneToday';
import { PreviousCard, PreviousCardAction } from './PreviousCard';
import { whileWorking } from '../../while-working';
import { percentOf, percentText } from '../../../percent';
import { middleNames } from '../../known-words';
import { frameCloseIsMain } from '../frame/frame-place';

export interface EndRow {
  item: string;
  phrase: boolean;
  text: string;
  lang: string;
  /** The level the item had when the session took it. */
  level: Level;
  /** Whether its first answer was right. */
  correct: boolean;
  /** How many right answers it took until Known before the session, how many it takes now unless it is Known, and from the start. */
  leftBefore: number;
  left: number;
  steps: number;
  /** The level the end screen offers, or null. */
  offer: Level | null;
  /** The level the session's answer moved the item to, or null. */
  moved: Level | null;
}

/** A button at the end, and what it does. */
export interface EndButton {
  label: ComponentChildren;
  onPress(): unknown;
}

interface Props {
  rows: readonly EndRow[];
  /** What was practised and how it went, in one line: heard with the main button, and shown when there are no rows. */
  summary: string;
  /** "Ready for chapter III" after a warm-up, else "20 words practised today". */
  title: string;
  /** Whether nothing is left for today: the ticked page of a calendar and "Done for today" stand in the title's place. */
  doneToday: boolean;
  /** For a warm-up: where the pages ahead are ("in Capítulo III"), and the share known there before and now. */
  scope: string;
  warmUp: { before: Readiness; after: Readiness } | null;
  /** For any other session: the language whose saved words are counted by level ("Your words in Spanish"). */
  wordsIn: string | null;
  /** The main button: "Continue reading", "Start the chapter" or "Practise 5 more"; null when Close is the way on. */
  main: EndButton | null;
  /** Another round: "Practise 5 more", or "Practise more" after a warm-up (Ane, 10 Dec). It stands under or over the main one. */
  second: EndButton | null;
  secondUnderMain: boolean;
  /** Set the item's level (the reader chose a level the screen offered, or went back to the one it had). */
  onLevel(row: EndRow, level: Level): void;
}

/**
 * "Your words in Spanish" and how many saved words are at Known and at each of the reader's middle levels, each level
 * name wearing its mark: "111 Known · 40 Learning" (RK4). Plain counts, in place of a bar filled against the saved
 * words that readers read as "almost done with Norwegian" (RK8). Follows the choices made on this screen.
 */
function YourWords({ lang }: { lang: string }): JSX.Element {
  const config = levels.value;
  void vocabularyVersion.value;
  // Counted as every screen counts the reader's words (src/vocab/word-count.ts).
  const { byLevel } = savedWordCount(lang, config);
  const shown = [config.find((level) => level.id === KNOWN), ...[...middleLevels(config, offPath.value)].reverse()].filter((level) => level !== undefined);
  const counts = shown.map((level) => ({ level: level.id, name: level.name, count: byLevel.get(level.id) ?? 0 }));
  return (
    <div class="practice-known">
      <p class="practice-known-heading">Your words in {languageName(lang)}</p>
      <p class="practice-known-line">
        {counts.map(({ level, name, count }, i) => (
          <span key={level}>
            {i > 0 && ' · '}
            <b>{formatCount(count)}</b> <LevelMark level={level}>{name}</LevelMark>
          </span>
        ))}
      </p>
    </div>
  );
}

/**
 * "54% → 57%": how much of the pages ahead the reader knows counting the middle-level words got right, before the
 * session and now (story GT2); Known alone for a reader with no middle level. One number when it did not change.
 */
function shareChange(before: Readiness, after: Readiness): string {
  const withMiddle = middleNames(levels.peek(), offPath.peek()) !== null;
  const of = (r: Readiness) => share(r.known + (withMiddle ? r.lately : 0), r);
  return percentOf(of(before)) === percentOf(of(after)) ? percentText(of(after)) : `${percentText(of(before))} → ${percentText(of(after))}`;
}

/** After a warm-up: how much of the pages ahead the reader knew before and knows now, and how the phrases there went. */
function WarmUpShare({ scope, before, after, phrases }: { scope: string; before: Readiness; after: Readiness; phrases: readonly EndRow[] }): JSX.Element {
  return (
    <div class="practice-end-share">
      <p class="practice-end-share-head">
        <span>{scope.replace(/^(in|on) /u, '')}</span>
        <b>{shareChange(before, after)}</b>
      </p>
      <KnownShareBar readiness={after} />
      {phrases.length > 0 && (
        <p class="practice-end-phrases">
          You knew{' '}
          <b>
            {formatCount(phrases.filter((row) => row.correct).length)} of {formatCount(phrases.length)}
          </b>{' '}
          phrases today.
        </p>
      )}
    </div>
  );
}

/**
 * The button that gives every word offered a new level its offer. Not "up a level": a word that passed Produce is
 * offered the last level, past any in between (promise C-053). Once some moved one by one, it names the rest.
 */
export function moveAllLabel(offered: number, notMoved: number): string {
  if (notMoved === 0 || notMoved === offered) return `Move all ${formatCount(offered)} up`;
  return notMoved === 1 ? 'Move the other word up' : `Move the other ${formatCount(notMoved)} up`;
}

/**
 * "1 word moved up to Known.", "2 words moved up, 1 moved down to New."; nothing when none moved. Each direction
 * names the level its words went to when they all went to the same one, never "a level": a word that passed Produce
 * goes straight to Known, past any level in between (promise N-practice-01).
 */
export function movesText(up: readonly string[], down: readonly string[]): string | null {
  const words = (n: number) => (n === 1 ? '1 word' : `${formatCount(n)} words`);
  const to = (names: readonly string[]) => (new Set(names).size === 1 ? ` to ${names[0]}` : '');
  if (up.length > 0 && down.length > 0) return `${words(up.length)} moved up${to(up)}, ${formatCount(down.length)} moved down${to(down)}.`;
  if (up.length > 0) return `${words(up.length)} moved up${to(up)}.`;
  if (down.length > 0) return `${words(down.length)} moved down${to(down)}.`;
  return null;
}

/** "One word is ready for a new level." (round 4); nothing when none is. */
function offersText(count: number): string | null {
  if (count === 0) return null;
  return count === 1 ? 'One word is ready for a new level.' : `${formatCount(count)} words are ready for a new level.`;
}

export function SessionEnd({ rows, summary, title, doneToday, scope, warmUp, wordsIn, main, second, secondUnderMain, onLevel }: Props): JSX.Element {
  const config = levels.value;
  const done = useRef<HTMLButtonElement>(null);
  const hasMain = main !== null;
  const canGoBack = useContext(PreviousCardAction) !== null;
  const end = useRef<HTMLDivElement>(null);
  const moveAllButton = useRef<HTMLButtonElement>(null);
  // With no main action here, the frame's Close is the one way on: it wears the main look and takes the focus.
  useLayoutEffect(() => {
    if (hasMain) return void done.current?.focus({ preventScroll: true });
    frameCloseIsMain.value = true;
    const close = [...(end.current?.closest('.modal')?.querySelectorAll<HTMLElement>('.frame-last .frame-close') ?? [])].find((b) => b.getClientRects().length > 0);
    close?.focus({ preventScroll: true });
    return () => {
      frameCloseIsMain.value = false;
    };
  }, [hasMain]);
  const [chosen, setChosen] = useState<ReadonlyMap<string, Level>>(new Map());
  const levelNow = (row: EndRow): Level => chosen.get(row.item) ?? row.moved ?? row.level;
  const name = (level: Level) => config.find((l) => l.id === level)?.name ?? '';
  const rank = (level: Level) => (level === KNOWN ? config.length : config.findIndex((l) => l.id === level));
  const movedUp = (row: EndRow) => row.moved !== null && rank(row.moved) > rank(row.level);
  const movedRows = rows.filter((row) => row.moved !== null);
  const movedTo = (up: boolean) => movedRows.filter((row) => movedUp(row) === up).map((row) => name(row.moved!));
  const offers = offersText(rows.filter((row) => row.offer !== null).length) ?? movesText(movedTo(true), movedTo(false));

  /** A word as it stands on the stairs: with the level it has now, as in its row below, and on the top step when that is Known. */
  function onStairs(row: EndRow): StairWord {
    const level = levelNow(row);
    return { ...row, level, left: level === KNOWN ? 0 : row.left };
  }

  function choose(row: EndRow, level: Level): void {
    setChosen(new Map(chosen).set(row.item, level));
    onLevel(row, level);
  }

  // "Move all 3 up a level" (R21 D): every word offered a new level takes it with one press, and the message line's
  // Undo, named with the count, puts each back where it was. It stays in its place, greyed out once all have moved.
  const offered = rows.filter((row) => row.offer !== null);
  const notMoved = offered.filter((row) => (chosen.get(row.item) ?? row.level) !== row.offer);
  function moveAll(): void {
    const before = new Map(chosen);
    const after = new Map(chosen);
    for (const row of notMoved) {
      after.set(row.item, row.offer!);
      onLevel(row, row.offer!);
    }
    setChosen(after);
    const moved = [...notMoved];
    const count = moved.length === 1 ? '1 word' : `${formatCount(moved.length)} words`;
    showUndo(`${count} moved up.`, async () => {
      for (const row of moved) onLevel(row, before.get(row.item) ?? row.level);
      setChosen(before);
    });
    // The message line takes its room at the list's end once placed; a button pressed at the very end stays in sight.
    requestAnimationFrame(() => requestAnimationFrame(() => moveAllButton.current?.scrollIntoView?.({ block: 'nearest' })));
  }

  const another = second && (
    <button type="button" class="btn-secondary practice-more" onClick={() => second.onPress()}>
      {second.label}
    </button>
  );

  return (
    <>
      <div ref={end} class="practice-end">
        <div class="practice-end-head">
          {doneToday ? <DoneToday /> : <h3 class="practice-end-title">{title}</h3>}
        </div>
        <p id="practice-summary" class={rows.length > 0 ? 'visually-hidden' : 'practice-summary'}>
          {summary}
        </p>
        {warmUp && <WarmUpShare scope={scope} before={warmUp.before} after={warmUp.after} phrases={rows.filter((row) => row.phrase)} />}
        {wordsIn && <YourWords lang={wordsIn} />}
        <WordStairs words={rows.map(onStairs)} steps={Math.max(...rows.map((row) => row.steps))} knownName={name(KNOWN)} />
        {offers && <p class="practice-calm">{offers}</p>}
        <PanelTapHint />
        {/* Above the words it moves, so it is seen before the list (Ane, 10 Dec). */}
        {offered.length > 1 && (
          <button ref={moveAllButton} type="button" class="btn-secondary practice-move-all" disabled={notMoved.length === 0} onClick={moveAll}>
            <Icon name="arrow-up" size={16} />
            {moveAllLabel(offered.length, notMoved.length)}
          </button>
        )}
        <ul class="practice-end-rows">
          {/* Every word is on the stairs; it gets a row only for a new level (GP5). */}
          {rows.filter((row) => row.offer !== null || row.moved !== null).map((row) => {
            const pick = levelNow(row);
            // The two levels of a move, the lower first, as on the level row.
            const pair = row.moved === null ? [] : movedUp(row) ? [row.level, row.moved] : [row.moved, row.level];
            return (
              <li key={row.item}>
                <div class="practice-end-row">
                  <span class="practice-end-item book-lang" lang={row.lang} dir="auto">
                    {row.phrase ? (
                      <LevelMark level={pick}>{row.text}</LevelMark>
                    ) : (
                      <PanelWord word={row.text} level={pick} lang={row.lang} opens>
                        {shownForm(row.lang, row.text)}
                      </PanelWord>
                    )}
                  </span>
                  {row.moved !== null && <span class="practice-end-change">{`${movedUp(row) ? 'moved up' : 'moved down'} to ${name(row.moved)}`}</span>}
                </div>
                {row.moved !== null && (
                  <>
                    {/* The new level is chosen; the other puts the word back (Ane, 10 Dec: a way to undo each move). */}
                    <PickOne
                      label={`Level of ${row.phrase ? row.text : shownForm(row.lang, row.text)}`}
                      class="practice-end-choice"
                      value={pick}
                      onChange={(level) => choose(row, level)}
                      options={pair.map((level) => ({ value: level, label: <LevelMark level={level}>{name(level)}</LevelMark> }))}
                    />
                  </>
                )}
                {row.offer !== null && (
                  <>
                    <p class="practice-end-ask">{row.offer === KNOWN ? 'Do you know it now?' : `Ready for ${name(row.offer)}?`}</p>
                    {/* Each level named here wears its mark, as in the word panel's level row (CS2). */}
                    <PickOne
                      label={`Level of ${row.phrase ? row.text : shownForm(row.lang, row.text)}`}
                      class="practice-end-choice"
                      value={pick}
                      onChange={(level) => choose(row, level)}
                      options={[
                        {
                          value: row.level,
                          label:
                            row.offer === KNOWN ? (
                              'Keep practising'
                            ) : (
                              <>
                                Keep <LevelMark level={row.level}>{name(row.level)}</LevelMark>
                              </>
                            ),
                        },
                        {
                          value: row.offer,
                          label:
                            row.offer === KNOWN ? (
                              <LevelMark level={KNOWN}>{name(KNOWN)}</LevelMark>
                            ) : (
                              <>
                                Move to <LevelMark level={row.offer}>{name(row.offer)}</LevelMark>
                              </>
                            ),
                        },
                      ]}
                    />
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      {/* The main action ("Continue reading", "Start the chapter") above the Close row, and Previous back to the last card, where
          the finger last pressed an answer; with neither, no band and no second Close (CF9). */}
      {(hasMain || canGoBack) && (
        <div class="practice-actions practice-end-actions">
          {/* On a row of its own, on the side that keeps the main button where the finger last pressed Next. */}
          {!secondUnderMain && another}
          {main && (
            <button ref={done} type="button" class="btn-primary" aria-describedby="practice-summary" onClick={whileWorking(main.onPress)}>
              {main.label}
            </button>
          )}
          <PreviousCard named={!hasMain} />
          {secondUnderMain && another}
        </div>
      )}
    </>
  );
}
