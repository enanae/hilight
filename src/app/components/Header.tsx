import { modal } from '../state';
import { shelf } from '../shelf';
import { DevMark } from './DevMark';
import { Icon } from './Icon';
import { LanguagePill } from './StartScreen';
import { RestoreButton } from './RestoreButton';
import { PLACE_NAMES } from '../place-names';

/**
 * Logo and the settings button. Shown on the start screen only (base.css
 * hides it while a book is open). Once there are books, the language being
 * learned is chosen here; a book's own language is chosen when it opens.
 */
export function Header() {
  return (
    <header class="app-header">
      <div class="header-left">
        {/* The "Hi" mark (SP4); its name for a screen reader and a search engine is HiLight. No version: Report a problem sends it. */}
        <h1 class="logo">
          <span class="hi-mark" aria-hidden="true">
            Hi
          </span>
          <span class="visually-hidden">HiLight</span>
        </h1>
        {__DEV_COMMIT__ ? <DevMark /> : <span class="tagline">free e-book reader for language learners</span>}
      </div>
      <div class="header-right">
        {/* For a reader whose words are gone, who looks for the way back before anything else (R22 priya). It stood first
            on the page as a question, "Used HiLight before?", and seven of twelve new readers stopped at it (interviews,
            24 Dec 2026). */}
        {shelf.value.length === 0 ? <RestoreButton /> : <LanguagePill />}
        <button
          type="button"
          id="btn-settings"
          class="icon-btn"
          title={PLACE_NAMES.settings}
          aria-label={PLACE_NAMES.settings}
          onClick={() => (modal.value = 'settings')}
        >
          <Icon name="settings" />
        </button>
      </div>
    </header>
  );
}
