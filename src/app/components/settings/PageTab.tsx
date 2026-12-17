/**
 * Try on your book → Page (story S2): colours, text size, line spacing and an even right edge, each seen on the book card at once,
 * and what the bottom bar says about how far you are (story RK2).
 * The first three are also the desk's Text sheet (story DD3), so the two never show the same setting differently.
 */
import type { ComponentChildren, JSX } from 'preact';
import { useId, useRef } from 'preact/hooks';
import { LINE_SPACINGS, THEMES, fontSize, justify, lineSpacing, theme, type LineSpacing, type Theme } from '../../state';
import { SCHEME_COLOURS } from '../../theme';
import { SaidOnChange } from '../SaidOnChange';
import { TickRow } from './parts';
import { topStrip } from '../../top-strip';
import { BOTTOM_BAR_CHOICES, BOTTOM_BAR_NAMES, bottomBarKnown, bottomBarShows, type BottomBarShows } from '../../bottom-bar';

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
      <StripAtTheTop />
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
  const sliding = useRef<number | null>(null);
  const take = (stop: number | null) => {
    if (stop !== null && stop !== fontSize.value) fontSize.value = stop;
  };
  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0) return;
    const track = event.currentTarget as HTMLElement;
    sliding.current = event.pointerId;
    track.setPointerCapture?.(event.pointerId);
    take(stopAt(track, event.clientX));
  };
  const onPointerMove = (event: PointerEvent) => {
    if (sliding.current !== event.pointerId) return;
    take(stopAt(event.currentTarget as HTMLElement, event.clientX));
  };
  const onPointerEnd = (event: PointerEvent) => {
    if (sliding.current === event.pointerId) sliding.current = null;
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
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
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

/** What each choice puts in the bottom bar, drawn in its cell in the bar's own words; `strong` is the bold part, as the bar draws it. */
const BAR_SAMPLES: Record<BottomBarShows, { strong: string; rest: string }> = {
  'pages-left': { strong: '1 page left', rest: ' in this chapter' },
  book: { strong: '34%', rest: ' of the book' },
  'chapter-of': { strong: '', rest: 'Chapter 3 of 12' },
  // With no number the bar still names the chapter (Footline.tsx): the cell draws a chapter's name, not an empty bar (F-016).
  none: { strong: '', rest: 'The Letter' },
};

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
            <BarDrawing>
              {BAR_SAMPLES[choice].strong && <b>{BAR_SAMPLES[choice].strong}</b>}
              {BAR_SAMPLES[choice].rest}
            </BarDrawing>
          </label>
        ))}
      </div>
    </div>
  );
}

/** The bottom of a page: two lines of text, and the bar under them with what it says and its ··· button. */
function BarDrawing({ children }: { children: ComponentChildren }): JSX.Element {
  return (
    <span class="bar-drawing" aria-hidden="true">
      <span class="bar-drawing-lines" />
      <span class="bar-drawing-bar">
        <span class="bar-drawing-says">{children}</span>
        <span class="bar-drawing-more">···</span>
      </span>
    </span>
  );
}

/**
 * Whether the bottom bar also shows how much of the book is known (story PG1), a yes/no, so the one tick box. Under
 * it, the bar as it then looks: pages left, the level bar and "64% known", as Footline.tsx draws it.
 */
function KnownWhileReading(): JSX.Element {
  return (
    <div class="try-field try-card">
      <TickRow
        label="Show how much of the book you know, in the bottom bar"
        sample={
          <span class="bar-drawing bar-drawing-wide" aria-hidden="true">
            <span class="bar-drawing-bar">
              <span class="bar-drawing-says">
                <b>1 page left</b> in this chapter
              </span>
              <span class="bar-drawing-known">
                <span class="bar-drawing-level" />
                64% known
              </span>
              <span class="bar-drawing-more">···</span>
            </span>
          </span>
        }
        checked={bottomBarKnown.value === 'show'}
        onChange={(on) => (bottomBarKnown.value = on ? 'show' : 'hide')}
      />
    </div>
  );
}

/**
 * Whether the top of the page shows the whole book's words in their levels (top-strip.ts), a yes/no, so the one tick
 * box. Under it, the top of a page as it then looks: the strip over the book's name.
 */
function StripAtTheTop(): JSX.Element {
  return (
    <div class="try-field try-card">
      <TickRow
        label="Show how much of the whole book you know, at the top of the page"
        sample={
          <span class="bar-drawing bar-drawing-wide bar-drawing-top" aria-hidden="true">
            <span class="bar-drawing-head">
              <span class="bar-drawing-strip" />
              <span class="bar-drawing-name">Your book</span>
            </span>
            <span class="bar-drawing-lines" />
          </span>
        }
        checked={topStrip.value === 'show'}
        onChange={(on) => (topStrip.value = on ? 'show' : 'hide')}
      />
    </div>
  );
}
