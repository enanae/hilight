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
    <Modal
      title={onDevice ? `Turn on the better ${languageName(language)} language pack?` : `Download ${languageName(language)} language pack?`}
      class="question-content"
      openedByApp
      onClose={() => answer(null)}
    >
      <p class="question-main">
        {benefit} {onDevice ? 'The language pack is already saved on this device, so it is ready right away.' : 'This takes a one-time download.'}
      </p>
      <p class="question-detail">
        {onDevice ? '' : `Download size: ${sizeMb} MB (stays on your device until you remove it in Settings). `}
        It uses about {memoryMb} MB of memory while you read.{memoryMb >= HEAVY_MB ? ' This may slow down an older phone.' : ''}
      </p>
      <div class="modal-actions">
        <button type="button" class="btn-primary" onClick={() => answer(true)}>
          {onDevice ? 'Turn on' : 'Download and use'}
        </button>
        <button type="button" class="btn-secondary" onClick={() => answer(false)}>
          No thanks
        </button>
      </div>
    </Modal>
  );
}
