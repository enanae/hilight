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
import { useOutOfSight } from '../../use-out-of-sight';
import { WordPanelIcon } from '../WordPanelIcon';
import { AddList, type AddListProps } from './AddList';
import { glide, jiggle, noteStanding } from './moves-on-screen';
import { bringIntoSight, elementsOf, scrollingPart, showWhatIsAbove } from './on-panel';
import { atRest, chosenPart, openInEditor, type OpenInEditor } from './open-in-editor';
import { endOfEditing } from './opened-part';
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
    add: () => <AddList {...add} onChange={(id) => noteStanding(null, () => elementsOf(id)[0])} />,
    choices: () => <PanelChoices language={lang} said={(now as { said?: string }).said} onChange={noteStanding} />,
    name: () => <PanelName language={lang} />,
  };
  const show = (next: OpenInEditor | null) => {
    noteStanding();
    openInEditor.value = next;
  };
  const close = () => show(list === 'name' ? { list: 'choices' } : atRest());
  const done = () => {
    noteStanding();
    endOfEditing();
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
    const [part] = chosen ? elementsOf(chosen) : [];
    if (part && panel) bringIntoSight(panel, part);
  }, [chosen]);
  useLayoutEffect(glide);
  // Whatever closes the panel ends the editing with it.
  useEffect(() => endChangingPanel, []);
  // A list opened on a phone held upright has another place and shares the screen in another way when the phone is turned.
  const wasBeside = useRef(beside);
  useLayoutEffect(() => {
    if (wasBeside.current !== beside) {
      show(null);
      // On its side the panel scrolls (part-settings.css), and an iPhone began it below the word.
      popup()?.scrollTo(0, 0);
    }
    wasBeside.current = beside;
  }, [beside]);
  // Nothing is tilted when the reader has dragged something already.
  useEffect(() => void (!hasChangedPanel() && jiggle()), []);

  const dark = useRef<HTMLDivElement>(null);
  const outOfSight = useOutOfSight(dark, '.panel-name input', list === 'name');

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
        <div class={outOfSight ? 'edit-panel-over above-keyboard' : 'edit-panel-over'} style={outOfSight ?? undefined}>
          <div ref={dark} class="edit-panel-dark" onClick={close} />
          {list && (
            <ListCard key={list} popup={popup} title={list === 'name' ? (savedName(lang) ? 'Change the name' : 'Save this panel') : TITLES[list]} beside={beside} isAboveKeyboard={outOfSight !== null}>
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
/** On a phone, the room left between the list and the panel for one more row on it. */
const ROW = 52;
/** The list shows its title and three rows also over a long panel, where that much of the panel can scroll. */
const LIST = 240;
/** With many rows of buttons there is less to scroll. The list keeps its title and a row and a half, and lies over the panel's upper edge if it must. */
const LEAST_LIST = 160;
/** What is read on the panel keeps this much, where it can. */
const LEAST_READ = 60;

/** Over the story and clear of the panel: above it on a phone, beside it on a laptop, above or below it on a tablet held upright. */
function ListCard({ popup, title, beside, isAboveKeyboard = false, children }: { popup(): HTMLElement | null; title?: string; beside: boolean; isAboveKeyboard?: boolean; children: JSX.Element }): JSX.Element {
  const card = useRef<HTMLElement>(null);
  const [place, setPlace] = useState<Record<string, string>>({});
  const share = useRef<Share | null>(null);
  const stand = () => {
    const panel = popup()!;
    if (beside) return setPlace((now) => besidePanel(panel, card.current!, now));
    if (share.current?.screen !== window.innerHeight) {
      share.current = shareOfScreen(panel, card.current!);
      setPlace({ maxHeight: `${share.current.list}px` });
    }
    panel.style.setProperty(READ_MOST, `${Math.max(0, share.current.panel - aroundWhatIsRead(panel))}px`);
  };
  useLayoutEffect(() => {
    const panel = popup()!;
    stand();
    const watcher = new ResizeObserver(stand);
    watcher.observe(panel);
    return () => {
      watcher.disconnect();
      panel.style.removeProperty(READ_MOST);
    };
  }, []);
  // Before the panel is drawn at its new height.
  useLayoutEffect(() => void (!beside && stand()));
  return (
    <section ref={card} class={`edit-panel-choices${beside ? '' : ' edit-panel-choices-above'}`} aria-label={title} style={isAboveKeyboard ? { left: place.left, width: place.width } : place} onTouchMove={canBeHeldStill} onScroll={() => showWhatIsAbove(card.current!, card.current!)}>
      {title && <h2>{title}</h2>}
      {children}
    </section>
  );
}

/** px. How high the list and the panel can get on a phone while both are seen, and the height of the screen that was shared. */
interface Share {
  list: number;
  panel: number;
  screen: number;
}

/** What is read on the panel gets no higher than this (own-word-panel.css). */
const READ_MOST = '--own-read-most';

/** The height of the panel without what scrolls in it, whose own height may be on its way (moves-on-screen.ts). */
const aroundWhatIsRead = (panel: HTMLElement): number => panel.offsetHeight - (scrollingPart(panel)?.parentElement!.offsetHeight ?? 0);

/** What goes on below the list's lower edge is seen to: the edge is at the middle of a row, never at a sliver of one. */
function endInARow(card: HTMLElement, height: number): number {
  if (card.scrollHeight <= height) return height;
  const from = card.getBoundingClientRect().top - card.scrollTop;
  const middles = [...card.querySelectorAll('button')].map((row) => row.getBoundingClientRect()).map(({ top, bottom }) => (top + bottom) / 2 - from);
  return Math.max(...middles.filter((middle) => middle <= height), 0) || height;
}

/** The list keeps its height until it is closed, and a long panel gives way and scrolls: neither covers the other. */
function shareOfScreen(panel: HTMLElement, card: HTMLElement): Share {
  const { top, bottom } = panel.getBoundingClientRect();
  const from = card.getBoundingClientRect().top;
  const most = bottom - from - EDGE - aroundWhatIsRead(panel) - LEAST_READ;
  const list = endInARow(card, Math.max(LEAST_LIST, Math.min(most, Math.max(LIST, top - from - EDGE - ROW))));
  return { list, panel: bottom - from - list - EDGE, screen: window.innerHeight };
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
