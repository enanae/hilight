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

/** Four radio buttons in a row, each with a swatch; the choice applies at once. */
export function ThemeChoice() {
  const name = useId();
  return (
    <fieldset class="theme-choice" role="radiogroup" aria-labelledby={`${name}-legend`}>
      <legend id={`${name}-legend`} class="settings-label">
        Colour scheme
      </legend>
      <div class="theme-options">
        {THEMES.map((choice) => (
          <label class="theme-option" key={choice}>
            <input type="radio" name={name} value={choice} checked={theme.value === choice} onChange={() => (theme.value = choice)} />
            <span class="theme-swatch" style={swatchStyle(choice)} aria-hidden="true">
              Aa
            </span>
            {THEME_NAMES[choice]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
