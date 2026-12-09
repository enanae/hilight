/**
 * The way from a word's page to its parts (word parts walkthrough, root cause 5; Ane, 9 Dec: the page keeps opening on
 * Context). At the top of the Context tab, for a word whose low panel line showed parts: one soft button wearing the
 * Family tab's icon and the parts as the low line writes them ("Schlaf + Zimmer", "관 as in 도서관"). A press opens
 * the Family tab, which starts on those parts. Nothing for a word with no parts, or when the reader turned parts off.
 */
import type { JSX } from 'preact';
import { Icon } from '../Icon';
import type { ShownParts } from './use-word-parts';

export function FamilyPointer({ parts, lang, word, onOpen }: { parts: ShownParts; lang: string; word: string; onOpen(): void }): JSX.Element | null {
  if (!parts) return null;
  return (
    <button type="button" class="btn btn-small btn-secondary family-pointer" aria-label={`The parts of ${word}, on the Family tab`} onClick={onOpen}>
      <Icon name="tab-family" size={18} />
      <span class="book-lang" lang={lang}>
        {parts.kind === 'parts' ? parts.parts.map((part) => part.text).join(' + ') : `${parts.shared.syllable} · ${parts.shared.example}`}
      </span>
    </button>
  );
}
