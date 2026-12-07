/**
 * Try on your book → Page (story S2): colours, text size, line spacing and an even right edge, each seen on the book card at once,
 * and what the bottom bar says about how far you are (story RK2).
 * The first three are also the desk's Text sheet (story DD3), so the two never show the same setting differently.
 */
import type { JSX } from 'preact';
import { useId } from 'preact/hooks';
import { LINE_SPACINGS, THEMES, fontSize, justify, lineSpacing, theme, type LineSpacing, type Theme } from '../../state';
import { SCHEME_COLOURS } from '../../theme';
import { SaidOnChange } from '../SaidOnChange';
import { BookSwitch } from './parts';
import { BOTTOM_BAR_CHOICES, BOTTOM_BAR_KNOWN_CHOICES, BOTTOM_BAR_KNOWN_NAMES, BOTTOM_BAR_NAMES, bottomBarKnown, bottomBarShows } from '../../bottom-bar';

const THEME_NAMES: Record<Theme, string> = { light: 'Light', sepia: 'Sepia', dark: 'Dark', system: 'Same as device' };
const SPACING_NAMES: Record<LineSpacing, string> = { tight: 'Tight', normal: 'Normal', loose: 'Loose' };
/** Phones are narrower than this: the automatic edge is ragged there (book-theme.css). */
const WIDE_SCREEN_PX = 600;

export function PageTab(): JSX.Element {
  return (
    <div class="try-tab">
      <ColourChoice />
      <TextSizeChoice />
      <SpacingChoice />
      <EvenEdge />
      <BottomBarChoice />
      <KnownWhileReading />
    </div>
  );
}

/** Light, Sepia, Dark and Device as a joined row: in each cell a small "Aa" in the scheme's own colours over its name. */
export function ColourChoice(): JSX.Element {
  const id = useId();
  return (
    <div class="try-field" role="radiogroup" aria-labelledby={id}>
      <p id={id} class="try-label">
        Colours
      </p>
      <div class="joined-row icon-cells theme-thumbs">
        {[...THEMES.filter((t) => t !== 'system'), 'system' as const].map((choice) => (
          <label key={choice} class="theme-thumb">
            <input type="radio" name={id} value={choice} checked={theme.value === choice} onChange={() => (theme.value = choice)} />
            <span class="theme-thumb-aa" style={thumbStyle(choice)} aria-hidden="true">
              {choice === 'system' ? (
                <>
                  {/* Each letter in the middle of its own half, so that neither runs into the other colour. */}
                  <span class="theme-thumb-half" style={{ color: SCHEME_COLOURS.light.text }}>A</span>
                  <span class="theme-thumb-half" style={{ color: SCHEME_COLOURS.dark.text }}>a</span>
                </>
              ) : (
                'Aa'
              )}
            </span>
            <span class="theme-thumb-name">{THEME_NAMES[choice]}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

/**
 * A scheme's page and text. Same as device shows a light half and a dark half side by side, as it follows the device,
 * with the A in the light half's ink and the a in the dark half's, so both letters can be read (simulator walk, 6 Dec).
 */
function thumbStyle(choice: Theme): Record<string, string> {
  if (choice === 'system') {
    const { light, dark } = SCHEME_COLOURS;
    return { background: `linear-gradient(90deg, ${light.bg} 50%, ${dark.bg} 50%)` };
  }
  const { bg, text } = SCHEME_COLOURS[choice];
  return { background: bg, color: text };
}

/** The sizes the stepper stops at, one dot each, from the smallest to the largest the book allows. */
const SIZE_STOPS = [12, 14, 16, 18, 20, 22, 24, 28, 32] as const;

/** The stop nearest a size, for a size kept from before the stops (17, say). */
function nearestStop(size: number): number {
  return SIZE_STOPS.reduce<number>((best, stop) => (Math.abs(stop - size) < Math.abs(best - size) ? stop : best), SIZE_STOPS[0]);
}

/** A small A, a row of dots with the chosen size's dot filled, a large A; the size in px on the label's line. Both buttons stay put. */
export function TextSizeChoice(): JSX.Element {
  const id = useId();
  const size = fontSize.value;
  const larger = SIZE_STOPS.find((stop) => stop > size);
  const smaller = [...SIZE_STOPS].reverse().find((stop) => stop < size);
  const shown = nearestStop(size);
  return (
    <div class="try-field" role="group" aria-labelledby={id}>
      <p class="try-label-line">
        <span id={id} class="try-label">
          Text size
        </span>
        <span class="try-value">{size} px</span>
      </p>
      <div class="size-stepper">
        <button type="button" class="size-step size-smaller" aria-label="Smaller text" disabled={smaller === undefined} onClick={() => smaller !== undefined && (fontSize.value = smaller)}>
          A
        </button>
        <span class="size-stops" aria-hidden="true">
          {SIZE_STOPS.map((stop) => (
            <i key={stop} class={stop === shown ? 'size-stop size-stop-on' : 'size-stop'} />
          ))}
        </span>
        <button type="button" class="size-step size-larger" aria-label="Larger text" disabled={larger === undefined} onClick={() => larger !== undefined && (fontSize.value = larger)}>
          A
        </button>
      </div>
      <SaidOnChange text={`Text size ${size}`} />
    </div>
  );
}

/** Tight, Normal, Loose, each drawn as three lines at its spacing. */
export function SpacingChoice(): JSX.Element {
  const id = useId();
  return (
    <div class="try-field" role="radiogroup" aria-labelledby={id}>
      <p id={id} class="try-label">
        Line spacing
      </p>
      <div class="joined-row icon-cells spacing-choice">
        {(Object.keys(LINE_SPACINGS) as LineSpacing[]).map((choice) => (
          <label key={choice} class="spacing-option">
            <input type="radio" name={id} value={choice} aria-label={SPACING_NAMES[choice]} checked={lineSpacing.value === choice} onChange={() => (lineSpacing.value = choice)} />
            <svg viewBox="0 0 32 20" width="32" height="20" aria-hidden="true">
              {[0, 1, 2].map((i) => {
                const gap = { tight: 5, normal: 7, loose: 9 }[choice];
                const y = 10 + (i - 1) * gap;
                return <line key={i} x1="2" x2={i === 2 ? 22 : 30} y1={y} y2={y} stroke="currentColor" stroke-width="2" stroke-linecap="round" />;
              })}
            </svg>
          </label>
        ))}
      </div>
    </div>
  );
}

/** On or off as the reader sees it now; until they choose, it follows the screen (on wide screens, off on phones). */
function EvenEdge(): JSX.Element {
  const auto = justify.value === 'auto';
  const on = auto ? window.innerWidth >= WIDE_SCREEN_PX : justify.value === 'on';
  return <BookSwitch label="Even right edge" hint="Lines end at the same place" checked={on} onChange={(value) => (justify.value = value ? 'on' : 'off')} />;
}

/**
 * "Bottom bar shows" (story RK2): a pick-one column; a choice changes the bar at once and Settings stays as it is,
 * the pressed cell under the finger.
 */
function BottomBarChoice(): JSX.Element {
  const id = useId();
  return (
    <div class="try-field" role="radiogroup" aria-labelledby={id}>
      <p id={id} class="try-label">
        Bottom bar shows
      </p>
      <div class="joined-row joined-column bottom-bar-choice">
        {BOTTOM_BAR_CHOICES.map((choice) => (
          <label key={choice}>
            <input type="radio" name={id} value={choice} checked={bottomBarShows.value === choice} onChange={() => (bottomBarShows.value = choice)} />
            <span class="cell-label">{BOTTOM_BAR_NAMES[choice]}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

/** "How much you know, while reading" (story PG1): Hide it on the page (the default) or Show it, a pick-one row. */
function KnownWhileReading(): JSX.Element {
  const id = useId();
  return (
    <div class="try-field" role="radiogroup" aria-labelledby={id} aria-describedby={`${id}-hint`}>
      <p id={id} class="try-label">
        How much you know, while reading
      </p>
      <div class="joined-row bottom-bar-known">
        {BOTTOM_BAR_KNOWN_CHOICES.map((choice) => (
          <label key={choice}>
            <input type="radio" name={id} value={choice} checked={bottomBarKnown.value === choice} onChange={() => (bottomBarKnown.value = choice)} />
            <span class="cell-label">{BOTTOM_BAR_KNOWN_NAMES[choice]}</span>
          </label>
        ))}
      </div>
      <p id={`${id}-hint`} class="try-hint">
        The chapter end and Vocabulary still show how much you know.
      </p>
    </div>
  );
}
