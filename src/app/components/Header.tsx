import { changeLanguage } from '../actions';
import { LANGUAGES, language, modal } from '../state';

/** Logo, the book-language selector and the settings button. */
export function Header() {
  return (
    <header class="app-header">
      <div class="header-left">
        <h1 class="logo">
          hilight<span class="version">v{__APP_VERSION__}</span>
        </h1>
        <span class="tagline">free epub vocabulary builder</span>
      </div>
      <div class="header-right">
        <label class="header-label" for="lang-select">
          Book:
          <select
            id="lang-select"
            aria-label="Book language"
            value={language.value}
            onChange={(e) => changeLanguage(e.currentTarget.value)}
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.name}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          id="btn-settings"
          class="icon-btn"
          title="Settings"
          aria-label="Settings"
          onClick={() => (modal.value = 'settings')}
        >
          ⚙
        </button>
      </div>
    </header>
  );
}
