/**
 * The word panel's bottom band (story R5), the same height and place for every
 * word: from the bottom up, the arrows with Close between them, the level
 * buttons, and the four tabs. A name or a grammar word has no level: its
 * level row keeps its room, empty, so that nothing under the thumb moves.
 */
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { UNKNOWN, type Level } from '../../../types';
import { vocabulary } from '../../../vocab/vocabulary';
import { closePopup } from '../../../phrases/selection';
import { panelStepBack, wordTab, type WordTab } from '../../panel-state';
import { language } from '../../state';
import { levelHere } from '../../context-word';
import { markWith, moveAfterMark, stepWord, toggleName, wordAStepReaches } from '../../word-mode';
import { Icon } from '../Icon';
import { TAB_ICONS, TabFace, tabKeyTarget } from '../PlaceTabs';
import { reader } from '../../actions';
import { IgnoreButton, LevelBand, type BandIgnore } from './LevelBand';
import { asSheet } from '../popup-place';
import { readingHand } from '../../word-sheet';

/** The names of a word's tab slots after the first (Here or Recall); Fix is a word's only (story FX1). */
const WORD_TABS = ['Define', 'Forms', 'Note', 'Fix'] as const;
const SLOTS: WordTab[] = ['here', 'meanings', 'forms', 'note', 'fix'];

/**
 * Whether a word's panel has a Forms tab: not in Chinese, whose words do not change form (vertical round, 8 Dec:
 * readers of Chinese had no use for it).
 */
export function hasForms(lang: string): boolean {
  return !/^zh\b/.test(lang);
}

/** A word's bottom band. `low`: the low sheet's (story LP1), without the tabs. */
export function PanelControls({ word, marks, noLevel = null, onStopIgnoring = null, firstTab, low = false, page = null, onBackToBook, step }: { word: string; marks: boolean; noLevel?: string | null; onStopIgnoring?: (() => void) | null; firstTab: string; low?: boolean; page?: PageTabs | null; onBackToBook?: (() => void) | undefined; step?: PanelStep | null | undefined }) {
  const [, redraw] = useState(0);
  useEffect(() => vocabulary.subscribe(() => redraw((n) => n + 1)), []);
  const level = levelHere(language.value, word);
  const pageTabs = page ? pageTabsOf(page, firstTab, hasForms(language.value)) : null;
  return (
    <PanelBand
      tabs={low ? null : pageTabs ? pageTabs.map(([, name]) => name) : hasForms(language.value) ? [firstTab, ...WORD_TABS] : [firstTab, ...WORD_TABS.filter((name) => name !== 'Forms')]}
      slots={pageTabs ? pageTabs.map(([slot]) => slot) : hasForms(language.value) ? undefined : SLOTS.filter((slot) => slot !== 'forms')}
      level={level}
      marks={marks}
      noLevel={noLevel}
      onStopIgnoring={onStopIgnoring}
      label="Word level"
      ignore={WORD_IGNORE}
      // Unknown puts a word back as it was, a correction: the panel stays on it. Pressed on a word that is already
      // Unknown it changes nothing, so it moves on as every other level does: the level a word has, pressed again, keeps
      // it and goes to the next word (ergonomics round, 9 Dec: the level row is where the thumb already is).
      onChoose={(chosen) => markWith(chosen, moveAfterMark.value && (chosen !== UNKNOWN || level === UNKNOWN), 'button')}
      onBackToBook={onBackToBook}
      step={step}
    />
  );
}

/** A step of its own in the panel (Fix from the low word panel): the way back, named on the button and to a screen reader. */
export interface PanelStep {
  label: string;
  name: string;
  onBack(): void;
}

/** Which tabs the Vocabulary word page that grew from the low word panel has besides its own (WP7). */
export interface PageTabs {
  family: boolean;
  history: boolean;
}

/**
 * The tabs of the page that grew from the low word panel (WP7): Context, Define and Forms (Forms not in Chinese), what
 * a reader uses while reading (word panel tabs round, 9 Dec: of 17 readers, 17 wanted Context and Define as tabs, 13
 * Forms, 6 Family, 3 Note, 2 History). Fix and Note are not tabs there: the low panel's Fix button and Context's "Add a
 * note" open them, and a word's parts open its family (FamilyPointer); History is on the word's Vocabulary page.
 */
function pageTabsOf(_page: PageTabs, firstTab: string, forms: boolean): [WordTab, string][] {
  return [['here', firstTab], ['meanings', 'Define'], ...(forms ? [['forms', 'Forms'] as [WordTab, string]] : [])];
}

/** A word's Ignore, beside its levels (R18 Q7): the I key does the same. */
const WORD_IGNORE: BandIgnore = { onIgnore: toggleName };

/**
 * The bottom band of a word's or a phrase's panel (stories R5 and R12): the four tabs, the level buttons (none
 * pressed for a phrase not saved yet), and ‹ Close ›. `before` stands above the tabs (a phrase's tip).
 */
export function PanelBand(props: {
  /** Null for none (the low sheet). */
  tabs: readonly string[] | null;
  level: Level | null;
  marks: boolean;
  /** Said in the level row's place when the word takes no level (a name, a grammar word). */
  noLevel?: string | null;
  /** For a word the reader ignored: Stop ignoring, beside the line that says so (it was on the Fix list until 10 Dec). */
  onStopIgnoring?: (() => void) | null;
  label: string;
  onChoose(level: Level): void;
  before?: ComponentChildren;
  ignore?: BandIgnore;
  /** The slot of each tab, where it is not the usual order (a Chinese word has no Forms). */
  slots?: readonly WordTab[] | undefined;
  /** On the page a phone's low word panel grew into (WP7): Back to the book in Close's place. */
  onBackToBook?: (() => void) | undefined;
  /**
   * A step of its own (Fix opened from the low word panel): no tabs and no levels, which belong to the word's page,
   * and "‹ Back" with Close in the last row (Ane, 10 Dec).
   */
  step?: PanelStep | null | undefined;
}) {
  const { level, marks, noLevel, onStopIgnoring, label, onChoose, before, ignore, slots, onBackToBook, step } = props;
  const stepping = step !== null && step !== undefined;
  const tabs = stepping ? null : props.tabs;
  // On a phone's sheet Ignore stands beside Next word, in the place the row keeps free across from ‹ (Ane, 9 Dec): the
  // level row then holds the levels only. Not one step in (Fix), whose row has no room for it, nor in vertical text,
  // whose step buttons name their words.
  const ignoreBeside = ignore !== undefined && asSheet() && !panelStepBack.value && !stepping && reader.vertical?.value !== true;
  return (
    <div class={tabs || stepping ? 'hl-popup-controls word-panel-controls' : 'hl-popup-controls word-panel-controls word-panel-controls-low'}>
      {before}
      {tabs && <PanelTabs names={tabs} slots={slots} />}
      <div class="word-panel-band">
        {!stepping && (
          <div class={marks ? 'word-panel-levels' : 'word-panel-levels word-panel-levels-none'}>
            {/* Out of reach while the word takes no level; the line in their place (and its Stop ignoring) is not. */}
            <div inert={!marks}>
              <LevelBand current={level} label={label} onChoose={onChoose} ignore={ignoreBeside ? undefined : ignore} />
            </div>
            {!marks && noLevel && (
              <p class="word-panel-no-level">
                {noLevel}
                {onStopIgnoring && (
                  <button type="button" class="panel-button word-panel-stop-ignoring" aria-keyshortcuts="I" onClick={onStopIgnoring}>
                    Stop ignoring
                  </button>
                )}
              </p>
            )}
          </div>
        )}
        {/* The level row names the chosen level on its own line (LevelBand), which took the place of the key line
            (Unknown: new · Learning: practising · ...) when the row became colour samples (Ane, 6 Dec, Row 3). */}
        <PanelNav onBackToBook={onBackToBook} ignore={ignoreBeside ? { ...ignore, disabled: !marks } : undefined} step={step} />
      </div>
    </div>
  );
}

/**
 * The tabs; each slot keeps its place whatever its name (Here or Recall; a word's Forms is a phrase's Also seen). A
 * phrase has no Fix slot: with Fix picked, its Here is shown and pressed.
 * Real tabs (story CS22): one Tab stop, the arrow keys move between them, Home and End go to the ends.
 */
function PanelTabs({ names, slots: given }: { names: readonly string[]; slots?: readonly WordTab[] | undefined }) {
  const slots = given ?? SLOTS.slice(0, names.length);
  // Fix opened from the low word panel's row is not a tab of the page (WP7): then no tab is pressed.
  // Fix, a note or a family opened from the page, which has no tab for them: then no tab is pressed.
  const current = slots.includes(wordTab.value) ? wordTab.value : ['fix', 'note', 'family'].includes(wordTab.value) ? null : 'here';
  const onKeyDown = (event: KeyboardEvent) => {
    // The note box is above the tabs: Enter or Tab on the Note tab goes into it, where typing is written (story RT7).
    if (current === 'note' && ((event.key === 'Tab' && !event.shiftKey) || event.key === 'Enter') && focusNoteField(event.currentTarget as HTMLElement)) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    const at = current === null ? 0 : slots.indexOf(current);
    const next = tabKeyTarget(event.key, at, slots.length);
    if (next === null) return;
    // The panel's own keys (arrows step through words) do not see it.
    event.preventDefault();
    event.stopPropagation();
    wordTab.value = slots[next] ?? current ?? 'here';
    const list = event.currentTarget as HTMLElement;
    list.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus();
  };
  return (
    <div class="place-tabs word-panel-tabs" role="tablist" aria-label="Show" onKeyDown={onKeyDown}>
      {slots.map((slot, i) => (
        <button key={slot} type="button" role="tab" class="place-tab" aria-selected={slot === current} tabIndex={slot === (current ?? slots[0]) ? 0 : -1} data-label={names[i]} onClick={() => (wordTab.value = slot)}>
          <TabFace icon={TAB_ICONS[names[i] ?? ''] ?? 'tab-context'} label={names[i] ?? ''} />
        </button>
      ))}
    </div>
  );
}

/** Focus the note box of the panel the tabs are in; false when it has none. */
function focusNoteField(tabs: HTMLElement): boolean {
  const field = tabs.closest('.hl-popup')?.querySelector<HTMLTextAreaElement>('.note-tab-field');
  field?.focus({ preventScroll: true });
  return field !== null && field !== undefined;
}

/**
 * ‹ Close ›: the previous and next marked word, each with its key, and Close between them (on a phone's sheet: ‹ and a wide
 * Next word in one row, Close under them; ergonomics round, 9 Dec). In vertical text the next
 * word is down the column (story VR3): "˄ 朝 | Close | 毎日 ˅", each button naming the word it goes to.
 */
export function PanelNav({ onBackToBook, ignore, step: own }: { onBackToBook?: (() => void) | undefined; ignore?: (BandIgnore & { disabled: boolean }) | undefined; step?: PanelStep | null | undefined } = {}) {
  const vertical = reader.vertical?.value === true;
  // A Fix tool's step, inside the panel's own step (Fix from the low panel): the tool's way back comes first.
  const step = panelStepBack.value ?? own ?? null;
  // One step in (a Fix tool): "‹ Fix", narrower, and Close, in the same row (round E, CF3).
  if (step) {
    return (
      <div class="hl-popup-moves panel-nav panel-nav-step" role="group" aria-label="Back or close">
        <button type="button" class="panel-nav-back" aria-label={step.name} onClick={step.onBack}>
          <Icon name="chevron-left" size={18} />
          {step.label}
        </button>
        <button type="button" class="panel-nav-close" onClick={closePopup}>
          Close
        </button>
      </div>
    );
  }
  // A right-to-left book reads on to the left, as its ← key, its swipes and its "← Next chapter" do: the row is mirrored,
  // Next word on the left pointing left (motion.css point 3: the next comes from the end of the line).
  const rtl = !vertical && reader.rtl?.value === true;
  // The phone's sheet leaves the keys out: they never show on a touch screen, and they would join the buttons' names.
  const keys = !asSheet();
  const back = (
    <button type="button" class="hl-popup-move panel-nav-arrow panel-nav-prev" aria-label="Previous word" title="Previous word (P)" aria-keyshortcuts="P" onClick={() => stepWord(-1)}>
      <Icon name={vertical ? 'chevron-up' : rtl ? 'chevron-right' : 'chevron-left'} size={20} />
      {vertical && <StepWord dir={-1} />}
      {/* Its key, where a keyboard is likely (key chips hide on touch screens): readers with a mouse did not know
          N and P stepped, which only Help listed (ergonomics round, 9 Dec). */}
      {keys && (
        <kbd class="key-chip panel-nav-key" aria-hidden="true">
          P
        </kbd>
      )}
    </button>
  );
  const next = <NextWordButton onNext={() => stepWord(1)} keys={keys} rtl={rtl} reaches={vertical ? <StepWord dir={1} /> : undefined} />;
  // The page a low word panel grew into (WP7, WP9) has Back to the book in Close's place: it shrinks back to the low
  // panel on the same word, and the thumb finds it without moving. Since the ergonomics round (9 Dec) the page keeps
  // ‹ and Next word above it too, so that the levels and that bottom button stand where they do in the low panel.
  const close = onBackToBook ? (
    <button type="button" class="panel-nav-close panel-nav-to-book" onClick={onBackToBook}>
      Back to the book
    </button>
  ) : (
    <button type="button" class="panel-nav-close" onClick={closePopup}>
      Close
    </button>
  );
  // On a phone's sheet the row stands in two (ergonomics round, 9 Dec): Next word wide in the middle, where a right or a
  // left thumb sweeps without bending, ‹ at the end away from the holding thumb, and Close under them. Held in the left
  // hand, ‹ moves to the right end (story LP7). A laptop's card keeps ‹ Close › in one row (reading-screen.css).
  const classes = ['hl-popup-moves', 'panel-nav', 'panel-nav-words', vertical && 'panel-nav-vertical', readingHand.value === 'left' && 'panel-nav-left-hand'].filter(Boolean).join(' ');
  return (
    <div class={classes} role="group" aria-label="Step through words" dir={rtl ? 'rtl' : undefined}>
      {back}
      {next}
      {ignore && <IgnoreButton ignore={ignore} keys={false} disabled={ignore.disabled} class="panel-nav-ignore" />}
      {close}
    </div>
  );
}

/**
 * Next word, as the word panel draws it: on a phone's sheet a wide button named "Next word" with its arrow, in the
 * middle of its row (.panel-nav-words); on a laptop's card the › arrow with its key, N. Give levels in Sort uses the
 * same button for its next word (Ane, 10 Dec: "same as in the word panel"). `reaches`: in vertical text, the word it
 * goes to, in place of the name, with the arrow pointing down; `dataKey`: the key a screen's own key handler presses it
 * for.
 */
export function NextWordButton({ onNext, keys, rtl = false, reaches, dataKey }: { onNext(): void; keys: boolean; rtl?: boolean; reaches?: JSX.Element | undefined; dataKey?: string }) {
  return (
    <button type="button" class="hl-popup-move panel-nav-arrow panel-nav-next" aria-label="Next word" title="Next word (N)" aria-keyshortcuts="N" data-key={dataKey} onClick={onNext}>
      {keys && (
        <kbd class="key-chip panel-nav-key" aria-hidden="true">
          N
        </kbd>
      )}
      {reaches ?? (
        <span class="panel-nav-next-label" aria-hidden="true">
          Next word
        </span>
      )}
      <Icon name={reaches ? 'chevron-down' : rtl ? 'chevron-left' : 'chevron-right'} size={20} />
    </button>
  );
}

/** The word a step button goes to, in the book's face, so that the arrow reads as "this word", not "lower the panel" (VR3). */
function StepWord({ dir }: { dir: 1 | -1 }) {
  const word = wordAStepReaches(dir);
  return word ? (
    <span class="panel-nav-word book-lang" lang={language.value} aria-hidden="true">
      {word}
    </span>
  ) : null;
}
