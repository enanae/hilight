import { useEffect, useRef, useState } from 'preact/hooks';
import { getDictionarySetting, setDictionarySetting } from '../../dictionary/settings';
import { analyserFor } from '../../text/analysers/index';
import { reader } from '../actions';
import { analyserAnswer, analyserState, refreshAnalyserDownloaded, removeAnalyserFile, setAnalyserEnabled } from '../analysers';
import { FONT_SIZE, LANGUAGES, analyserDownloaded, fontSize, language, languageName, modal, type AnalyserState } from '../state';
import { LanguageSelect } from './Header';
import { Modal } from './Modal';

const SAVED_FLASH_MS = 600;

/** The book's language, font size, the word analysers, and the dictionary used for the current language. */
export function SettingsModal() {
  const close = () => (modal.value = null);
  const book = reader.book.value;

  return (
    <Modal title="Settings" onClose={close}>
      <div class="settings-section">
        <h3>Language</h3>
        <label class="settings-label" for="settings-lang">
          Read this book as:
        </label>
        <LanguageSelect id="settings-lang" class="input-full" />
        <p class="hint">
          {book
            ? 'Words, word splitting and the dictionary follow this language. Your choice is kept for this book.'
            : 'Words, word splitting and the dictionary follow this language.'}
        </p>
      </div>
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
      <AnalyserSettings />
      <DictionarySettings key={language.value} languageCode={language.value} languageName={languageName(language.value)} onSaved={close} />
    </Modal>
  );
}

const ANALYSER_STATES: Record<AnalyserState['kind'], string> = {
  off: 'Not in use',
  loading: 'Downloading',
  on: 'In use',
  failed: 'Could not be loaded',
};

function analyserStateText(state: AnalyserState): string {
  return state.kind === 'loading' ? `Downloading ${Math.round(state.progress * 100)}%` : ANALYSER_STATES[state.kind];
}

/** Each language that has a word analyser: a switch, its state, its size, whether its data is on this device, and a way to remove the data. */
function AnalyserSettings() {
  const analysers = LANGUAGES.flatMap((l) => analyserFor(l.code) ?? []);
  useEffect(() => {
    for (const info of analysers) void refreshAnalyserDownloaded(info.language);
  }, []);
  if (analysers.length === 0) return null;
  return (
    <div class="settings-section">
      <h3>Word analysis</h3>
      {analysers.map((info) => {
        const state = analyserState(info.language);
        const name = languageName(info.language);
        return (
          <div class="analyser-row" key={info.language}>
            <label class="analyser-switch">
              <input
                type="checkbox"
                role="switch"
                checked={analyserAnswer(info.language) === 'yes'}
                onChange={(e) => setAnalyserEnabled(info.language, e.currentTarget.checked)}
              />
              {name}
            </label>
            <span class={`analyser-state analyser-${state.kind}`}>{analyserStateText(state)}</span>
            {state.kind === 'failed' && (
              <button type="button" class="btn-secondary" onClick={() => setAnalyserEnabled(info.language, true)}>
                Try again
              </button>
            )}
            {state.kind !== 'loading' && analyserDownloaded.value[info.language] === true && (
              <button type="button" class="btn-secondary" onClick={() => void removeAnalyserFile(info.language)}>
                Remove data
              </button>
            )}
            <p class="hint">
              {info.benefit} {info.sizeMb} MB{analyserDownloaded.value[info.language] === true ? ', on this device.' : ' download.'}
            </p>
          </div>
        );
      })}
    </div>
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
