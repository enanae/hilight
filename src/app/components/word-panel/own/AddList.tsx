/**
 * What can be added to the word panel: first what there is to read, with an example from the open word or phrase, then the
 * buttons. A press adds it, and the next one takes it back; it can also be dragged down to where it should stand (Ane,
 * 29 Dec 2026: "i also want to be able to drag from this menu down to the panel directly").
 */
import type { JSX } from 'preact';
import { useRef } from 'preact/hooks';
import { changeFor } from '../../../../word-panel/both-kinds';
import { add, putBack, without } from '../../../../word-panel/moves';
import { areaWith, lookIn, type Panel } from '../../../../word-panel/panel';
import { isButton, isFor, part, PARTS, type PartId } from '../../../../word-panel/parts';
import { changePanel, panelToDraw } from '../../../own-word-panel';
import { WordPanelIcon } from '../WordPanelIcon';
import { openedPart } from './opened-part';
import { iconOf, nameOf } from './part-faces';
import type { Subject } from './subject';

export interface AddListProps {
  subject: Subject;
  /** px, without the space along the panel's edges. */
  width: number;
  /** Just before this is added to the panel or taken back. */
  onChange(id: PartId): void;
  onPress(id: PartId, event: PointerEvent): void;
}

const ALL = (Object.keys(PARTS) as PartId[]).filter((id) => !part(id).fixed);

/** Their icon has the number on it, and there is nothing more to read. */
const SAID_BY_ICON: ReadonlySet<PartId> = new Set<PartId>(['times', 'phraseTimes']);

/**
 * Whether what there is to read of it is always shown; for the others, whether the button is on the panel. What is under
 * More counts while More is open: the reader sees it there.
 */
function isAdded(panel: Panel, id: PartId): boolean {
  const look = lookIn(panel, id) ?? (openedPart('panel') === 'more' ? lookIn(panel.more, id) : null);
  return look !== null && (!part(id).reads || !isButton(look) || SAID_BY_ICON.has(id));
}

export function AddList({ subject, width, onChange, onPress }: AddListProps): JSX.Element {
  const { kind, lang } = subject;
  const panel = panelToDraw(lang)!;
  /** What was pressed here, with the panel from before, so that the next press takes it back. */
  const added = useRef(new Map<PartId, Panel>());
  /** What was there already is not offered. What is added now stays in the list, with a tick. */
  const wasThere = useRef<ReadonlySet<PartId> | null>(null);
  wasThere.current ??= new Set(ALL.filter((id) => isAdded(panel, id)));
  const offered = ALL.filter((id) => isFor(id, kind) && subject.says(id) && (!wasThere.current!.has(id) || !isAdded(panel, id)));
  const press = (id: PartId) => {
    onChange(id);
    const before = added.current.get(id);
    if (!isAdded(panel, id)) added.current.set(id, panel);
    changePanel(lang, changeFor(panel, kind, (now) => (!isAdded(panel, id) ? add(now, id, width) : before && areaWith(before, id) ? putBack(now, id, before, width) : without(now, id))));
  };
  const item = (id: PartId) => ({ key: id, 'aria-pressed': isAdded(panel, id), onClick: () => press(id), onPointerDown: (event: PointerEvent) => onPress(id, event) });
  const sign = (id: PartId) => <WordPanelIcon name={isAdded(panel, id) ? 'check' : 'plus'} />;
  const [read, buttons] = [offered.filter((id) => part(id).reads), offered.filter((id) => !part(id).reads)];
  return (
    <>
      {read.map((id) => (
        <button type="button" class="edit-panel-read" {...item(id)}>
          <span>
            <b>{nameOf(id, subject)}</b>
            <span class="edit-panel-sample">{subject.sample(id)}</span>
          </span>
          {sign(id)}
        </button>
      ))}
      {buttons.length > 0 && (
        <div class="edit-panel-buttons" role="group" aria-label="Buttons you can add">
          {read.length > 0 && <p class="try-label">Buttons you can add</p>}
          {buttons.map((id) => (
            <button type="button" class="panel-button edit-panel-button" {...item(id)}>
              <WordPanelIcon name={iconOf(id, subject)} />
              <span>{nameOf(id, subject)}</span>
              {sign(id)}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
