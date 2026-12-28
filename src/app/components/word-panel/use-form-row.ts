/**
 * The row under the low line for a verb printed in another form than its dictionary form, where the language has no
 * endings row of its own: what the form adds, from the language's form tables (form-meaning.ts). The tables are the
 * ones the line's noun facts already load once a book opens (noun-facts.ts), so the row costs no fetch of its own.
 * Worked out in the same draw as the line when the tables are loaded; while they are still on their way it comes a
 * moment later, and the panel's top edge grows for it while its buttons stay where they are.
 */
import { useEffect, useMemo, useState } from 'preact/hooks';
import { comparisonMeaning, type ShownSense } from '../../../forms/comparison';
import { formMeaning, formSaysNoTime } from '../../../forms/form-meaning';
import { loadedParadigms, loadParadigms, paradigmLanguage } from '../../../forms/paradigms';
import { normalizeWord } from '../../../text/tokenizer';
import type { DictionaryEntry } from '../../../types';
import { cardHolding, tablesFor } from './FormCard';
import type { ShownParts } from './use-word-parts';

/** `printed`: the word as printed; `lemma`: its dictionary form, the line's; null when no row is wanted. `after`: the text right after it; `shown`: the definition shown. */
export function useFormRow(lang: string, printed: string | null, lemma: string | null, entry: DictionaryEntry | null, after = '', shown: ShownSense | null = null): ShownParts {
  const key = printed && lemma && paradigmLanguage(lang) && normalizeWord(printed, lang) !== normalizeWord(lemma, lang) && !formSaysNoTime(lang, lemma) ? `${lang}|${printed}|${lemma}|${after}|${shown?.text}` : null;
  // With the tables already loaded (they are once a book opens), the row is worked out in the same draw as the line:
  // on a computer, a card under its word grows downwards, and a row arriving a moment later moved its level buttons
  // 28 px down under the pointer (full browser run, 21 Dec 2026).
  const loaded = key ? loadedParadigms(lang) : null;
  const now = useMemo(() => (key && loaded ? formRowOf(loaded, lang, printed!, lemma!, entry, after, shown) : undefined), [key, entry, loaded]);
  const [row, setRow] = useState<{ key: string; parts: ShownParts } | null>(null);
  useEffect(() => {
    if (!key || !printed || !lemma || now !== undefined) return;
    let live = true;
    const timer = setTimeout(() => {
      void loadParadigms(lang).then((paradigms) => {
        if (live && paradigms) setRow({ key, parts: formRowOf(paradigms, lang, printed, lemma, entry, after, shown) });
      }, () => undefined);
    }, 0);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [key, entry, now !== undefined]);
  if (now !== undefined) return now;
  return row && row.key === key ? row.parts : null;
}

/** What the form adds, as the row shows it, from the language's tables; null where it adds nothing to say. */
function formRowOf(paradigms: NonNullable<ReturnType<typeof loadedParadigms>>, lang: string, printed: string, lemma: string, entry: DictionaryEntry | null, after: string, shown: ShownSense | null): ShownParts {
  const compared = comparisonMeaning(paradigms, lang, lemma, printed, after, shown);
  if (compared) return { kind: 'parts', parts: [{ text: '', meaning: compared }] };
  const tables = tablesFor(paradigms, lemma, printed, lang);
  const described = entry?.definitions.map((definition) => definition.text).join('; ') ?? '';
  const found = tables && cardHolding(tables.tables, printed, lang, described);
  const meaning = found && formMeaning(found, lang);
  return meaning ? { kind: 'parts', parts: [{ text: '', meaning }] } : null;
}
