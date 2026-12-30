import { Reading } from '../Reading';
import type { LookupResult } from '../../../types';
import { formArrow } from '../../../text/script';
import { pressedWordSpan } from '../../pressed-word';
import { language, vocabularyVersion, type DefinitionPopup as DefinitionPopupState } from '../../state';
import { POPUP_NAME_ID } from '../popup-ids';
import { LevelMark } from '../LevelMark';
import { entryOf, wordClass } from './senses';
import { vocabulary } from '../../../vocab/vocabulary';
import { sentenceParts } from './sentence-window';
import { useFamilyHanja } from './use-word-parts';
import { panelSenses } from './panel-senses';

/**
 * The popup's heading, the word as printed: "casa", with the entry's
 * pronunciation when the entry is this word; or
 * "言い聞かせた · いいきかせた → 言い聞かせる · いいきかせる": the printed form,
 * its reading, and the dictionary form that is looked up, with its reading. A separate lookup form follows the
 * word in brackets: "电话 (電話) · diànhuà"; one that is the same as the word is not repeated. A verb saved under
 * the verb it makes with its particle shows both as printed: "fängt … an → anfangen".
 */
export function Heading({ popup, phonetic }: { popup: DefinitionPopupState; phonetic: string }) {
  // As printed: "Tomás", not the saved "tomás".
  const shown = popup.joined ?? popup.printed ?? popup.context?.printed.trim() ?? popup.word;
  // Read so a level just set shows on the heading at once.
  void vocabularyVersion.value;
  // The hanja the low line showed stay with the word when its page grows (walkthrough, root cause 6).
  const hanja = useFamilyHanja(language.value, popup.word);
  return (
    // The word is in the book's language, so a screen reader reads it with that voice.
    // Aligned and run by the word's language (right to left for Arabic); in the book's face, wearing its level's mark,
    // as on the page, a practice card and the word list.
    <div class="hl-popup-word book-lang" lang={language.value} dir="auto">
      <LevelMark level={vocabulary.level(language.value, popup.word)}>
        <span id={POPUP_NAME_ID}>{shown}</span>
      </LevelMark>
      {hanja && popup.printed === undefined && <span class="word-panel-low-hanja">({hanja})</span>}
      {phonetic && popup.printed === undefined && <> <span class="hl-popup-phonetic">{phonetic}</span></>}
      {popup.lookup && popup.lookup !== shown && <> ({popup.lookup})</>}
      {popup.reading && <> <span class="hl-popup-phonetic">· <Reading text={popup.reading} /></span></>}
      {popup.printed !== undefined && (
        <>
          {' '}
          <span class="hl-popup-lemma">
            {formArrow(language.value)} {popup.word}
            {hanja && <span class="word-panel-low-hanja">({hanja})</span>}
          </span>
          {popup.wordReading && <> <span class="hl-popup-phonetic">· <Reading text={popup.wordReading} /></span></>}
          {phonetic && <> <span class="hl-popup-phonetic">{phonetic}</span></>}
        </>
      )}
    </div>
  );
}

/** The entry's pronunciation, shown in the heading when the entry is the heading's word. */
export function headPhonetic(popup: DefinitionPopupState, result: LookupResult | null): string {
  if (!result?.ok) return '';
  return result.entry.word === (popup.lookup ?? popup.word) ? result.entry.phonetic : '';
}

/** The header's word class and dictionary form, for the meaning Here shows. */
export function headClass(popup: DefinitionPopupState, result: LookupResult | null): string {
  const span = pressedWordSpan();
  const { senses, here } = panelSenses(popup, result, span ? sentenceParts(span, language.value) : null);
  const shown = wordClass(entryOf(result), popup.lookup ?? popup.word, senses[here] ?? null);
  return popup.printed === undefined ? shown : shown.split(' · ')[0]!;
}
