/** The Fix tab's Ignore row label (FixTab.tsx). Ignore itself sits beside the levels (LevelBand.tsx). */
import { storedName } from '../corrections';
import { language, type DefinitionPopup } from '../state';

/**
 * What the menu's name row says: "Ignore", or, for a word that is
 * ignored already, "Stop ignoring". Null for a word without a place in the text.
 */
export function nameLabel(popup: DefinitionPopup): string | null {
  const context = popup.context;
  if (!context) return null;
  const name = storedName(language.value, context.printed, popup.word);
  return name === null ? 'Ignore' : 'Stop ignoring';
}
