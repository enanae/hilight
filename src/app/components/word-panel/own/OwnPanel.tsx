/**
 * A word's low panel as the reader has put it together (Ane, 27 Dec 2026: "i prefer something like arrange the panel
 * yourself"): the word's line, what there is to read under it, and the rows of buttons. What a button opens comes above
 * every button, so that the panel grows upwards and the buttons stay under the finger.
 */
import type { ComponentChildren, JSX, Ref } from 'preact';
import { useEffect } from 'preact/hooks';
import { footStart, isFullRow, isIn, isLooseRow, lookIn, panelFor, type Area, type AreaName, type LetterSize, type Panel, type Placed } from '../../../../word-panel/panel';
import { withLetters } from '../../../../word-panel/moves';
import { widthInRow } from '../../../../word-panel/room';
import { isButton, type PartId } from '../../../../word-panel/parts';
import { reader } from '../../../book-reader';
import { fontSize } from '../../../state';
import { PopupLayout } from '../../PopupLayout';
import { DefinitionOnLine, FormFacts, LateOffers, LineRow, NameButton, onItsLine, showsForm, showsParts, WordOnLine } from '../LowLine';
import { WordPartsLine } from '../WordPartsLine';
import { openedPart } from './opened-part';
import { PartButton } from './PartButton';
import { PartInFull, TimesOfWord } from './PartInFull';
import { ScrollsInPanel } from './ScrollsInPanel';
import { saying, type WordHere } from './word-here';

interface OwnPanelProps {
  /** As the reader has arranged it. */
  panel: Panel;
  here: WordHere;
  /** How wide the panel is, in px, with the space along its edges. */
  width: number;
  bodyRef: Ref<HTMLDivElement>;
  /** What stands under the panel's foot. */
  children?: ComponentChildren;
}

/** px along each side of the panel: --panel-gutter. */
const GUTTER = 16;

export function OwnPanel({ panel: arranged, here: found, width, bodyRef, children }: OwnPanelProps): JSX.Element {
  // Without the definition on the panel there is nothing that covers it, and nothing to uncover it with.
  const here = { ...found, shown: { ...found.shown, covered: found.shown.covered && (isIn(arranged, 'definition') || isIn(arranged.more, 'definition')) } };
  const { shown } = here;
  const panel = saying(withLetters(panelFor(arranged, 'word'), arranged.letters, width - 2 * GUTTER), shown);
  const letters = `own-panel own-letters-${panel.letters}`;
  const foot = footStart(panel);
  const rows = (some: Area['rows']) => <Rows rows={some} area="panel" here={here} letters={panel.letters} />;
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
          {children}
        </>
      }
    >
      <div class={`word-panel-low ${letters}`} style={{ '--panel-book-size': `${fontSize.value}px` }}>
        <WordLine line={panel.line} here={here} />
        {shown.name?.kind === 'run' && <NameButton name={shown.name} />}
        <LateOffers shown={shown} />
        <ToRead panel={panel} here={here} />
      </div>
    </PopupLayout>
  );
}

/** What is written under the word and not beside it. */
const UNDER_THE_WORD: readonly PartId[] = ['wordParts'];

function WordLine({ line, here }: { line: readonly Placed[]; here: WordHere }): JSX.Element {
  const { shown } = here;
  const { word, lang } = shown;
  const has = (id: PartId) => line.some((one) => one.id === id && one.look === 'line');
  const draw = (placed: Placed) => <OnLine key={placed.id} placed={placed} here={here} article={has('article')} />;
  return (
    <>
      <div class="word-panel-low-line">
        <LineRow word={word} lang={lang}>
          {line.filter(({ id, side }) => !side && !UNDER_THE_WORD.includes(id)).map(draw)}
        </LineRow>
        {line.filter(({ side }) => side).map(draw)}
      </div>
      {has('wordParts') && showsParts(shown) && <WordPartsLine parts={shown.parts!} lang={lang} />}
    </>
  );
}

function OnLine({ placed: { id, look }, here, article }: { placed: Placed; here: WordHere; article: boolean }): JSX.Element | null {
  const { shown } = here;
  // Its button is gone once the definition is shown.
  if (id === 'definition') return look === 'line' || !shown.covered ? <DefinitionOnLine shown={shown} /> : <PartButton id={id} look={isButton(look) ? look : 'name'} area="panel" here={here} />;
  if (isButton(look)) return <PartButton id={id} look={look} area="panel" here={here} />;
  if (id === 'word') return <WordOnLine shown={shown} article={article} />;
  if (onItsLine(shown).run !== null) return null;
  if (id === 'dictionaryForm') return <FormFacts facts={article ? shown.facts : { ...shown.facts, article: null }} lang={shown.lang} showsBase={showsForm(shown)} />;
  return id === 'times' ? <TimesOfWord /> : null;
}

/** What has the answer in it waits with a covered definition, unless the reader has opened it. */
const HAS_THE_ANSWER: readonly PartId[] = ['sentence', 'definitions'];

/** What is read under the word: what is shown for every word, then what a button has opened. */
function ToRead({ panel, here }: { panel: Panel; here: WordHere }): JSX.Element | null {
  const { covered, actions, senses } = here.shown;
  const opened = openedPart('panel');
  const always = panel.shown.filter((id) => !covered || !HAS_THE_ANSWER.includes(id));
  const more = opened === 'more' ? panel.more : null;
  const extra = opened !== null && opened !== 'more' && lookIn(panel, opened) !== 'full' ? [opened] : [];
  const read = [...always, ...extra, ...(more?.shown ?? [])];
  useEffect(() => actions?.onResize(), [read.join(), opened, openedPart('more'), senses?.length]);
  if (read.length === 0 && !more) return null;
  return (
    <ScrollsInPanel>
      {read.map((id) => (
        <PartInFull key={id} id={id} here={here} asked={id === opened} />
      ))}
      {more && more.rows.length > 0 && (
        <div class="own-panel-more own-panel-rows">
          <Rows rows={more.rows} area="more" here={here} letters={panel.letters} />
        </div>
      )}
    </ScrollsInPanel>
  );
}

interface RowsPlace {
  area: AreaName;
  here: WordHere;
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
          {opened !== null && row.some(({ id }) => id === opened) && <PartInFull id={opened} here={place.here} asked />}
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
  if (isFullRow(row)) return <PartInFull id={row[0]!.id} here={place.here} />;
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

function InRow({ placed, area, here, letters }: RowsPlace & { placed: Placed }): JSX.Element {
  const { id, look } = placed;
  const isText = id === 'definition' && (look === 'line' || !here.shown.covered);
  return (
    <div class={`own-panel-place own-panel-place-${id} own-panel-look-${look}`} style={{ minWidth: `${widthInRow(placed, letters)}px` }}>
      {isText ? <PartInFull id={id} here={here} /> : isButton(look) && <PartButton id={id} look={look} area={area} here={here} />}
    </div>
  );
}
