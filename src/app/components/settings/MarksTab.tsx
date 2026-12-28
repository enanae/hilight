/**
 * Try on your book → Marks (story S3): one card per level, in order, each
 * with a sample word wearing its mark. Tapping a card opens its editor inside
 * it (name, mark, colour), and the card and the book card change as the reader
 * types or picks. The levels between Unknown and Known can be dragged by their
 * ⋮⋮ handle (only the handle drags: a swipe elsewhere scrolls) and removed
 * with the bin, which asks first, inside the card, because removing is for
 * good. Levels practice leaves out sit under Known, as "Off the path"
 * (levels/path.ts). Above them: Thicker underlines, for every level at once. Below: add a level, which opens the new
 * card with its name ready to be written, and a way back to the defaults.
 */
import { writtenWithoutSpaces } from '../../../languages/writing';
import type { JSX } from 'preact';
import { whileWorking } from '../../while-working';
import { Icon } from '../Icon';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import {
  CURATED_COLOURS,
  DEFAULT_LEVELS,
  isDefaultLevels,
  isGivenName,
  LEVEL_STYLES,
  MAX_READER_LEVELS,
  NAME_MAX,
  moveLevel,
  updateLevel,
  type CuratedColour,
  type LevelDef,
  type LevelStyle,
} from '../../../levels/config';
import { colourValues } from '../../../levels/marks';
import { offPath } from '../../level-order';
import { chosenStrongerMarks, strongerMarks } from '../../mark-strength';
import { pressWord } from '../../input-modality';
import { scrollerOf } from '../../keep-under-finger';
import { fontSample, language, levels, messageAt, showUndo } from '../../state';
import { UNKNOWN, type Level } from '../../../types';
import { addReaderLevel, removedLevelAt, removeReaderLevel, wordCountsAtLevel, wordsInLanguages } from '../../word-levels';
import { DeleteButton } from '../DeleteButton';
import { PlacedMessage } from '../PlacedMessage';
import { LevelMark } from '../LevelMark';
import { LevelSample } from '../LevelSample';
import { heldInPlace, useHeldOrder } from './held-order';
import { TickRow, SmallAction } from './parts';
import { LEFT_OUT, StartCircle } from './PracticeStart';
import { OWN_WORDS } from '../../typing-help';

const STYLE_NAMES: Record<LevelStyle, string> = { underline: 'Underline', highlight: 'Highlight', text: 'Coloured text', none: 'No mark' };
const COLOUR_NAMES: Record<CuratedColour, string> = { violet: 'Violet', blue: 'Blue', teal: 'Teal', green: 'Green', amber: 'Amber', orange: 'Orange', red: 'Red', grey: 'Grey' };

export function MarksTab(): JSX.Element {
  const config = levels.value;
  // Each card opens and closes on its own: opening one never closes another above it, which would pull the button just
  // pressed up from under the finger when the panel cannot scroll back by as much (press-in-place rule).
  const [editing, setEditing] = useState<ReadonlySet<number>>(new Set());
  const [removing, setRemoving] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState<Level | null>(null);
  const held = useHeldOrder();
  const samples = sampleWords(language.value, config.length);
  const canAdd = config.length - 2 < MAX_READER_LEVELS;

  async function add(): Promise<void> {
    setAdding(true);
    try {
      const id = await addReaderLevel();
      setEditing((open) => new Set(open).add(id));
      setAdded(id);
    } finally {
      setAdding(false);
    }
  }

  return (
    <div class="try-tab">
      {/* Above the cards, not in one: it changes them all, and below them it was not found (25 Dec 2026: 3 readers opened
          the Unknown card for it). */}
      <TickRow label="Thicker underlines" hint={<StrongerSample />} checked={strongerMarks.value} onChange={(on) => (chosenStrongerMarks.value = on)} />
      {(() => {
        // A level practice leaves out is off the path, listed under Known (levels/path.ts).
        const off = (id: LevelDef['id']) => offPath.value.has(id);
        const cardOf = (level: LevelDef) => {
          const index = config.indexOf(level);
          return (
            <LevelCard
              key={level.id}
              level={level}
              index={index}
              count={config.length}
              sample={samples[index]!}
              editing={editing.has(level.id)}
              justAdded={added === level.id}
              removing={removing === level.id}
              onEdit={() => {
                setRemoving(null);
                setEditing((open) => {
                  const next = new Set(open);
                  if (!next.delete(level.id)) next.add(level.id);
                  return next;
                });
              }}
              onAskRemove={() => {
                setEditing((open) => {
                  const next = new Set(open);
                  next.delete(level.id);
                  return next;
                });
                setRemoving(level.id);
              }}
              onKeep={() => setRemoving(null)}
              onDragStart={() => held.hold(config.map(({ id }) => String(id)))}
              onDragEnd={held.release}
            />
          );
        };
        const rowsOf = (rows: JSX.Element[]) => heldInPlace(rows, held.keys);
        const aside = config.filter((level) => off(level.id));
        return (
          <>
            <ol class="level-cards" aria-label="Levels, in the order a word moves through them">
              {rowsOf(withRemovedRow(config.filter((level) => !off(level.id)).map(cardOf)))}
            </ol>
            {aside.length > 0 && (
              <>
                {/* Named for what these levels are (F-020): "Other levels" did not say they are left out of practice. */}
                <p class="try-label level-off-label">
                  <StartCircle value={LEFT_OUT} size={16} />
                  Left out of practice
                </p>
                <ol class="level-cards" aria-label="Left out of practice">
                  {rowsOf(aside.map(cardOf))}
                </ol>
              </>
            )}
          </>
        );
      })()}
      {canAdd && (
        <button type="button" class="btn btn-secondary level-add" disabled={adding} onClick={whileWorking(() => add())}>
          + Add a level before {config.at(-1)!.name}
        </button>
      )}
      <p class="try-hint">{pressWord()} a card to change it. Drag the handle on its edge to move it.</p>
      <p class="try-actions">
        <SmallAction
          label="Reset levels to the defaults"
          disabled={isDefaultLevels(config)}
          onClick={() => {
            // One tap undoes the reader's own levels, names and colours: Undo brings them back (B3, F-026).
            const before = config;
            levels.value = DEFAULT_LEVELS;
            showUndo('Your levels were reset to the defaults.', async () => void (levels.value = before), { place: 'level-list', key: 'reset' });
          }}
        >
          Reset to the defaults
        </SmallAction>
      </p>
      <PlacedMessage place="level-list" itemKey="reset" />
    </div>
  );
}

/** The room left between the pinned book card and a new level's card. */
const ROOM_ABOVE_PX = 8;

/** The level list's cards, with a row where a level was just removed saying so, with Undo (MA4). */
function withRemovedRow(cards: JSX.Element[]): JSX.Element[] {
  if (!messageAt('level-list', 'removed')) return cards;
  const at = Math.min(Math.max(removedLevelAt.value, 0), cards.length);
  const row = (
    <li key="removed" class="level-card level-card-removed">
      <PlacedMessage place="level-list" itemKey="removed" />
    </li>
  );
  return [...cards.slice(0, at), row, ...cards.slice(at)];
}

/**
 * Words of the language's sample sentence for the cards, a different one on
 * each card as the mockups show: words of four letters or more, or two
 * characters at a time in a script without spaces. Cards beyond the words start over. The last card, Known, keeps its
 * word when a level is added before it: with another word it looked like another card.
 */
function sampleWords(code: string, count: number): { word: string; lang: string }[] {
  const { text, lang } = fontSample(code);
  const words = writtenWithoutSpaces(lang)
    ? pairsOf([...text.replace(/[\s.,!?。、]/g, '')])
    : text
        .split(/\s+/)
        .map((w) => w.replace(/[.,!?¡¿;:]/g, ''))
        .filter((w) => [...w].length >= 4);
  const pool = words.length > 0 ? words : [text];
  const placeOf = (card: number) => (card === count - 1 ? KNOWN_WORD : card < KNOWN_WORD ? card : card + 1);
  return Array.from({ length: count }, (_, card) => ({ word: pool[placeOf(card) % pool.length]!, lang }));
}

/** The place of Known's word in the sample sentence: the third, as with the three levels of a new reader. */
const KNOWN_WORD = 2;

function pairsOf(characters: string[]): string[] {
  const pairs: string[] = [];
  for (let i = 0; i + 1 < characters.length; i += 2) pairs.push(characters[i]! + characters[i + 1]!);
  return pairs;
}

interface CardProps {
  level: LevelDef;
  index: number;
  count: number;
  sample: { word: string; lang: string };
  editing: boolean;
  /** The reader just added this level: its card is brought into view, ready for a name. */
  justAdded: boolean;
  removing: boolean;
  onEdit(): void;
  onAskRemove(): void;
  onKeep(): void;
  onDragStart(): void;
  onDragEnd(): void;
  /** Its place in the list while a card is dragged (held-order.ts). */
  style?: { order: number };
}

function LevelCard({ level, index, count, sample, editing, justAdded, removing, onEdit, onAskRemove, onKeep, onDragStart, onDragEnd, style }: CardProps): JSX.Element {
  const own = index > 0 && index < count - 1;
  const card = useRef<HTMLLIElement>(null);
  const drag = useDrag(card, level, own, { onDragStart, onDragEnd });
  useLayoutEffect(() => {
    if (justAdded && card.current) readyForAName(card.current);
  }, [justAdded]);
  return (
    <li ref={card} class={'level-card' + (removing ? ' level-card-removing' : '') + (drag.active ? ' level-card-dragging' : '')} style={{ ...style, ...drag.style }} aria-label={level.name}>
      <div class="level-card-head">
        {own ? (
          <button
            type="button"
            class="level-handle"
            aria-label={`Move ${level.name}: drag, or press the up and down arrow keys`}
            onPointerDown={drag.onPointerDown}
            onKeyDown={drag.onKeyDown}
          >
            ⋮⋮
          </button>
        ) : (
          <span class="level-handle level-handle-fixed" aria-hidden="true" />
        )}
        <button type="button" class="level-card-open" aria-expanded={editing} aria-label={`Change ${level.name}`} onClick={onEdit}>
          <span class="level-card-word book-lang" lang={sample.lang}>
            <LevelMark level={level.id}>{sample.word}</LevelMark>
          </span>
          <span class="level-card-name">{level.name}</span>
        </button>
        {own ? (
          <button type="button" class="level-bin" aria-label={`Remove the level ${level.name}`} onClick={onAskRemove}>
            <Icon name="trash" size={20} />
          </button>
        ) : (
          <span class="level-bin-space" />
        )}
      </div>
      {removing && <RemoveQuestion level={level} previous={levels.value[index - 1]!} onKeep={onKeep} />}
      {editing && <LevelEditor level={level} />}
    </li>
  );
}

/** Bring a new level's open card right under the pinned book card, whole, with the cursor in its name. */
function readyForAName(card: HTMLElement): void {
  const scroller = scrollerOf(card);
  const pinned = card.closest('.try-on')?.querySelector('.try-pinned');
  if (scroller) {
    const isPinned = pinned && getComputedStyle(pinned).position === 'sticky';
    const top = scroller.getBoundingClientRect().top + (isPinned ? pinned.getBoundingClientRect().height : 0);
    scroller.scrollTop += card.getBoundingClientRect().top - top - ROOM_ABOVE_PX;
  }
  card.querySelector<HTMLInputElement>('.level-name')?.focus({ preventScroll: true });
}

/** Asked inside the card before a level goes; the list then says what moved, with Undo. */
function RemoveQuestion({ level, previous, onKeep }: { level: LevelDef; previous: LevelDef; onKeep(): void }): JSX.Element {
  const [words, setWords] = useState<{ language: string; n: number }[] | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let stale = false;
    void wordCountsAtLevel(level.id).then((found) => stale || setWords(found));
    return () => void (stale = true);
  }, [level.id]);
  // Counted as Vocabulary's level totals count them, per language (wordCountsAtLevel).
  const total = words?.reduce((sum, { n }) => sum + n, 0) ?? 0;
  const what = words === null ? '' : total === 0 ? 'It has no words yet.' : `Its ${wordsInLanguages(words)} ${total === 1 ? 'goes' : 'go'} back to ${previous.name}.`;
  return (
    <div class="level-remove" role="alertdialog" aria-label={`Remove ${level.name}?`}>
      <p>
        {/* Removing says so in the list with Undo (round A, MA4): the question no longer warns it is for good. */}
        <strong>Remove “{level.name}”?</strong> {what}
      </p>
      <div class="level-remove-answers">
        <button type="button" class="btn-secondary" onClick={onKeep}>
          Keep it
        </button>
        <DeleteButton
          disabled={busy || words === null}
          onClick={whileWorking(async () => {
            setBusy(true);
            await removeReaderLevel(level.id, previous.id);
          })}
        >
          Remove level
        </DeleteButton>
      </div>
    </div>
  );
}

/** Inside the card: the name (saved as it is typed), the four marks and the eight colours. */
function LevelEditor({ level }: { level: LevelDef }): JSX.Element {
  const [draft, setDraft] = useState(level.name);
  const change = (patch: Partial<Omit<LevelDef, 'id'>>) => (levels.value = updateLevel(levels.value, level.id, patch));
  return (
    <div class="level-editor">
      <label class="try-label" for={`level-name-${level.id}`}>
        Name
      </label>
      <input
        id={`level-name-${level.id}`}
        type="text"
        {...OWN_WORDS}
        class="input-full level-name"
        maxLength={NAME_MAX}
        enterKeyHint="done"
        value={draft}
        // The name HiLight gave a level just added is there to be replaced: typing writes over it.
        onFocus={(event) => isGivenName(draft) && event.currentTarget.select()}
        onInput={(event) => {
          const value = event.currentTarget.value;
          setDraft(value);
          if (value.trim()) change({ name: value });
        }}
        onBlur={() => setDraft(level.name)}
      />
      <p class="try-label" id={`level-mark-${level.id}`}>
        Mark
      </p>
      <div class="joined-row level-styles" role="radiogroup" aria-labelledby={`level-mark-${level.id}`}>
        {LEVEL_STYLES.map((style) => (
          <label key={style}>
            <input type="radio" name={`style-${level.id}`} value={style} aria-label={STYLE_NAMES[style]} checked={level.style === style} onChange={() => change({ style })} />
            <span class={`level-style-sample level-style-${style}`} style={{ '--swatch': shade(level.color, style) }} aria-hidden="true">
              aa
            </span>
          </label>
        ))}
      </div>
      <p class="try-label" id={`level-colour-${level.id}`}>
        Colour
      </p>
      <div class="joined-row level-swatches" role="radiogroup" aria-labelledby={`level-colour-${level.id}`}>
        {CURATED_COLOURS.map((colour) => (
          <label key={colour}>
            <input type="radio" name={`colour-${level.id}`} value={colour} aria-label={COLOUR_NAMES[colour]} checked={level.color === colour} onChange={() => change({ color: colour })} />
            <span class="level-swatch" style={{ '--swatch': shade(colour, level.style) }} aria-hidden="true" />
          </label>
        ))}
      </div>
    </div>
  );
}

/** The shade of a colour that a style draws: the tint for Highlight, the line for Underline, else the text shade. A colour circle shows the shade its level's mark draws. */
function shade(colour: LevelDef['color'], style: LevelStyle): string {
  const { line, tint, text } = colourValues(colour);
  return style === 'highlight' ? tint : style === 'underline' ? line : text;
}

/** A card's height and the gap below it: a drag that has moved this far has passed one card. */
const CARD_STEP_FALLBACK_PX = 64;

/** Dragging a level's card by its handle, and moving it with the arrow keys there; each step past a card moves the level one place. */
function useDrag(card: { current: HTMLElement | null }, level: LevelDef, own: boolean, { onDragStart, onDragEnd }: Pick<CardProps, 'onDragStart' | 'onDragEnd'>) {
  const [offset, setOffset] = useState<number | null>(null);
  const start = useRef<{ y: number; moved: number; step: number } | null>(null);

  // A level that goes to the other list, or Settings closed, under the finger: the drag is over.
  useEffect(() => () => void (start.current && onDragEnd()), []);

  function moveBy(by: -1 | 1): void {
    levels.value = moveLevel(levels.value, level.id, by);
  }

  function onPointerDown(event: PointerEvent): void {
    if (!own || event.button !== 0) return;
    event.preventDefault();
    const handle = event.currentTarget as HTMLElement;
    handle.setPointerCapture?.(event.pointerId);
    const box = card.current?.getBoundingClientRect();
    start.current = { y: event.clientY, moved: 0, step: box ? box.height + 8 : CARD_STEP_FALLBACK_PX };
    setOffset(0);
    onDragStart();
    const onMove = (move: PointerEvent) => {
      const from = start.current;
      if (!from) return;
      const travel = move.clientY - from.y - from.moved * from.step;
      // Past half a card: the level takes the next place, and the card's offset starts again from there.
      if (Math.abs(travel) > from.step / 2) {
        const by = travel > 0 ? 1 : -1;
        const before = levels.value;
        moveBy(by);
        if (levels.value !== before) from.moved += by;
      }
      setOffset(move.clientY - from.y - from.moved * from.step);
    };
    const onEnd = () => {
      start.current = null;
      setOffset(null);
      onDragEnd();
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onEnd);
      handle.removeEventListener('pointercancel', onEnd);
    };
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onEnd);
    handle.addEventListener('pointercancel', onEnd);
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    moveBy(event.key === 'ArrowUp' ? -1 : 1);
  }

  return {
    active: offset !== null,
    style: offset === null ? undefined : { transform: `translateY(${offset}px)` },
    onPointerDown,
    onKeyDown,
  };
}

/**
 * "Aa Aa → Aa Aa": an underlined and a highlighted word as they are, then as Thicker underlines draws them (F-025:
 * readers saw only the line change). The second pair takes the strong marks' own values (.marks-strong,
 * theme-tokens.css).
 */
function StrongerSample(): JSX.Element {
  // The tinted level beside the line, so the sample shows both kinds of mark: the first level with a highlight.
  const tinted = levels.value.find((level) => level.style === 'highlight')?.id;
  const marks = (when: 'before' | 'after') => (
    <span class={when === 'after' ? 'stronger-sample-after marks-strong' : 'stronger-sample-before'} aria-hidden="true">
      <LevelSample level={UNKNOWN} />
      {tinted !== undefined && <LevelSample level={tinted} />}
    </span>
  );
  return (
    <span class="stronger-sample" role="img" aria-label="Thin underlines become thick, and highlights get a line underneath">
      {marks('before')}
      <Icon name="arrow-right" size="1em" class="stronger-sample-arrow" />
      {marks('after')}
    </span>
  );
}
