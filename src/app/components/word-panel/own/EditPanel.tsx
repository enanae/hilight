/**
 * What is around the word panel while the reader edits it (Ane, 29 Dec 2026: "i prefer the menu"): the story behind it is
 * dark, a bar at its foot holds Undo and Done, and what the bar opens is a card over the story, or beside the panel on a
 * laptop. The panel itself stays the real one, and things on it are dragged (use-dragging.ts).
 */
import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { useEscapeCloses } from '../../../escape';
import { endChangingPanel, hasChangedPanel, undoPanelChange } from '../../../own-word-panel';
import { Icon } from '../../Icon';
import { OverPage } from '../../OverPage';
import { asSheet } from '../../popup-place';
import { WordPanelIcon } from '../WordPanelIcon';
import { AddList, type AddListProps } from './AddList';
import { jiggle, noteStanding } from './moves-on-screen';
import { PanelChoices } from './PanelChoices';

type ListName = 'add' | 'choices';
const TITLES: Record<ListName, string> = { add: 'Add', choices: 'Panel and text size' };

export interface EditPanelProps extends Omit<AddListProps, 'onChange'> {
  popup(): HTMLElement | null;
}

export function EditPanel({ popup, ...add }: EditPanelProps): JSX.Element {
  const beside = !asSheet();
  // On a laptop there is room for the list beside the panel (Ane, 29 Dec 2026: "add should be open from the start").
  const [open, setOpen] = useState<ListName | null>(beside ? 'add' : null);
  const closeList = () => setOpen(null);
  const note = () => noteStanding(popup()!);
  const done = () => {
    note();
    endChangingPanel();
  };
  useEscapeCloses(true, done);
  useEscapeCloses(open !== null && !beside, closeList);
  // Whatever closes the panel ends the editing with it.
  useEffect(() => endChangingPanel, []);
  // Nothing is tilted when the reader has dragged something already.
  useEffect(() => void (!hasChangedPanel() && jiggle()), []);

  const opener = (name: ListName) => (
    <button type="button" class="edit-panel-open" aria-expanded={open === name} onClick={() => setOpen(open === name ? null : name)}>
      {name === 'add' && <WordPanelIcon name="plus" />}
      {TITLES[name]}
    </button>
  );
  return (
    <div class="edit-panel-bar" role="group" aria-label="Edit panel">
      <button
        type="button"
        class="edit-panel-undo"
        disabled={!hasChangedPanel()}
        onClick={() => {
          note();
          undoPanelChange();
        }}
      >
        Undo
      </button>
      {open && !beside ? (
        <button type="button" onClick={closeList}>
          <Icon name="chevron-left" />
          Back
        </button>
      ) : (
        <>
          {opener('add')}
          {opener('choices')}
        </>
      )}
      <button type="button" class="edit-panel-done" onClick={done}>
        Done
      </button>
      <OverPage>
        <div class="edit-panel-over">
          <div class="edit-panel-dark" onClick={closeList} />
          {open && (
            <ListCard key={open} popup={popup} title={TITLES[open]} beside={beside}>
              {open === 'add' ? <AddList {...add} onChange={note} /> : <PanelChoices language={add.subject.lang} />}
            </ListCard>
          )}
        </div>
      </OverPage>
    </div>
  );
}

/** px */
const EDGE = 8;
const CARD_WIDTH = 360;
/** On a phone the list leaves room for one more row on the panel, so that what is added covers nothing that was just pressed. */
const ROW = 52;

/** Over the story and clear of the panel: above it on a phone, beside it on a laptop. */
function ListCard({ popup, title, beside, children }: { popup(): HTMLElement | null; title: string; beside: boolean; children: JSX.Element }): JSX.Element {
  const card = useRef<HTMLElement>(null);
  const [place, setPlace] = useState<Record<string, string>>({});
  useLayoutEffect(() => {
    const panel = popup()!;
    const stand = () => setPlace((now) => (beside ? besidePanel(panel, card.current!, now) : abovePanel(panel, now)));
    stand();
    const watcher = new ResizeObserver(stand);
    watcher.observe(panel);
    return () => watcher.disconnect();
  }, []);
  return (
    <section ref={card} class="edit-panel-choices" aria-label={title} style={place}>
      <h2>{title}</h2>
      {children}
    </section>
  );
}

/** As high as when it opened, until the panel needs the room. */
function abovePanel(panel: HTMLElement, { maxHeight }: Record<string, string>): Record<string, string> {
  const room = panel.getBoundingClientRect().top - 2 * EDGE;
  return { top: `${EDGE}px`, insetInline: `${EDGE}px`, maxHeight: `${Math.min(room, maxHeight ? parseFloat(maxHeight) : room - ROW)}px` };
}

/** It stays where it opened while the panel grows, so that what was pressed in it stays under the pointer. */
function besidePanel(panel: HTMLElement, card: HTMLElement, now: Record<string, string>): Record<string, string> {
  if (now.top) return now;
  const { left, right, top } = panel.getBoundingClientRect();
  const { clientWidth, clientHeight } = document.documentElement;
  const fitsAfter = right + EDGE + CARD_WIDTH <= clientWidth - EDGE;
  const from = Math.max(EDGE, Math.min(top, clientHeight - EDGE - card.scrollHeight));
  return { left: `${fitsAfter ? right + EDGE : Math.max(EDGE, left - EDGE - CARD_WIDTH)}px`, width: `${CARD_WIDTH}px`, top: `${from}px`, maxHeight: `${clientHeight - EDGE - from}px` };
}
