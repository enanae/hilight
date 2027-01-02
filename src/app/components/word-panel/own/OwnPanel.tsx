/**
 * A word's or a phrase's low panel as the reader has put it together (Ane, 27 Dec 2026: "i prefer something like arrange the
 * panel yourself"): the line, what there is to read under it, and the rows of buttons. What a button opens comes above
 * every button, so that the panel grows upwards and the buttons stay under the finger.
 */
import type { JSX, Ref } from 'preact';
import { useCallback, useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { footStart, isFullRow, isIn, isLooseRow, lookIn, panelFor, rowsToRead, SIDES, type Area, type AreaName, type LetterSize, type Panel, type Placed } from '../../../../word-panel/panel';
import { withLetters } from '../../../../word-panel/moves';
import { widthInRow } from '../../../../word-panel/room';
import { isButton, type PartId } from '../../../../word-panel/parts';
import { reader } from '../../../book-reader';
import { isChangingPanel } from '../../../own-word-panel';
import { fontSize } from '../../../state';
import { OverPage } from '../../OverPage';
import { PopupLayout } from '../../PopupLayout';
import { isRightToLeft } from '../../../../languages/writing';
import { LineRow } from '../LowLine';
import { IgnoredLine } from '../PanelControls';
import { Dragging } from './Dragging';
import { EditPanel } from './EditPanel';
import { glide } from './moves-on-screen';
import { drawnAs, GUTTER, ON_LINE } from './on-panel';
import { isPlainButton, openedPart, pressPart } from './opened-part';
import { PartButton } from './PartButton';
import { PartInFull } from './PartInFull';
import { ScrollsInPanel } from './ScrollsInPanel';
import { saying, type Subject } from './subject';
import { useDragging } from './use-dragging';
import { usePressOnTop } from './use-press-on-top';

export interface OwnPanelPlace {
  /** As the reader has arranged it. */
  panel: Panel;
  /** How wide the panel is, in px, with the space along its edges. */
  width: number;
  bodyRef: Ref<HTMLDivElement>;
}

/** px at each side of `.word-panel-low`, which its outlines need. */
const LINE_PADDING = 8;
/** px between two buttons (--gap-buttons). */
const BUTTON_GAP = 8;

export function OwnPanel({ panel: arranged, subject, width: whole, bodyRef }: OwnPanelPlace & { subject: Subject }): JSX.Element {
  const width = whole - 2 * GUTTER;
  const fitted = withLetters(panelFor(arranged, subject.kind), arranged.letters, width);
  const panel = saying(fitted, subject);
  const itself = useRef<HTMLDivElement>(null);
  const popup = useCallback(() => itself.current?.closest<HTMLElement>('.hl-popup') ?? null, []);
  useCardStaysWhileEdited(subject);
  useLayoutEffect(glide);
  const { pressInList } = useDragging(popup, { language: subject.lang, kind: subject.kind, panel: fitted, width });
  const pressMore = hasAnything(panel.more) ? () => pressPart('panel', 'more', subject) : () => {};
  usePressOnTop(popup, pressMore);
  const letters = `own-panel own-letters-${panel.letters}`;
  const foot = footStart(panel);
  const read = rowsToRead(panel);
  const bookSize = { '--panel-book-size': `${fontSize.value}px` };
  const rows = (some: Area['rows']) => <Rows rows={some} area="panel" subject={subject} letters={panel.letters} />;
  return (
    <PopupLayout
      head={null}
      corner={null}
      bodyRef={bodyRef}
      controls={
        <>
          {foot > read && <div class={`hl-popup-controls own-panel-rows ${letters}`} style={bookSize}>{rows(panel.rows.slice(read, foot))}</div>}
          <div class={`hl-popup-controls word-panel-controls word-panel-controls-low ${letters}`}>
            <div class="word-panel-band own-panel-rows">
              {subject.kind === 'word' && <IgnoredLine />}
              {rows(panel.rows.slice(foot))}
            </div>
          </div>
          {isChangingPanel() && <EditPanel popup={popup} subject={subject} width={width} onPress={pressInList} />}
          <OverPage>
            <Dragging subject={subject} />
          </OverPage>
        </>
      }
    >
      <div ref={itself} class={`word-panel-low ${letters}`} style={bookSize}>
        <Line line={panel.line} subject={subject} />
        {hasAnything(panel.more) && !isIn(panel, 'more') && !isChangingPanel() && <MoreByKey name={subject.face('more').name} onPress={pressMore} />}
        {subject.offers}
        <ToRead panel={panel} subject={subject} rows={read > 0 ? rows(panel.rows.slice(0, read)) : null} />
      </div>
    </PopupLayout>
  );
}

const hasAnything = ({ shown, rows }: Area): boolean => shown.length + rows.length > 0;

/** With no button for More on the panel, a press on its top still opens More. This is that press for a keyboard and a screen reader. */
function MoreByKey({ name, onPress }: { name: string; onPress(): void }): JSX.Element {
  return <button type="button" class="own-more-by-key" aria-label={name} aria-expanded={openedPart('panel') === 'more'} onClick={onPress} />;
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

/** The definition's button is gone once the definition is shown. While the panel is edited everything looks as it is arranged, as its settings say. */
const isAnswered = (id: PartId, { covered }: Subject): boolean => id === 'definition' && !covered && !isChangingPanel();

/** Where something stands on the word's line. */
type Beside = 'word' | 'definition' | 'corner' | 'under';

function besideOf({ id, look, side }: Placed, subject: Subject): Beside {
  if (side === 'under') return 'under';
  if (id === 'definition' && (!isButton(look) || isAnswered(id, subject))) return 'definition';
  return side === 'end' ? 'corner' : 'word';
}

/**
 * What stands beside the word, its definition, what is in the corner and what is under the word, all where the reader has put
 * them (Ane, 30 Dec 2026: "the dictionary form should go where the user places it"). Only the definition gives way: where
 * it does not fit beside the word it goes below, and moves nothing else.
 */
function Line({ line, subject }: { line: readonly Placed[]; subject: Subject }): JSX.Element {
  const written = (id: PartId) => line.some((one) => one.id === id && one.look === 'line');
  const itself = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => putDefinition(itself.current!));
  const draw = (where: Beside) =>
    line
      .filter((one) => besideOf(one, subject) === where && !(one.id === 'wordParts' && one.look === 'line'))
      .map(({ id, look }) => (
        <div key={id} class={ON_LINE} {...drawnAs(id, 'panel')}>
          {isButton(look) && !isAnswered(id, subject) ? <PartButton id={id} look={look} area="panel" subject={subject} /> : subject.onLine(id, written)}
        </div>
      ));
  const dir = isRightToLeft(subject.lang) ? 'rtl' : undefined;
  return (
    <>
      <div ref={itself} class={`word-panel-low-line own-line${dir ? ' own-line-rtl' : ''}`}>
        <LineRow word={subject.name} lang={subject.lang}>
          {draw('word')}
        </LineRow>
        {/* Drawn anew for each word, as the row is: see LineRow. */}
        <div key={subject.name} class="own-definition" dir={dir}>
          {draw('definition')}
        </div>
        <div class="own-corner">{draw('corner')}</div>
        <div class="own-under-word" dir={dir}>
          {draw('under')}
        </div>
      </div>
      <div class={ON_LINE} {...drawnAs('wordParts', 'panel')}>
        {subject.underLine?.(written)}
      </div>
    </>
  );
}

/**
 * The definition stands beside the word where all of it fits there on one line. Otherwise it is below everything that
 * belongs to the word, and as wide as the panel, also under the buttons in the corner. Listen then stays beside the word when
 * the buttons in the corner have room there too: the texts in the corner go to the line below, not Listen (Ane, 30 Dec: it
 * was alone under "relacionadas").
 */
function putDefinition(line: HTMLElement): void {
  line.dataset.definition = 'measured';
  const room = line.parentElement!.clientWidth - 2 * LINE_PADDING;
  const fits = line.offsetWidth <= room;
  const [row, corner] = [line.querySelector<HTMLElement>('.word-panel-low-row')!, line.querySelector<HTMLElement>('.own-corner')!];
  const buttons = [...corner.querySelectorAll('button')].reduce((sum, { offsetWidth }) => sum + offsetWidth + BUTTON_GAP, 0);
  // With no button there, the texts have no line below to go to.
  line.toggleAttribute('data-word-whole', !fits && row.offsetWidth + (buttons || corner.offsetWidth) <= room);
  line.dataset.definition = fits ? 'beside' : 'below';
}

/** What is read under the line: what is always shown, `rows` with texts among them, then what a button has opened. */
function ToRead({ panel, subject, rows }: { panel: Panel; subject: Subject; rows: JSX.Element | null }): JSX.Element | null {
  const opened = openedPart('panel');
  const more = opened === 'more' ? panel.more : null;
  const extra = opened !== null && opened !== 'more' && lookIn(panel, opened) !== 'full' ? [opened] : [];
  const isEmpty = panel.shown.length + extra.length === 0 && !rows && !more;
  useEffect(subject.onResize, [isEmpty]);
  if (isEmpty) return null;
  const inFull = (area: AreaName) => (id: PartId) => <PartInFull key={id} id={id} area={area} subject={subject} asked={id === opened} />;
  return (
    <ScrollsInPanel word={subject.name} opened={opened} underMore={openedPart('more')} onResize={subject.onResize}>
      {panel.shown.map(inFull('panel'))}
      {rows && <div class="own-panel-rows">{rows}</div>}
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
  const isText = look === 'line' || isAnswered(id, subject);
  return (
    <div {...drawnAs(id, area)} class={`own-panel-place own-panel-place-${id} own-panel-look-${look}${isText || isPlainButton(id) ? ' own-panel-place-plain' : ''}`} style={{ minWidth: `${widthInRow(placed, letters)}px` }}>
      {isText ? <PartInFull id={id} subject={subject} /> : isButton(look) && <PartButton id={id} look={look} area={area} subject={subject} />}
    </div>
  );
}
