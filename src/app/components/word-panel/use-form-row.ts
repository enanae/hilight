/**
 * The row under the low line for a verb printed in another form than its dictionary form, where the language has no
 * endings row of its own: what the form adds, from the language's form tables (form-meaning.ts). The tables are the
 * ones the line's noun facts already load once a book opens (noun-facts.ts), so the row costs no fetch of its own.
 * It is worked out after the panel is drawn, so that it never holds up the tap (speed budget): the row comes a frame
 * later, as a definition does, and the panel's top edge grows for it while its buttons stay where they are.
 */
import { useEffect, useState } from 'preact/hooks';
import { formMeaning, formSaysNoTime } from '../../../forms/form-meaning';
import { loadedParadigms, loadParadigms, paradigmLanguage } from '../../../forms/paradigms';
import { normalizeWord } from '../../../text/tokenizer';
import type { DictionaryEntry } from '../../../types';
import { cardHolding, tablesFor } from './FormCard';
import type { ShownParts } from './use-word-parts';

/** `printed`: the word as printed; `lemma`: its dictionary form, the line's; null when no row is wanted. */
export function useFormRow(lang: string, printed: string | null, lemma: string | null, entry: DictionaryEntry | null): ShownParts {
  const key = printed && lemma && paradigmLanguage(lang) && normalizeWord(printed, lang) !== normalizeWord(lemma, lang) && !formSaysNoTime(lang, lemma) ? `${lang}|${printed}|${lemma}` : null;
  const [row, setRow] = useState<{ key: string; parts: ShownParts } | null>(null);
  useEffect(() => {
    if (!key || !printed || !lemma) return;
    let live = true;
    const work = () => {
      const paradigms = loadedParadigms(lang);
      if (!paradigms || !live) return;
      const tables = tablesFor(paradigms, lemma, printed, lang);
      const described = entry?.definitions.map((definition) => definition.text).join('; ') ?? '';
      const found = tables && cardHolding(tables.tables, printed, lang, described);
      const meaning = found && formMeaning(found, lang);
      setRow({ key, parts: meaning ? { kind: 'parts', parts: [{ text: '', meaning }] } : null });
    };
    const timer = setTimeout(() => {
      if (loadedParadigms(lang)) work();
      else void loadParadigms(lang).then(work, () => undefined);
    }, 0);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [key, entry]);
  return row && row.key === key ? row.parts : null;
}
