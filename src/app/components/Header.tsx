import { modal } from '../state';
import { Icon } from './Icon';

/**
 * Logo and the settings button. Shown on the start screen only (style.css
 * hides it while a book is open), so it has no language selector: a book's
 * language is chosen when it opens, and Settings can change it.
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
