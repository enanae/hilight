import { analyserFor } from '../../text/analysers/index';
import { setAnalyserEnabled } from '../analysers';
import { analyserDownloaded, analyserQuestion, languageName, modal } from '../state';
import { Modal } from './Modal';

/** Asks once per language whether to download its word analyser. Closing it without an answer asks again next time. */
export function AnalyserQuestion() {
  const code = analyserQuestion.value;
  const info = code === null ? null : analyserFor(code);
  if (!info) return null;
  const { language, sizeMb, benefit } = info;
  const onDevice = analyserDownloaded.value[language] === true;

  function answer(enabled: boolean | null): void {
    modal.value = null;
    analyserQuestion.value = null;
    if (enabled !== null) setAnalyserEnabled(language, enabled);
  }

  return (
    <Modal title={`Better word splitting for ${languageName(language)}`} onClose={() => answer(null)}>
      <p>
        {benefit}{' '}
        {onDevice
          ? 'The word data is already on this device, so nothing needs to be downloaded.'
          : `This needs a one-time download of ${sizeMb} MB, which the browser keeps until you remove it under Settings.`}
      </p>
      <div class="modal-actions">
        <button type="button" class="btn-primary" onClick={() => answer(true)}>
          {onDevice ? 'Use it' : 'Download'}
        </button>
        <button type="button" class="btn-secondary" onClick={() => answer(false)}>
          Not now
        </button>
      </div>
    </Modal>
  );
}
