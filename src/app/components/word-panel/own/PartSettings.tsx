/**
 * The settings of one part of the word panel (Ane, 29 Dec 2026, number 18 of "Make the elements' settings look alike"): its
 * name and Remove, how it looks as a button, the text with no button, and whether it is on the panel or under More. Every
 * part has the same rows in the same order, and leaves out what does not apply to it.
 */
import type { ComponentChildren, JSX } from 'preact';
import { changeFor } from '../../../../word-panel/both-kinds';
import { add, putBack, takeAway, withLook, without } from '../../../../word-panel/moves';
import { areaOf, areaWith, isIn, lookIn, type AreaName, type Panel } from '../../../../word-panel/panel';
import { canStandUnderMore, isButton, looksOf, part, type ButtonLook, type Look, type PartId } from '../../../../word-panel/parts';
import { STARTING_PANELS } from '../../../../word-panel/starting-panels';
import { changePanel, panelToDraw } from '../../../own-word-panel';
import { asSheet } from '../../popup-place';
import { WordPanelIcon } from '../WordPanelIcon';
import type { noteStanding } from './moves-on-screen';
import { openInEditor } from './open-in-editor';
import { openMoreToEdit } from './opened-part';
import { nameOf } from './part-faces';
import { PartButton } from './PartButton';
import type { Subject } from './subject';

export interface PartSettingsProps {
  id: PartId;
  removedFrom?: Panel | undefined;
  subject: Subject;
  /** px, without the space along the panel's edges. */
  width: number;
  /** px. They are at least as high as this. */
  least: number;
  /** Just before something changes. */
  onChange: typeof noteStanding;
}

const LOOK_NAMES: Record<ButtonLook, string> = { icon: 'Icon', name: 'Name', both: 'Icon and name', short: 'Short' };

/** Back to where the standard panel has it, or to where there is room. */
const toPanel = (panel: Panel, id: PartId, width: number): Panel => (isIn(STARTING_PANELS.standard, id) ? putBack(panel, id, STARTING_PANELS.standard, width) : add(panel, id, width));

export function PartSettings({ id, removedFrom, subject, width, least, onChange }: PartSettingsProps): JSX.Element {
  const { kind, lang } = subject;
  const panel = panelToDraw(lang)!;
  const area = areaWith(panel, id);
  const before = removedFrom && areaWith(removedFrom, id) ? removedFrom : null;
  const name = nameOf(id, subject);
  const change = (make: (panel: Panel) => Panel) => {
    onChange();
    changePanel(lang, changeFor(panel, kind, make));
  };
  const remove = () => {
    change((now) => without(now, id));
    openInEditor.value = { part: id, removedFrom: panel };
  };
  const putItBack = () => {
    change((now) => (before ? putBack(now, id, before, width) : add(now, id, width)));
    openInEditor.value = { part: id };
  };
  return (
    <section class="part-settings" aria-label={name} style={least > 0 ? { minHeight: `${least}px` } : undefined}>
      <div class="part-settings-title">
        <h2>{name}</h2>
        {!part(id).fixed && (
          <button type="button" onClick={area ? remove : putItBack}>
            {area && <WordPanelIcon name="minus" />}
            {area ? 'Remove' : 'Put it back'}
          </button>
        )}
      </div>
      <Looks id={id} now={lookNow(area ? panel : before, id)} asText={textLook(area ? panel : before, id)} subject={subject} isOff={!area} onChoose={(look) => change((now) => withLook(now, id, look, width))} />
      {!area ? (
        <p class="part-settings-said" role="status">
          {name} is removed. To add it again, {press()} Put it back.
        </p>
      ) : (
        <Where id={id} area={area} subject={subject} onChange={onChange} onChoose={(to) => change((now) => (to === 'more' ? takeAway(now, id, width) : toPanel(now, id, width)))} />
      )}
    </section>
  );
}

/** Wherever it stands; null for what is nowhere. */
function lookNow(panel: Panel | null, id: PartId): Look | null {
  const area = panel && areaWith(panel, id);
  return area ? lookIn(areaOf(panel, area), id) : null;
}

/** On the word's line the text is written out, and elsewhere it has a row of its own; only the definition shares a row. */
const textLook = (panel: Panel | null, id: PartId): Look => (panel && (panel.line.some((one) => one.id === id) || (id === 'definition' && areaWith(panel, id) === 'panel')) ? 'line' : 'full');

const press = (): string => (asSheet() ? 'tap' : 'click');

interface LooksProps {
  id: PartId;
  now: Look | null;
  /** How its text is shown where it stands. */
  asText: Look;
  subject: Subject;
  isOff: boolean;
  onChoose(look: Look): void;
}

/** One choice in one frame: as a button in its looks, then the text itself. */
function Looks({ id, now, asText, subject, isOff, onChoose }: LooksProps): JSX.Element | null {
  const looks = looksOf(id);
  const buttons = looks.filter(isButton);
  const isText = now !== null && !isButton(now);
  const cell = (look: Look, label: string, isChosen: boolean, inside: ComponentChildren) => (
    <button key={look} type="button" class={`part-look part-look-${look}`} aria-pressed={isChosen} aria-label={label} onClick={() => !isChosen && onChoose(look)}>
      {inside}
    </button>
  );
  const asButton = (look: ButtonLook) =>
    cell(
      look,
      LOOK_NAMES[look],
      now === look,
      <span class="part-look-button" inert aria-hidden="true">
        {/* As under More, where nothing is open: More itself would say "Show less" here while it is. */}
        <PartButton id={id} look={look} area="more" subject={subject} />
      </span>,
    );
  const short = buttons.filter((look) => look === 'short');
  const named = buttons.filter((look) => look !== 'short');
  const hasText = looks.length > buttons.length;
  return (
    <div class="part-looks" role="group" aria-label="How it looks" inert={isOff}>
      {named.length > 0 && <div class={`part-looks-row part-looks-${id === 'levels' ? 'levels' : named.length}`}>{named.map(asButton)}</div>}
      {(short.length > 0 || hasText) && (
        <div class={short.length > 0 && hasText ? 'part-looks-row part-looks-short-and-text' : 'part-looks-row'}>
          {short.map(asButton)}
          {hasText &&
            cell(
              asText,
              'Show the text, with no button',
              isText,
              <span class="part-look-text">
                <b>Show the text, with no button</b>
                <span>{subject.sample(id)}</span>
              </span>,
            )}
        </div>
      )}
    </div>
  );
}

interface WhereProps {
  id: PartId;
  area: AreaName;
  subject: Subject;
  onChange: typeof noteStanding;
  onChoose(to: AreaName): void;
}

/** Where it is; where there is nothing to choose, why. */
function Where({ id, area, subject, onChange, onChoose }: WhereProps): JSX.Element | null {
  const more = nameOf('more', subject);
  if (id === 'more') {
    const openMore = () => {
      onChange(null, () => document.querySelector('.hl-popup .own-panel-more'));
      openInEditor.value = null;
      openMoreToEdit();
    };
    return (
      <button type="button" class="part-settings-wide" onClick={openMore}>
        Change what is under this button
      </button>
    );
  }
  if (id === 'close') return <p class="part-settings-said">{asSheet() ? 'Without Close, tap outside the panel or pull it down to close it.' : 'Without Close, click outside the panel to close it.'}</p>;
  if (part(id).fixed) return <p class="part-settings-said">This is always on the panel.</p>;
  // Without More on the panel there is only one place.
  if (!canStandUnderMore(id) || !isIn(panelToDraw(subject.lang)!, 'more')) return null;
  const choice = (to: AreaName, label: string) => (
    <button type="button" aria-pressed={area === to} onClick={() => area !== to && onChoose(to)}>
      {label}
    </button>
  );
  return (
    <div class="part-looks part-where" role="group" aria-label="Where it is">
      {choice('panel', 'On the panel')}
      {choice('more', `Only under ${more}`)}
    </div>
  );
}
