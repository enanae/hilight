/** How much room there is on a word panel, and what fits. A panel's width is in px, without the space along its edges. */
import { isButton, part, type ButtonLook, type PartId } from './parts';
import type { Area, LetterSize, Placed } from './panel';

/** px between two buttons. */
const GAP = 8;
/** How much wider a name gets with the size of the letters. */
const GROWTH: Record<LetterSize, number> = { 0: 1, 1: 1, 2: 1.1, 3: 1.18 };
/** px. The definition can be written on two lines or more, so other things can stand beside it. */
const DEFINITION = 110;
/** px. The word keeps this much of its own line. */
const WORD = 158;
/** px. An icon on the word's line is smaller than in a row; these have more in them. */
const ICON_ON_LINE = 36;
const WIDE_ICON_ON_LINE: Partial<Record<PartId, number>> = { vocabulary: 55, times: 52, phraseTimes: 52 };

/** The least width of this in a row. What is shown in full, or written out with the word, never shares a row; the definition does. */
export function widthInRow({ id, look }: Placed, letters: LetterSize): number {
  if (!isButton(look)) return id === 'definition' && look === 'line' ? DEFINITION * GROWTH[letters] : Infinity;
  const { buttons, wideIcon } = part(id);
  return (buttons[look] ?? Infinity) * (look === 'icon' && !wideIcon ? 1 : GROWTH[letters]);
}

const widthOnLine = (placed: Placed, letters: LetterSize): number => (placed.look === 'icon' ? (WIDE_ICON_ON_LINE[placed.id] ?? ICON_ON_LINE) : widthInRow(placed, letters));

const together = (widths: readonly number[]): number => widths.reduce((sum, width) => sum + width + GAP, -GAP);

export const fitsInRow = (row: readonly Placed[], letters: LetterSize, width: number): boolean => together(row.map((one) => widthInRow(one, letters))) <= width;

/** Every button that is drawn beside the word. */
export const besideWord = (area: Area): Placed[] => area.line.filter(({ look, side }) => isButton(look) && side !== 'under');
/** Those that need room there. What is written out there goes to the next line when there is none, and the definition's icon takes less than its text would. */
export const lineButtons = (area: Area): Placed[] => besideWord(area).filter(({ id, look }) => !(id === 'definition' && look === 'icon'));
export const fitsOnLine = (buttons: readonly Placed[], letters: LetterSize, width: number): boolean => together(buttons.map((one) => widthOnLine(one, letters))) <= width - WORD;
/** The same beside a word that is `word` px wide on the screen: a long one leaves less room than others. */
export const fitsBesideWord = (buttons: readonly Placed[], letters: LetterSize, width: number, word: number): boolean => word + GAP + together(buttons.map((one) => widthOnLine(one, letters))) <= width;

/** From the wanted look down to the icon: a button becomes narrower, never wider, to fit. */
const NARROWER: Record<ButtonLook, readonly ButtonLook[]> = { short: ['short', 'both', 'name', 'icon'], both: ['both', 'name', 'icon'], name: ['name', 'icon'], icon: ['icon'] };

/** The placed thing as it fits, as wide as wanted or narrower; null when there is no room at all. */
export function asItFits(wanted: Placed, fits: (placed: Placed) => boolean): Placed | null {
  if (!isButton(wanted.look)) return fits(wanted) ? wanted : null;
  const { buttons } = part(wanted.id);
  for (const look of NARROWER[wanted.look]) {
    const narrower = { ...wanted, look };
    if (buttons[look] !== undefined && fits(narrower)) return narrower;
  }
  return null;
}
