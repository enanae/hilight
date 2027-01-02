/**
 * Contents and Vocabulary while their code is on its way (lazy.tsx; launch checklist F6, 20 Dec 2026): the panel's
 * own element, frame, title and Close, with grey bars where its rows will be, so that the tap is answered at once and
 * the rows take the bars' place. Before, a first visit on a slow connection showed nothing for 1.4 to 2 s. The phone's
 * back gesture closes them as it closes the panel: without that, it closed the book (30 Dec 2026).
 * Closed from the keyboard, focus is back where it was before the panel, as for the panel itself: without that, it stayed
 * on the menu's button, and Space opened the menu instead of turning the page (2 Jan 2027).
 */
import type { JSX } from 'preact';
import { useRef } from 'preact/hooks';
import { useBackCloses } from '../../back-closes';
import { useFocusReturn } from '../../focus';
import { panel } from '../../state';
import { FrameHandle, FrameLastRow } from './FrameParts';
import { PLACE_NAMES } from '../../place-names';

function Bars(): JSX.Element {
  return (
    <div class="modal-frame-body panel-waiting-body">
      <span class="visually-hidden">Loading…</span>
      {['70%', '90%', '60%', '80%'].map((width) => (
        <span key={width} class="hl-ph-line" aria-hidden="true" style={{ width }} />
      ))}
    </div>
  );
}

const close = () => (panel.value = null);

/** How a waiting panel is closed; gives the ref for its element. */
function useWaitingPanel() {
  const element = useRef<HTMLDivElement>(null);
  useBackCloses(true, close);
  useFocusReturn(true, element);
  return element;
}

export function ContentsWaiting(): JSX.Element {
  const element = useWaitingPanel();
  return (
    <div ref={element} id="toc-panel" class="toc-panel frame frame-page frame-low frame-footline-closes open" role="region" aria-label={PLACE_NAMES.contents}>
      <FrameHandle />
      <div class="toc-header frame-head">
        <h2 class="sheet-title frame-title">{PLACE_NAMES.contents}</h2>
      </div>
      <Bars />
      <FrameLastRow onClose={close} closeName="Close contents" />
    </div>
  );
}

export function VocabularyWaiting(): JSX.Element {
  const element = useWaitingPanel();
  return (
    <div ref={element} id="vocab-panel" class="vocab-panel frame frame-page frame-footline-closes open" role="region" aria-label={PLACE_NAMES.vocabulary}>
      <div class="vocab-header frame-head vt-bar">
        <h2 class="panel-title frame-title">{PLACE_NAMES.vocabulary}</h2>
      </div>
      <div class="vocab-scroll vt-paper">
        <Bars />
      </div>
      <FrameLastRow onClose={close} back={null} closeName="Close vocabulary" />
    </div>
  );
}
