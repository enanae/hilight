import { formatCount } from '../../format';
import { FrameSlot } from '../frame/FrameSlot';
import { Icon } from '../Icon';
import { PickOne } from '../PickOne';

type Kind = 'words' | 'phrases';

const KINDS = [
  { value: 'words', label: 'Words' },
  { value: 'phrases', label: 'Phrases' },
] as const;

/** Words | Phrases on a phone: before Close in the last row, in the thumb's reach (Ane, 29 Dec). */
export function KindBesideClose({ kind, onPick }: { kind: Kind; onPick: (kind: Kind) => void }) {
  return (
    <FrameSlot name="last-start">
      <PickOne label="Show" class="vt-kind" value={kind} onChange={onPick} options={KINDS} />
    </FrameSlot>
  );
}

/** Words / Phrases, beside Vocabulary's title. */
export function KindRow({ kind, covered, onPick }: { kind: Kind; covered: boolean; onPick: (kind: Kind) => void }) {
  return (
    <div class="place-tabs place-tabs-sideways vt-kind" role="group" aria-label="Show" inert={covered}>
      {KINDS.map(({ value, label }) => (
        <button key={value} type="button" class="place-tab" aria-pressed={kind === value} onClick={() => kind !== value && onPick(value)}>
          <Icon name={value === 'words' ? 'tab-word' : 'tab-phrase'} size={22} />
          {/* The bold width is kept for both, so that the other button does not move when one is picked (design rule 2). */}
          <span class="vt-kind-label" data-label={label}>
            {label}
          </span>
        </button>
      ))}
    </div>
  );
}

/** While choosing several words (VT8): how many are chosen, Select all (not while reviewing them) and Cancel. */
export function ChooseBar({ count, reviewing, covered, onSelectAll, onCancel }: { count: number; reviewing: boolean; covered: boolean; onSelectAll: () => void; onCancel: () => void }) {
  return (
    <div class="vt-top vt-bar vt-choose-bar" inert={covered || reviewing}>
      <p class="vt-chosen-count" aria-live="polite">
        <b>{reviewing ? `${formatCount(count)} ${count === 1 ? 'word' : 'words'} selected` : `${formatCount(count)} selected`}</b>
      </p>
      {!reviewing && (
        <button type="button" class="btn btn-secondary btn-small" onClick={onSelectAll}>
          Select all
        </button>
      )}
      <button type="button" class="btn btn-secondary btn-small" onClick={onCancel}>
        Cancel
      </button>
    </div>
  );
}

