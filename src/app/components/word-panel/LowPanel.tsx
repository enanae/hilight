import type { JSX, Ref } from 'preact';
import { isCovered } from '../../../word-panel/panel';
import { panelToDraw } from '../../own-word-panel';
import { PopupLayout } from '../PopupLayout';
import { LowLine } from './LowLine';
import { OwnPanel } from './own/OwnPanel';
import { wordSubject, type WordHere } from './own/word-subject';
import { PanelControls } from './PanelControls';

/** A word's low panel: HiLight's own, or the one the reader has put together. */
export function LowPanel({ here, width, bodyRef }: { here: WordHere; width: number; bodyRef: Ref<HTMLDivElement> }): JSX.Element {
  const own = panelToDraw(here.shown.lang);
  if (own) return <OwnPanel panel={own} subject={wordSubject({ ...here, shown: { ...here.shown, covered: isCovered(own, here.shown.covered) } })} width={width} bodyRef={bodyRef} />;
  return (
    <PopupLayout
      head={null}
      corner={null}
      bodyRef={bodyRef}
      controls={<PanelControls {...here.level} />}
    >
      <LowLine {...here.shown} />
    </PopupLayout>
  );
}
