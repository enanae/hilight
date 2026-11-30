import { changeLanguage } from '../actions';
import { LANGUAGES, language, modal } from '../state';
import { Icon } from './Icon';

/**
 * The book-language selector. The settings dialog and the toolbar's menu
 * each show one.
 */
export function LanguageSelect(props: { id: string; class?: string }) {
  return (
    <select
      id={props.id}
      class={props.class}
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
  );
}

/**
 * Logo and the settings button. Shown on the start screen only (style.css
 * hides it while a book is open), so it has no language selector: a book's
 * language is chosen when it opens, and Settings and the toolbar's menu can
 * change it.
 */
export function Header() {
  return (
    <header class="app-header">
      <div class="header-left">
        <h1 class="logo">
          HiLight<span class="version">v{__APP_VERSION__}</span>
        </h1>
        <span class="tagline">free epub reader for language learners</span>
      </div>
      <div class="header-right">
        <button
          type="button"
          id="btn-settings"
          class="icon-btn"
          title="Settings"
          aria-label="Settings"
          onClick={() => (modal.value = 'settings')}
        >
          <Icon name="settings" />
        </button>
      </div>
    </header>
  );
}
