import { useEffect, useRef, useState } from 'preact/hooks';
import { getDictionarySetting, setDictionarySetting } from '../../dictionary/settings';
import { FONT_SIZE, fontSize, LANGUAGES, language, modal } from '../state';
import { Modal } from './Modal';

const SAVED_FLASH_MS = 600;

/** Font size, and the dictionary used for the current language. */
export function SettingsModal() {
  const close = () => (modal.value = null);
  const languageName = LANGUAGES.find((l) => l.code === language.value)?.name ?? language.value;

  return (
    <Modal title="Settings" onClose={close}>
      <div class="settings-section">
        <h3>Reading</h3>
        <label class="settings-label">
          Font size: <span>{fontSize.value}px</span>
          <input
            type="range"
            class="input-full"
            min={FONT_SIZE.min}
            max={FONT_SIZE.max}
            step={1}
            value={fontSize.value}
            onInput={(e) => (fontSize.value = Number(e.currentTarget.value))}
          />
        </label>
        <div class="font-preview" style={{ fontSize: `${fontSize.value}px` }}>
          The quick brown fox jumps over the lazy dog.
        </div>
      </div>
      <DictionarySettings key={language.value} languageCode={language.value} languageName={languageName} onSaved={close} />
    </Modal>
  );
}

function DictionarySettings(props: { languageCode: string; languageName: string; onSaved(): void }) {
  const { languageCode, languageName, onSaved } = props;
  const saved = getDictionarySetting(languageCode);
  const [custom, setCustom] = useState(saved !== null);
  const [url, setUrl] = useState(saved?.customUrl ?? '');
  const [justSaved, setJustSaved] = useState(false);
  const urlField = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!justSaved) return;
    const timer = setTimeout(onSaved, SAVED_FLASH_MS);
    return () => clearTimeout(timer);
  }, [justSaved]);

  function save(): void {
    const template = url.trim();
    if (custom && !template) {
      urlField.current?.focus();
      return;
    }
    setDictionarySetting(languageCode, custom ? { customUrl: template } : null);
    setJustSaved(true);
  }

  function reset(): void {
    setDictionarySetting(languageCode, null);
    setCustom(false);
    setUrl('');
  }

  return (
    <div class="settings-section">
      <h3>Dictionary</h3>
      <p>
        Dictionary for <strong>{languageName}</strong>:
      </p>
      <label>
        Provider:
        <select class="input-full" value={custom ? 'custom' : 'wiktionary'} onChange={(e) => setCustom(e.currentTarget.value === 'custom')}>
          <option value="wiktionary">Wiktionary</option>
          <option value="custom">Custom URL</option>
        </select>
      </label>
      {custom && (
        <div class="custom-url-fields">
          <label>
            API URL template:
            <input
              ref={urlField}
              type="text"
              class="input-full"
              placeholder="https://api.example.com/{lang}/{word}"
              value={url}
              onInput={(e) => setUrl(e.currentTarget.value)}
            />
          </label>
          <p class="hint">
            Use <code>{'{word}'}</code> for the word and <code>{'{lang}'}</code> for the language code.
          </p>
        </div>
      )}
      <div class="modal-actions">
        <button type="button" class="btn-primary" disabled={justSaved} onClick={save}>
          {justSaved ? 'Saved!' : 'Save'}
        </button>
        <button type="button" class="btn-secondary" onClick={reset}>
          Reset to default
        </button>
      </div>
    </div>
  );
}
