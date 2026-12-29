/**
 * A word's or a phrase's low panel as the reader has put it together (Ane, 27 Dec 2026: "i prefer something like arrange the
 * panel yourself"): the line, what there is to read under it, and the rows of buttons. What a button opens comes above
 * every button, so that the panel grows upwards and the buttons stay under the finger.
 */
import type { JSX, Ref } from 'preact';
import { useCallback, useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { footStart, isFullRow, isIn, isLooseRow, lookIn, panelFor, type Area, type AreaName, type LetterSize, type Panel, type Placed } from '../../../../word-panel/panel';
import { withLetters } from '../../../../word-panel/moves';
import { widthInRow } from '../../../../word-panel/room';
import { isButton, type PartId } from '../../../../word-panel/parts';
import { reader } from '../../../book-reader';
import { isChangingPanel } from '../../../own-word-panel';
import { fontSize } from '../../../state';
import { OverPage } from '../../OverPage';
import { PopupLayout } from '../../PopupLayout';
import { LineRow } from '../LowLine';
import { Dragging } from './Dragging';
import { EditPanel } from './EditPanel';
import { glide } from './moves-on-screen';
import { drawnAs, ON_LINE } from './on-panel';
import { isPlainButton, openedPart } from './opened-part';
import { PartButton } from './PartButton';
import { PartInFull } from './PartInFull';
import { ScrollsInPanel } from './ScrollsInPanel';
import { saying, type Subject } from './subject';
import { useDragging } from './use-dragging';

export interface OwnPanelPlace {
  /** As the reader has arranged it. */
  panel: Panel;
  /** How wide the panel is, in px, with the space along its edges. */
  width: number;
  bodyRef: Ref<HTMLDivElement>;
}

/** px along each side of the panel: --panel-gutter. */
const GUTTER = 16;

export function OwnPanel({ panel: arranged, subject: found, width: whole, bodyRef }: OwnPanelPlace & { subject: Subject }): JSX.Element {
  // Without the definition on the panel there is nothing that covers it, and nothing to uncover it with.
  const subject = { ...found, covered: found.covered && (isIn(arranged, 'definition') || isIn(arranged.more, 'definition')) };
  const width = whole - 2 * GUTTER;
  const fitted = withLetters(panelFor(arranged, subject.kind), arranged.letters, width);
  const panel = saying(fitted, subject);
  const itself = useRef<HTMLDivElement>(null);
  const popup = useCallback(() => itself.current?.closest<HTMLElement>('.hl-popup') ?? null, []);
  useCardStaysWhileEdited(subject);
  useLayoutEffect(glide);
  const { pressInList } = useDragging(popup, { language: subject.lang, kind: subject.kind, panel: fitted, width });
  const letters = `own-panel own-letters-${panel.letters}`;
  const foot = footStart(panel);
  const rows = (some: Area['rows']) => <Rows rows={some} area="panel" subject={subject} letters={panel.letters} />;
  return (
    <PopupLayout
      head={null}
      corner={null}
      bodyRef={bodyRef}
      controls={
        <>
          {foot > 0 && <div class={`hl-popup-controls own-panel-rows ${letters}`}>{rows(panel.rows.slice(0, foot))}</div>}
          <div class={`hl-popup-controls word-panel-controls word-panel-controls-low ${letters}`}>
            <div class="word-panel-band own-panel-rows">{rows(panel.rows.slice(foot))}</div>
          </div>
          {isChangingPanel() && <EditPanel popup={popup} subject={subject} width={width} onPress={pressInList} />}
          <OverPage>
            <Dragging subject={subject} />
          </OverPage>
        </>
      }
    >
      <div ref={itself} class={`word-panel-low ${letters}`} style={{ '--panel-book-size': `${fontSize.value}px` }}>
        <Line line={panel.line} subject={subject} />
        {subject.offers}
        <ToRead panel={panel} subject={subject} />
      </div>
    </PopupLayout>
  );
}

/** On a laptop the bar with Undo and Done is added below everything else, and goes from there again: nothing above it moves. */
function useCardStaysWhileEdited({ onHold, onResize }: Subject): void {
  const isEdited = isChangingPanel();
  const was = useRef(isEdited);
  useLayoutEffect(() => {
    if (was.current === isEdited) return;
    was.current = isEdited;
    onHold(true);
    onResize();
  }, [isEdited]);
}

function Line({ line, subject }: { line: readonly Placed[]; subject: Subject }): JSX.Element {
  const written = (id: PartId) => line.some((one) => one.id === id && one.look === 'line');
  const draw = ({ id, look }: Placed) => {
    // Its button is gone once the definition is shown.
    const isWritten = !isButton(look) || (id === 'definition' && !subject.covered);
    return (
      <div key={id} class={ON_LINE} {...drawnAs(id, 'panel')}>
        {isWritten ? <Written id={id} on={written} subject={subject} /> : <PartButton id={id} look={look} area="panel" subject={subject} />}
      </div>
    );
  };
  return (
    <>
      <div class="word-panel-low-line">
        <LineRow word={subject.name} lang={subject.lang}>
          {line.filter(({ side }) => !side).map(draw)}
        </LineRow>
        {line.filter(({ side }) => side).map(draw)}
      </div>
      <div class={ON_LINE} {...drawnAs('wordParts', 'panel')}>
        {subject.underLine?.(written)}
      </div>
    </>
  );
}

const Written = ({ id, on, subject }: { id: PartId; on: (id: PartId) => boolean; subject: Subject }): JSX.Element | null => subject.onLine(id, on);

/** What has the answer in it waits with a covered definition, unless the reader has opened it. */
const HAS_THE_ANSWER: readonly PartId[] = ['sentence', 'definitions', 'examples', 'wordByWord'];

/** What is read under the line: what is always shown, then what a button has opened. */
function ToRead({ panel, subject }: { panel: Panel; subject: Subject }): JSX.Element | null {
  const opened = openedPart('panel');
  const always = panel.shown.filter((id) => !subject.covered || !HAS_THE_ANSWER.includes(id));
  const more = opened === 'more' ? panel.more : null;
  const extra = opened !== null && opened !== 'more' && lookIn(panel, opened) !== 'full' ? [opened] : [];
  const isEmpty = always.length + extra.length === 0 && !more;
  useEffect(subject.onResize, [isEmpty]);
  if (isEmpty) return null;
  const inFull = (area: AreaName) => (id: PartId) => <PartInFull key={id} id={id} area={area} subject={subject} asked={id === opened} />;
  return (
    <ScrollsInPanel onResize={subject.onResize}>
      {always.map(inFull('panel'))}
      {/* What a button has opened stands there for now only, and is no part to move. */}
      {extra.map((id) => (
        <PartInFull key={id} id={id} subject={subject} asked />
      ))}
      {more && (
        <div class="own-panel-more">
          {more.shown.map(inFull('more'))}
          {more.rows.length > 0 && (
            <div class="own-panel-rows">
              <Rows rows={more.rows} area="more" subject={subject} letters={panel.letters} />
            </div>
          )}
        </div>
      )}
    </ScrollsInPanel>
  );
}

interface RowsPlace {
  area: AreaName;
  subject: Subject;
  letters: LetterSize;
}

function Rows({ rows, ...place }: RowsPlace & { rows: Area['rows'] }): JSX.Element {
  // A right-to-left book reads on to the left, so its arrows change places.
  const rtl = reader.vertical?.value !== true && reader.rtl?.value === true;
  const opened = place.area === 'more' ? openedPart('more') : null;
  return (
    <>
      {rows.map((row) => (
        <div key={row.map(({ id }) => id).join()} class="own-panel-row-place">
          {/* Under More, what a button opens stands right above its row: the panel's other rows are below. */}
          {opened !== null && row.some(({ id }) => id === opened) && <PartInFull id={opened} subject={place.subject} asked />}
          <Row row={row} {...place} dir={rtl ? 'rtl' : undefined} />
        </div>
      ))}
    </>
  );
}

const SIDES = ['start', undefined, 'end'] as const;

/** Icons alone do not fill a row: they stand at its start, in its centre and at its end, as the reader has put them. */
function Row({ row, dir, ...place }: RowsPlace & { row: readonly Placed[]; dir: 'rtl' | undefined }): JSX.Element {
  const draw = (some: readonly Placed[]) => some.map((placed) => <InRow key={placed.id} placed={placed} {...place} />);
  if (isFullRow(row)) return <PartInFull id={row[0]!.id} {...place} />;
  if (!isLooseRow(row)) {
    return (
      <div class={row.some(({ id }) => id === 'next' || id === 'previous') ? 'own-panel-row panel-nav' : 'own-panel-row'} dir={dir}>
        {draw(row)}
      </div>
    );
  }
  return (
    <div class="own-panel-row own-panel-row-icons">
      {SIDES.map((side) => (
        <span key={side ?? 'centre'} class={`own-panel-side own-panel-side-${side ?? 'centre'}`}>
          {draw(row.filter((placed) => placed.side === side))}
        </span>
      ))}
    </div>
  );
}

function InRow({ placed, area, subject, letters }: RowsPlace & { placed: Placed }): JSX.Element {
  const { id, look } = placed;
  const isText = id === 'definition' && (look === 'line' || !subject.covered);
  return (
    <div {...drawnAs(id, area)} class={`own-panel-place own-panel-place-${id} own-panel-look-${look}${isText || isPlainButton(id) ? ' own-panel-place-plain' : ''}`} style={{ minWidth: `${widthInRow(placed, letters)}px` }}>
      {isText ? <PartInFull id={id} subject={subject} /> : isButton(look) && <PartButton id={id} look={look} area={area} subject={subject} />}
    </div>
  );
}
