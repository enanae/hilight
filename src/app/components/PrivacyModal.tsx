import { modal } from '../state';
import { FEEDBACK_URL } from '../feedback';
import { Modal } from './Modal';

/**
 * What the app sends over the network, in plain words (launch plan H1).
 * Reached from the start screen, Help and Settings. Keep it true: every
 * request the app makes is listed here (src/dictionary/wiktionary-client.ts,
 * the custom dictionary, the app's own files, the phrase translation link).
 * If on-device translation models are ever hosted (VITE_TRANSLATION_MODELS),
 * add where they come from. Placeholder text, for the writer's review.
 */
export function PrivacyModal() {
  return (
    <Modal title="What HiLight sends" class="privacy-content" onClose={() => (modal.value = null)}>
      <p>
        <strong>Your books, words, notes and practice stay on this device.</strong> HiLight has no accounts and no server of its own. It
        does not collect, count or track anything about you. Backups are files you save yourself; HiLight never uploads them.
      </p>
      <h3>What leaves your device</h3>
      <dl class="privacy-list">
        <dt>Words you look up</dt>
        <dd>
          Go to <a href="https://en.wiktionary.org/" target="_blank" rel="noopener noreferrer">Wiktionary</a>, run by the Wikimedia
          Foundation, which sends back the definition. Wikimedia sees the word and your internet address, as any website you visit would
          (
          <a href="https://foundation.wikimedia.org/wiki/Policy:Privacy_policy" target="_blank" rel="noopener noreferrer">
            Wikimedia's privacy policy
          </a>
          ). HiLight also looks up a few unknown words on the page before you ask, so their definitions open at once. You can turn that
          off in Settings, under "Look up words ahead".
        </dd>
        <dt>Your own dictionary</dt>
        <dd>If you set a dictionary link in Settings, words you look up go to that address instead of Wiktionary.</dd>
        <dt>Phrases you translate</dt>
        <dd>
          Are translated on your device when your browser has a translator of its own (Chrome and Edge on a computer). The first time, the
          browser may download the language pair. Otherwise HiLight offers a link to Google Translate, and only if you follow it does the
          phrase go to Google.
        </dd>
        <dt>The app itself</dt>
        <dd>
          HiLight, its font and its word data come from GitHub Pages, where the app is published. GitHub sees that your device downloaded
          them, not what you read.
        </dd>
      </dl>
      <p>
        Questions, or something that does not work?{' '}
        <a href={FEEDBACK_URL} target="_blank" rel="noopener noreferrer">
          Send feedback
        </a>{' '}
        (opens GitHub).
      </p>
    </Modal>
  );
}
