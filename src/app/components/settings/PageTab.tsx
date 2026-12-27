/**
 * Try on your book → Page (story S2): colours, text size, line spacing and an even right edge, each seen on the book card at once,
 * and what the bottom bar says about how far you are (story RK2).
 * The first three are also the desk's Text sheet (story DD3), so the two never show the same setting differently.
 */
import type { JSX } from 'preact';
import { useId, useRef } from 'preact/hooks';
import { LINE_SPACINGS, THEMES, fontSize, justify, lineSpacing, theme, type LineSpacing, type Theme } from '../../state';
import { SCHEME_COLOURS } from '../../theme';
import { SaidOnChange } from '../SaidOnChange';
import { BottomBarPicture } from '../page-picture';
import { TickRow } from './parts';
import { topStrip } from '../../top-strip';
import { BOTTOM_BAR_CHOICES, BOTTOM_BAR_NAMES, bottomBarKnown, bottomBarShows } from '../../bottom-bar';

const THEME_NAMES: Record<Theme, string> = { light: 'Light', sepia: 'Sepia', dark: 'Dark', system: 'Same as device' };
const SPACING_NAMES: Record<LineSpacing, string> = { tight: 'Tight', normal: 'Normal', loose: 'Loose' };
/** The space between two lines in the drawing of Normal line spacing, in the drawing's own units. */
const NORMAL_LINE_GAP = 7;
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
      <BookInColours />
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

/** How far a finger moves along the dots, in px, before it is sliding along them and not about to scroll the page. */
const SLIDE_STARTS = 8;

/** The stop nearest a size, for a size kept from before the stops (17, say). */
function nearestStop(size: number): number {
  return SIZE_STOPS.reduce<number>((best, stop) => (Math.abs(stop - size) < Math.abs(best - size) ? stop : best), SIZE_STOPS[0]);
}

/** The stop whose dot is nearest `x` along the track, from the dots as they are laid out. */
function stopAt(track: HTMLElement, x: number): number | null {
  let best: { stop: number; distance: number } | null = null;
  track.querySelectorAll<HTMLElement>('[data-stop]').forEach((dot) => {
    const r = dot.getBoundingClientRect();
    const distance = Math.abs(r.left + r.width / 2 - x);
    if (!best || distance < best.distance) best = { stop: Number(dot.dataset.stop), distance };
  });
  return (best as { stop: number } | null)?.stop ?? null;
}

/**
 * A small A, a row of dots with the chosen size's dot filled, a large A; the size in px on the label's line. Both
 * buttons stay put. The dots are a slider, as they look (R23 leif-4, youssef-18: a tap or a slide along them did
 * nothing, and only the big A at the far edge made the text bigger): a tap on a dot takes that size, and a finger or
 * the pointer slid along them takes each size it passes; the arrow keys step it.
 */
export function TextSizeChoice(): JSX.Element {
  const id = useId();
  const size = fontSize.value;
  const larger = SIZE_STOPS.find((stop) => stop > size);
  const smaller = [...SIZE_STOPS].reverse().find((stop) => stop < size);
  const shown = nearestStop(size);
  const sliding = useRef<{ pointer: number; from: number; taken: boolean } | null>(null);
  const take = (stop: number | null) => {
    if (stop !== null && stop !== fontSize.value) fontSize.value = stop;
  };
  // A finger that starts on the dots may be on its way to scroll the page: it takes a size once it slides along them or
  // is lifted where it was put down (a tap), never at the touch itself. The browser cancels the pointer when it scrolls.
  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0) return;
    const track = event.currentTarget as HTMLElement;
    const taken = event.pointerType !== 'touch';
    sliding.current = { pointer: event.pointerId, from: event.clientX, taken };
    track.setPointerCapture?.(event.pointerId);
    if (taken) take(stopAt(track, event.clientX));
  };
  const onPointerMove = (event: PointerEvent) => {
    const slide = sliding.current;
    if (slide?.pointer !== event.pointerId) return;
    slide.taken ||= Math.abs(event.clientX - slide.from) >= SLIDE_STARTS;
    if (slide.taken) take(stopAt(event.currentTarget as HTMLElement, event.clientX));
  };
  const onPointerUp = (event: PointerEvent) => {
    const slide = sliding.current;
    if (slide?.pointer !== event.pointerId) return;
    if (!slide.taken) take(stopAt(event.currentTarget as HTMLElement, event.clientX));
    sliding.current = null;
  };
  const onPointerCancel = (event: PointerEvent) => {
    if (sliding.current?.pointer === event.pointerId) sliding.current = null;
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const at = SIZE_STOPS.indexOf(shown as (typeof SIZE_STOPS)[number]);
    const to =
      event.key === 'ArrowRight' || event.key === 'ArrowUp' ? SIZE_STOPS[at + 1] : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? SIZE_STOPS[at - 1] : event.key === 'Home' ? SIZE_STOPS[0] : event.key === 'End' ? SIZE_STOPS.at(-1) : undefined;
    if (to === undefined) return;
    event.preventDefault();
    take(to);
  };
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
        <span
          class="size-stops"
          role="slider"
          tabIndex={0}
          aria-label="Text size"
          aria-valuemin={SIZE_STOPS[0]}
          aria-valuemax={SIZE_STOPS.at(-1)}
          aria-valuenow={size}
          aria-valuetext={`${size} px`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
          onKeyDown={onKeyDown}
        >
          {SIZE_STOPS.map((stop) => (
            <i key={stop} data-stop={stop} class={stop === shown ? 'size-stop size-stop-on' : 'size-stop'} />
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

/**
 * The space between a cell's three lines: wider where the book's lines are (LINE_SPACINGS). The difference is drawn
 * twice as large as in the book, where 10% more is too little to see between three short lines.
 */
function drawnLineGap(choice: LineSpacing): number {
  return NORMAL_LINE_GAP * (1 + 2 * (LINE_SPACINGS[choice] - LINE_SPACINGS.normal));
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
                const gap = drawnLineGap(choice);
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

/**
 * On or off as the reader sees it now. Until they choose, the tick says what the open book really does (F-015): the
 * CSS justifies Chinese and Japanese at every width and leaves a narrow column beside the reference pane ragged, so
 * the tick reads the book's own alignment, and only with no book on screen falls back to the screen's width.
 */
function EvenEdge(): JSX.Element {
  const auto = justify.value === 'auto';
  const on = auto ? bookIsJustified() : justify.value === 'on';
  return (
    <div class="try-field try-card">
      <TickRow label="Justify text" checked={on} onChange={(value) => (justify.value = value ? 'on' : 'off')} />
    </div>
  );
}

function bookIsJustified(): boolean {
  const text = document.querySelector('.book-host .book-content');
  if (text) return getComputedStyle(text).textAlign === 'justify';
  return window.innerWidth >= WIDE_SCREEN_PX;
}

/**
 * "Bottom bar shows" (story RK2): a pick-one grid; each cell is a small drawing of the bottom of a page with what the
 * bar would show (guidelines GB4: controls show what they do). A choice changes the bar at once and Settings stays as
 * it is, the pressed cell under the finger.
 */
function BottomBarChoice(): JSX.Element {
  const id = useId();
  return (
    <div class="try-field" role="radiogroup" aria-labelledby={id}>
      <p id={id} class="try-label">
        Bottom bar shows
      </p>
      <div class="joined-row icon-cells bar-thumbs">
        {BOTTOM_BAR_CHOICES.map((choice) => (
          <label key={choice} class="bar-thumb">
            <input type="radio" name={id} value={choice} aria-label={BOTTOM_BAR_NAMES[choice]} checked={bottomBarShows.value === choice} onChange={() => (bottomBarShows.value = choice)} />
            <BottomBarPicture shows={choice} />
          </label>
        ))}
      </div>
    </div>
  );
}

/**
 * Whether the bottom bar also shows how much of the book is known (story PG1), a yes/no, so the one tick box. Under
 * it, the bar as it then looks.
 */
function KnownWhileReading(): JSX.Element {
  return (
    <div class="try-field try-card">
      <TickRow
        label="Show how much of the book you know, in the bottom bar"
        sample={<BottomBarPicture shows={bottomBarShows.value} known />}
        checked={bottomBarKnown.value === 'show'}
        onChange={(on) => (bottomBarKnown.value = on ? 'show' : 'hide')}
      />
    </div>
  );
}

/**
 * Whether the bottom bar shows the whole book's words in their levels (top-strip.ts), a yes/no, so the one tick box.
 * Under it, the bar as it then looks.
 */
function BookInColours(): JSX.Element {
  return (
    <div class="try-field try-card">
      <TickRow
        label="Show a small bar beside ⋯ with the words in the whole book at each of your levels"
        sample={<BottomBarPicture shows={bottomBarShows.value} strip />}
        checked={topStrip.value === 'show'}
        onChange={(on) => (topStrip.value = on ? 'show' : 'hide')}
      />
    </div>
  );
}
