import { analyserFor } from '../../text/analysers/index';
import { setAnalyserEnabled } from '../analysers';
import { analyserDownloaded, analyserQuestion, languageName, modal } from '../state';
import { Modal } from './Modal';

/** From this much memory on, the question warns about older phones. */
const HEAVY_MB = 250;

/** Asks once per language whether to download its word analyser. Closing it without an answer asks again next time. */
export function AnalyserQuestion() {
  const code = analyserQuestion.value;
  const info = code === null ? null : analyserFor(code);
  if (!info) return null;
  const { language, sizeMb, memoryMb, benefit } = info;
  const onDevice = analyserDownloaded.value[language] === true;

  function answer(enabled: boolean | null): void {
    modal.value = null;
    analyserQuestion.value = null;
    if (enabled !== null) setAnalyserEnabled(language, enabled);
  }

  return (
    <Modal title={`Better word splitting for ${languageName(language)}`} class="question-content" openedByApp onClose={() => answer(null)}>
      <p class="question-main">
        {benefit} {onDevice ? 'The word data is already on this device.' : 'It needs a one-time download.'}
      </p>
      <p class="question-detail">
        {onDevice ? '' : `${sizeMb} MB, kept by the browser until you remove it under Settings. `}
        It takes about {memoryMb} MB of memory while in use{memoryMb >= HEAVY_MB ? ', which can be too much for an older phone' : ''}.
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
