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
import { glide, jiggle, noteStanding } from './moves-on-screen';
import { showChosenPart } from './on-panel';
import { atRest, chosenPart, openInEditor, type OpenInEditor } from './open-in-editor';
import { PanelChoices } from './PanelChoices';
import { PanelName, savedName } from './PanelName';
import { PartSettings } from './PartSettings';

const TITLES = { add: 'Add', choices: 'Panel and text size' };

export interface EditPanelProps extends Omit<AddListProps, 'onChange'> {
  popup(): HTMLElement | null;
}

export function EditPanel({ popup, ...add }: EditPanelProps): JSX.Element {
  const beside = !asSheet();
  const now = openInEditor.value;
  const list = now && 'list' in now ? now.list : null;
  const { lang } = add.subject;
  const inList = {
    add: () => <AddList {...add} onChange={noteStanding} />,
    choices: () => <PanelChoices language={lang} said={(now as { said?: string }).said} onChange={noteStanding} />,
    name: () => <PanelName language={lang} />,
  };
  const show = (next: OpenInEditor | null) => {
    if (chosenPart()) noteStanding();
    openInEditor.value = next;
  };
  const close = () => show(list === 'name' ? { list: 'choices' } : atRest());
  const done = () => {
    noteStanding();
    endChangingPanel();
  };
  useEscapeCloses(true, done);
  useEscapeCloses(now !== null && !(beside && list === 'add'), close);
  useLayoutEffect(() => {
    openInEditor.value = atRest();
    return () => void (openInEditor.value = null);
  }, []);
  // What is opened here draws only this anew.
  // From one part to the next the settings do not get lower, so that what was pressed on the panel stays under the finger.
  const settingsHeight = useRef(0);
  useLayoutEffect(() => void (settingsHeight.current = popup()?.querySelector<HTMLElement>('.part-settings:not(.own-leaves *)')?.offsetHeight ?? 0));
  const chosen = chosenPart();
  useLayoutEffect(() => {
    const panel = popup();
    if (chosen && panel) showChosenPart(panel);
  }, [chosen]);
  useLayoutEffect(glide);
  // Whatever closes the panel ends the editing with it.
  useEffect(() => endChangingPanel, []);
  // Nothing is tilted when the reader has dragged something already.
  useEffect(() => void (!hasChangedPanel() && jiggle()), []);

  const opener = (name: keyof typeof TITLES) => (
    <button key={name} type="button" class="edit-panel-open" aria-expanded={list === name} onClick={() => show(list === name ? null : { list: name })}>
      {name === 'add' && <WordPanelIcon name="plus" />}
      {TITLES[name]}
    </button>
  );
  const settings = now && 'part' in now && <PartSettings key={now.part} {...now} id={now.part} subject={add.subject} width={add.width} least={beside ? 0 : settingsHeight.current} onChange={noteStanding} />;
  return (
    <div class="edit-panel-foot">
      {!beside && settings}
      <div class="edit-panel-bar" role="group" aria-label="Edit panel">
        <button
          type="button"
          class="edit-panel-undo"
          disabled={!hasChangedPanel()}
          onClick={() => {
            noteStanding();
            undoPanelChange();
          }}
        >
          Undo
        </button>
        {now && !beside ? (
          <button key="back" type="button" onClick={close}>
            <Icon name="chevron-left" />
            Back
          </button>
        ) : (
          <>
            {opener('add')}
            {opener('choices')}
          </>
        )}
        <button key="done" type="button" class="edit-panel-done" onClick={done}>
          Done
        </button>
      </div>
      <OverPage>
        <div class="edit-panel-over">
          <div class="edit-panel-dark" onClick={close} />
          {list && (
            <ListCard key={list} popup={popup} title={list === 'name' ? (savedName(lang) ? 'Change the name' : 'Save this panel') : TITLES[list]} beside={beside}>
              {inList[list]()}
            </ListCard>
          )}
          {beside && settings && (
            <ListCard key="settings" popup={popup} beside>
              {settings}
            </ListCard>
          )}
        </div>
      </OverPage>
    </div>
  );
}

/** Only where something listens for a finger's moves from the start can a browser be asked not to scroll with it (use-dragging.ts asks once something is held). */
const canBeHeldStill = (): void => {};

/** px */
const EDGE = 8;
const CARD_WIDTH = 360;
/** On a phone the list leaves room for one more row on the panel, so that what is added covers nothing that was just pressed. */
const ROW = 52;

/** Over the story and clear of the panel: above it on a phone, beside it on a laptop, above or below it on a tablet held upright. */
function ListCard({ popup, title, beside, children }: { popup(): HTMLElement | null; title?: string; beside: boolean; children: JSX.Element }): JSX.Element {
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
    <section ref={card} class="edit-panel-choices" aria-label={title} style={place} onTouchMove={canBeHeldStill}>
      {title && <h2>{title}</h2>}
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
  const { left, right, top } = panel.getBoundingClientRect();
  const { clientWidth, clientHeight } = document.documentElement;
  const fitsAfter = right + EDGE + CARD_WIDTH <= clientWidth - EDGE;
  if (!fitsAfter && left - EDGE - CARD_WIDTH < EDGE) return overOrUnder(panel);
  if (now.top) return now;
  const from = Math.max(EDGE, Math.min(top, clientHeight - EDGE - card.scrollHeight));
  return { left: `${fitsAfter ? right + EDGE : left - EDGE - CARD_WIDTH}px`, width: `${CARD_WIDTH}px`, top: `${from}px`, maxHeight: `${clientHeight - EDGE - from}px` };
}

/** On a tablet held upright neither side has the room, so the card stands where there is most of it, above or below the panel. */
function overOrUnder(panel: HTMLElement): Record<string, string> {
  const { left, top, bottom, width } = panel.getBoundingClientRect();
  const { clientHeight } = document.documentElement;
  const above = top - 2 * EDGE;
  const below = clientHeight - bottom - 2 * EDGE;
  const side: Record<string, string> = below >= above ? { top: `${bottom + EDGE}px` } : { bottom: `${clientHeight - top + EDGE}px` };
  return { ...side, left: `${left}px`, width: `${width}px`, maxHeight: `${Math.max(above, below)}px` };
}
