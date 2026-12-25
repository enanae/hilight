/**
 * The two Study-page choices about the phone's word sheet (stories LP6 and LP7). Each word opens the sheet low
 * (DefinitionPopup.tsx).
 *
 * - `definitionShown`: whether the low line shows the definition at once, or a Show definition button (LP6).
 * - `readingHand`: the hand the reader holds the phone in; on the left, › and ‹ swap ends (LP7).
 */
import { keptSetting, oneOf } from '../kept-setting';

export type DefinitionShown = 'always' | 'tap';
export type ReadingHand = 'right' | 'left';

/** Stored as 'tap' when the low line keeps the definition back until Show definition is pressed. */
export const DEFINITION_SHOWN_KEY = 'hilight-word-sheet-definition';
/** Stored as 'left' when the reader holds the phone in the left hand. */
export const READING_HAND_KEY = 'hilight-reading-hand';

export const definitionShown = keptSetting(DEFINITION_SHOWN_KEY, oneOf<DefinitionShown>(['always', 'tap'], 'always'));
export const readingHand = keptSetting(READING_HAND_KEY, oneOf<ReadingHand>(['right', 'left'], 'right'));


