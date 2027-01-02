/**
 * Vocabulary's bottom bar: the levels to filter by, on a phone the search above them. While words are being chosen, it
 * holds the button that gives them a level.
 */
import type { ComponentChildren, JSX, RefObject } from 'preact';
import type { LevelConfig } from '../../../levels/config';
import type { Level } from '../../../types';
import { ReasonLine } from '../ReasonLine';
import { ignoredCount } from './IgnoredWords';
import { LevelFilter } from './LevelFilter';
import { ListFilter } from './ListFilter';
import type { Choosing } from './use-choosing';
import { useFoldingBars } from './use-folding-bars';
import { KindBesideClose } from './TopBars';
import type { ListChoices } from './use-list-choices';

interface Props {
  config: LevelConfig;
  lang: string;
  bookMode: boolean;
  choices: ListChoices;
  choosing: Choosing;
  counts: ReadonlyMap<Level, number>;
  /** A page or a review lies over the list. */
  covered: boolean;
  /** The search, where it sits by the thumb; null where it stands at the top. */
  thumbBar: ComponentChildren | null;
  /** The list that the search folds away with as it scrolls down; null where it stays in sight, also while a search is typed. */
  foldsWith: RefObject<HTMLElement | null> | null;
  /** Changes what is listed, from its first page. */
  refilter(change: () => void): void;
}

export function PanelBottom(props: Props): JSX.Element {
  return (
    <div class="vt-bottom vt-bar" inert={props.covered}>
      {props.choosing.chosen ? <GiveLevel choosing={props.choosing} chosen={props.choosing.chosen} /> : <Filters {...props} />}
    </div>
  );
}

function GiveLevel({ choosing, chosen }: { choosing: Choosing; chosen: ReadonlySet<string> }): JSX.Element {
  return (
    <>
      <ReasonLine reason={chosen.size === 0 ? 'Tick words in the list first' : null} />
      <button type="button" class="btn btn-primary vt-give-level" disabled={chosen.size === 0} onClick={() => choosing.setReviewing(true)}>
        Give them a level…
      </button>
    </>
  );
}

function Filters({ config, lang, bookMode, choices, counts, covered, thumbBar, foldsWith, refilter }: Props): JSX.Element {
  // Known here alone: a list of thousands of rows is not drawn again each time the finger turns (Ane, 31 Dec: it was empty for a second).
  const folded = useFoldingBars(foldsWith);
  const { kind, setKind, showingPhrases, showingIgnored, showIgnored, order, filter, setFilter, readerLists, shownList, setListShown, setListEdit } = choices;
  const ignored = showingPhrases ? 0 : ignoredCount(lang);
  const showList = (id: string | null) =>
    refilter(() => {
      if (showingIgnored) setFilter('all');
      setListShown(id);
      setListEdit(null);
    });
  return (
    <>
      {thumbBar && !covered && <KindBesideClose kind={kind} onPick={(value) => refilter(() => setKind(value))} />}
      {thumbBar && (
        <div class={folded ? 'vt-thumb-bars vt-thumb-bars-folded' : 'vt-thumb-bars'} inert={folded}>
          <div class="vt-thumb-bars-inner">{thumbBar}</div>
        </div>
      )}
      <LevelFilter
        config={config}
        what={showingPhrases ? 'phrases' : 'words'}
        counts={counts}
        inBook={bookMode && !showingPhrases}
        filter={filter}
        onFilter={(value) => refilter(() => setFilter(value))}
        knownLeftOut={!showingPhrases && order === 'frequent'}
        ignored={ignored > 0 || showingIgnored ? { count: ignored, shown: showingIgnored, onShow: () => refilter(showIgnored) } : undefined}
        lists={showingPhrases ? undefined : <ListFilter lists={readerLists} shown={shownList?.id ?? null} onShow={showList} />}
      />
    </>
  );
}
