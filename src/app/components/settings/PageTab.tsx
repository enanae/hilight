/** Try on your book → Page (story S2): colours, text size, line spacing and an even right edge, each seen on the book card at once. */
import type { JSX } from 'preact';
import { useId } from 'preact/hooks';
import { FONT_SIZE, LINE_SPACINGS, THEMES, fontSize, justify, lineSpacing, theme, type LineSpacing, type Theme } from '../../state';
import { SCHEME_COLOURS } from '../../theme';
import { SaidOnChange } from '../AppearanceControls';
import { BookSwitch } from './parts';

const THEME_NAMES: Record<Theme, string> = { light: 'Light', sepia: 'Sepia', dark: 'Dark', system: 'Device' };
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
    </div>
  );
}

/** Light, Sepia, Dark and Device as small pages: "Aa" over two lines of text, in the scheme's own colours. */
function ColourChoice(): JSX.Element {
  const id = useId();
  return (
    <div class="try-field" role="radiogroup" aria-labelledby={id}>
      <p id={id} class="try-label">
        Colours
      </p>
      <div class="theme-thumbs">
        {[...THEMES.filter((t) => t !== 'system'), 'system' as const].map((choice) => (
          <label key={choice} class={choice === 'system' ? 'theme-thumb theme-thumb-device' : 'theme-thumb'} style={thumbStyle(choice)}>
            <input type="radio" name={id} checked={theme.value === choice} onChange={() => (theme.value = choice)} />
            <span class="theme-thumb-aa" aria-hidden="true">
              Aa
            </span>
            <span class="theme-thumb-lines" aria-hidden="true" />
            <span class="theme-thumb-name">{THEME_NAMES[choice]}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

/** A scheme's page and text; Device shows light and dark halves, as it follows the device. */
function thumbStyle(choice: Theme): Record<string, string> {
  if (choice === 'system') {
    const { light, dark } = SCHEME_COLOURS;
    return { background: `linear-gradient(135deg, ${light.bg} 50%, ${dark.bg} 50%)`, color: light.text, '--thumb-ink': light.text, '--thumb-paper': light.bg };
  }
  const { bg, text } = SCHEME_COLOURS[choice];
  return { background: bg, color: text, '--thumb-ink': text };
}

/** A small A, a track with the size's place on it, a large A; the size in px on the label's line. Both buttons stay put. */
function TextSizeChoice(): JSX.Element {
  const id = useId();
  const size = fontSize.value;
  const { min, max } = FONT_SIZE;
  const step = (by: number) => (fontSize.value = Math.min(max, Math.max(min, size + by)));
  return (
    <div class="try-field" role="group" aria-labelledby={id}>
      <p class="try-label-line">
        <span id={id} class="try-label">
          Text size
        </span>
        <span class="try-value">{size} px</span>
      </p>
      <div class="size-stepper">
        <button type="button" class="size-step size-smaller" aria-label="Smaller text" disabled={size <= min} onClick={() => step(-1)}>
          A
        </button>
        <span class="size-track" aria-hidden="true">
          <span class="size-dot" style={{ left: `${((size - min) / (max - min)) * 100}%` }} />
        </span>
        <button type="button" class="size-step size-larger" aria-label="Larger text" disabled={size >= max} onClick={() => step(1)}>
          A
        </button>
      </div>
      <SaidOnChange text={`Text size ${size}`} />
    </div>
  );
}

/** Tight, Normal, Loose, each drawn as three lines at its spacing. */
function SpacingChoice(): JSX.Element {
  const id = useId();
  return (
    <div class="try-field" role="radiogroup" aria-labelledby={id}>
      <p id={id} class="try-label">
        Line spacing
      </p>
      <div class="spacing-choice">
        {(Object.keys(LINE_SPACINGS) as LineSpacing[]).map((choice) => (
          <label key={choice} class="spacing-option">
            <input type="radio" name={id} aria-label={SPACING_NAMES[choice]} checked={lineSpacing.value === choice} onChange={() => (lineSpacing.value = choice)} />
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

/** On or off as the reader sees it now; until they choose, it follows the screen (automatic), and says so. */
function EvenEdge(): JSX.Element {
  const auto = justify.value === 'auto';
  const on = auto ? window.innerWidth >= WIDE_SCREEN_PX : justify.value === 'on';
  return (
    <BookSwitch
      label="Even right edge"
      hint={auto ? 'Lines end at the same place. Now automatic: on wide screens' : 'Lines end at the same place'}
      checked={on}
      onChange={(value) => (justify.value = value ? 'on' : 'off')}
    />
  );
}
