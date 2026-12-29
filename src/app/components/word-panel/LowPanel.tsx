import type { ComponentChildren, JSX, Ref } from 'preact';
import { ownPanel } from '../../own-word-panel';
import { PopupLayout } from '../PopupLayout';
import { LowLine } from './LowLine';
import { OwnPanel } from './own/OwnPanel';
import { wordSubject, type WordHere } from './own/word-subject';
import { PanelControls } from './PanelControls';

/** A word's low panel: HiLight's own, or the one the reader has put together. `children` stand under its foot. */
export function LowPanel({ here, width, bodyRef, children }: { here: WordHere; width: number; bodyRef: Ref<HTMLDivElement>; children?: ComponentChildren }): JSX.Element {
  const own = ownPanel(here.shown.lang);
  if (own) {
    return (
      <OwnPanel panel={own} subject={wordSubject(here)} width={width} bodyRef={bodyRef}>
        {children}
      </OwnPanel>
    );
  }
  return (
    <PopupLayout
      head={null}
      corner={null}
      bodyRef={bodyRef}
      controls={
        <>
          <PanelControls {...here.level} />
          {children}
        </>
      }
    >
      <LowLine {...here.shown} />
    </PopupLayout>
  );
}
