/**
 * The level buttons in the panel's bottom band (stories R5 and Q15, study 3B), and the same row wherever a word is
 * marked (Settings' Try, consistency story CS2):
 *
 * - up to four levels in one row, or four in two rows of two when a name is too long for a quarter of the row;
 * - five or six in two rows of three, the path to Known read left to right and
 *   on to the second row;
 * - a level off the path comes last, after a thin gap;
 * - in the word panel, Ignore after the levels (R18 Q7): one place for words and phrases alike.
   It counts as one more button when the rows are laid out, and is always there (greyed out where it does not apply),
   so the band keeps one height from word to word.
 *
 * Since the iPhone-native round (Ane, 6 Dec: "Row 3"), every level is one 44 px cell in ONE row, showing only its
 * look on "Aa" (as Settings shows colours): the names no longer squeeze against the lines between cells. The line
 * under the row names the chosen level, and pressing or holding a cell (or pointing at it) shows that level's name
 * above it. bandRows and withIgnore are kept for rows that still show names. The digit keys 1 to 6 follow the same
 * order (popup-keys.ts).
 */
import { ACTION_KEYS } from '../../action-keys';
import { displayLevel, type LevelDef } from '../../../levels/config';
import type { Level } from '../../../types';
import { offPath, shownLevels } from '../../level-order';
import { language, levels } from '../../state';
import { reader } from '../../book-reader';
import { levelSample, markSide } from '../../../levels/sample';
import { LevelMark } from '../LevelMark';
import { useRef } from 'preact/hooks';
import { useFollowFinger } from '../../level-row-slide';
import { levelNamesFit, levelNamesShown } from '../../level-names';
import { hasDefaultLevels, LEVEL_PURPOSE, LEVEL_PURPOSE_SHORT } from '../../level-purpose';

/** More levels than this and the band takes two rows of three. */
const ONE_ROW_MOST = 4;
const PER_ROW = 3;
/**
 * The longest name four buttons in one row show in full on a phone (about 85 px each): "Learning", "Familiar".
 * A longer one ("Useful nouns") puts the four in two rows of two, so that every button keeps its whole name.
 */
const FOUR_IN_A_ROW_LONGEST = 8;

/**
 * The band's rows: the levels in shown order; four in one row when their names are short, else two rows of two;
 * five or six in rows of three.
 */
export function bandRows<T>(shown: readonly T[], nameOf: (level: T) => string = () => ''): T[][] {
  if (shown.length < ONE_ROW_MOST) return [[...shown]];
  if (shown.length === ONE_ROW_MOST) {
    const fits = shown.every((level) => nameOf(level).length <= FOUR_IN_A_ROW_LONGEST);
    return fits ? [[...shown]] : [shown.slice(0, 2), shown.slice(2)];
  }
  return [shown.slice(0, PER_ROW), shown.slice(PER_ROW)];
}

/** Ignore at the band's end: a name, or a word in another language, is not counted and skipped when you step. */
export interface BandIgnore {
  /** Null where Ignore does not apply (a phrase already saved): the button stays, greyed out. */
  onIgnore: (() => void) | null;
  /**
   * A saved phrase: the slot says Forget instead (R19 Q9), so "Forget this phrase" sits where Ignore sits for a word.
   * It has no key, so that I never forgets a phrase by accident.
   */
  forget?: () => void;
}

/**
 * The rows with Ignore's slot (null) added: at the end of the last row when its levels still fit beside it on a small
 * phone (two levels, or three short names: Unknown, Learning, Known), else in a row of its own. Like the levels'
 * rows, it depends only on the reader's levels, never on the word.
 */
export function withIgnore<T>(rows: T[][], nameOf: (level: T) => string = () => ''): (T | null)[][] {
  const last = rows.at(-1) ?? [];
  const room = last.length <= 2 || (last.length === 3 && last.every((level) => nameOf(level).length <= FOUR_IN_A_ROW_LONGEST));
  return room ? [...rows.slice(0, -1), [...last, null]] : [...rows, [null]];
}

export function LevelBand({
  current,
  label,
  onChoose,
  keys = true,
  disabled = false,
  ignore,
}: {
  current: number | null;
  label: string;
  onChoose(level: Level): void;
  /** Whether the digit keys set the level here (the word panel); elsewhere (Settings' Try) no key chip is shown. */
  keys?: boolean;
  disabled?: boolean;
  ignore?: BandIgnore;
}) {
  const shown = shownLevels.value;
  const off = offPath.value;
  const chosen = current === null ? null : displayLevel(levels.value, current);
  const isOff = (level: LevelDef) => off.has(level.id);
  // In a Japanese or Chinese book each level wears its mark on 字, and in vertical text the line beside it, on the side
  // the book draws it (VR4).
  const lang = language.value;
  const sample = levelSample(lang);
  const vertical = reader.vertical?.value === true;
  const row: (LevelDef | null)[] = ignore ? [...shown, null] : [...shown];
  const names = levelNamesShown() && levelNamesFit(shown);
  const rowRef = useRef<HTMLDivElement>(null);
  useFollowFinger(rowRef);
  return (
    <div
      class={names ? 'level-band level-band-samples level-band-names' : 'level-band level-band-samples'}
      role="group"
      aria-label={label}
      data-mark-side={vertical && !names ? markSide(lang) : undefined}
      style={names ? { '--cells': row.length, '--longest-name': Math.max(...shown.map((level) => level.name.length)) } : undefined}
    >
      <div ref={rowRef} class="level-band-row">
        {row.map((level, i) => {
          // Null is Ignore's slot.
          if (level === null) return <IgnoreButton key="ignore" ignore={ignore!} keys={keys} disabled={disabled} />;
          const key = shown.indexOf(level) + 1;
          // The thin gap before the first level off the path.
          const before = row[i - 1];
          const gap = i > 0 && isOff(level) && before !== null && before !== undefined && !isOff(before);
          return [
            gap && <span key={`gap-${level.id}`} class="level-band-gap" aria-hidden="true" />,
            <button
              key={level.id}
              type="button"
              class={isOff(level) ? 'level-band-off' : undefined}
              aria-pressed={level.id === chosen}
              aria-label={level.name}
              // Its name shows in the dark bubble above it (level-band.css), so it has no title: a title would
              // put the browser's own tooltip beside the bubble. What the chosen level is for shows under the row.
              data-name={names ? undefined : level.name}
              data-slides=""
              aria-keyshortcuts={keys ? String(key) : undefined}
              disabled={disabled}
              onClick={() => onChoose(level.id)}
            >
              {keys && (
                <kbd class="key-chip level-band-key" aria-hidden="true">
                  {key}
                </kbd>
              )}
              {/* A new reader's buttons say the level's name in its look, in place of "Aa" (level-names.ts). */}
              <LevelMark level={level.id} lang={names || sample === 'Aa' ? undefined : lang} class="book-lang">
                {names ? level.name : sample}
              </LevelMark>
            </button>,
          ];
        })}
      </div>
      {/* The chosen level's name, and with the app's own levels what it is for. A space holds the line's height. */}
      <ChosenLevelName current={current} class="level-band-chosen" />
    </div>
  );
}

/**
 * The chosen level's name, and with the app's own levels what it is for: "Unknown · New to you". Under the level row,
 * or at the end of the low word panel's button row, right above the levels (word panel focus group, 9 Dec).
 */
export function ChosenLevelName({ current, class: className, short = false }: { current: number | null; class: string; short?: boolean }) {
  const chosen = current === null ? null : displayLevel(levels.value, current);
  const chosenLevel = shownLevels.value.find((level) => level.id === chosen) ?? null;
  const purpose = hasDefaultLevels(levels.value) ? (short ? LEVEL_PURPOSE_SHORT : LEVEL_PURPOSE) : null;
  return (
    <p class={className} aria-hidden="true">
      {chosenLevel ? (
        <>
          <b>{chosenLevel.name}</b>
          {purpose?.[chosenLevel.id] && <span>{short ? purpose[chosenLevel.id] : ` · ${purpose[chosenLevel.id]}`}</span>}
        </>
      ) : (
        '\u00a0'
      )}
    </p>
  );
}

export function IgnoreButton({ ignore, keys, disabled, class: extra = '' }: { ignore: BandIgnore; keys: boolean; disabled: boolean; class?: string }) {
  const { onIgnore, forget } = ignore;
  if (forget) {
    return (
      <button
        type="button"
        class={`level-band-ignore phrase-forget ${extra}`.trim()}
        aria-label="Forget this phrase"
        title="Take this phrase out of your saved phrases (Undo brings it back)"
        disabled={disabled}
        onClick={forget}
      >
        Forget
      </button>
    );
  }
  return (
    <button
      type="button"
      class={`level-band-ignore ${extra}`.trim()}
      title={`Ignore names and words in other languages. Ignored words are not counted, and Next word skips them.${keys ? ` (${ACTION_KEYS.ignore})` : ''}`}
      aria-keyshortcuts={keys ? ACTION_KEYS.ignore : undefined}
      disabled={disabled || onIgnore === null}
      onClick={() => onIgnore?.()}
    >
      {keys && (
        <kbd class="key-chip level-band-key" aria-hidden="true">
          I
        </kbd>
      )}
      Ignore
    </button>
  );
}
