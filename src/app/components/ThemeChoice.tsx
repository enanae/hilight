import type { ComponentChildren } from 'preact';
import { useId } from 'preact/hooks';
import { THEMES, theme, type Theme } from '../state';
import { SCHEME_COLOURS } from '../theme';

const THEME_NAMES: Record<Theme, string> = { system: 'System', light: 'Light', sepia: 'Sepia', dark: 'Dark' };

/** A scheme's page and text colours; System shows light and dark side by side. */
function swatchStyle(choice: Theme): Record<string, string> {
  if (choice === 'system') {
    const { light, dark } = SCHEME_COLOURS;
    return { background: `linear-gradient(135deg, ${light.bg} 50%, ${dark.bg} 50%)`, color: 'transparent' };
  }
  return { background: SCHEME_COLOURS[choice].bg, color: SCHEME_COLOURS[choice].text };
}

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  /** Shown above the label, hidden from screen readers. */
  picture?: ComponentChildren;
}

/**
 * Joined options with radio semantics: a group named by `label`, one radio
 * button per option, the choice applied at once. The radios are drawn as the
 * option itself; the focus ring goes round the option.
 */
export function SegmentedChoice<T extends string>(props: {
  label: string;
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange(value: T): void;
  /** No longer changes anything: every set of choices goes under its name. Still accepted while the wording branch
   *  (PR 62) passes it; remove it, and its uses in SettingsModal.tsx, once that branch has merged. */
  stacked?: boolean;
  hint?: ComponentChildren;
}) {
  const id = useId();
  const { label, options, value, onChange, hint } = props;
  return (
    <div
      class="setting-row setting-stacked"
      role="radiogroup"
      aria-labelledby={`${id}-label`}
      aria-describedby={hint ? `${id}-hint` : undefined}
    >
      <span id={`${id}-label`} class="setting-label">
        {label}
      </span>
      <div class="settings-segmented">
        {options.map((option) => (
          <label class="settings-segment" key={option.value}>
            <input type="radio" name={id} value={option.value} checked={value === option.value} onChange={() => onChange(option.value)} />
            {option.picture}
            {option.label}
          </label>
        ))}
      </div>
      {hint && (
        <p id={`${id}-hint`} class="setting-hint">
          {hint}
        </p>
      )}
    </div>
  );
}

const THEME_OPTIONS = THEMES.map((choice) => ({
  value: choice,
  label: THEME_NAMES[choice],
  picture: (
    <span class="theme-swatch" style={swatchStyle(choice)} aria-hidden="true">
      Aa
    </span>
  ),
}));

/** The four colour schemes as joined options, each with a swatch of its page and text; the choice applies at once. */
export function ThemeChoice() {
  return <SegmentedChoice label="Colour scheme" options={THEME_OPTIONS} value={theme.value} onChange={(choice) => (theme.value = choice)} />;
}
