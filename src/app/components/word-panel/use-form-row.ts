/**
 * The row under the low line for a verb printed in another form than its dictionary form, where the language has no
 * endings row of its own: what the form adds, from the language's form tables (form-meaning.ts). The tables are
 * fetched once a book is open (reading-part.tsx); while they are still on their way the row comes a moment later, and the
 * panel's top edge grows for it while its buttons stay where they are.
 */
import { useMemo } from 'preact/hooks';
import { comparisonMeaning, type ShownSense } from '../../../forms/comparison';
import { formMeaning, formSaysNoTime } from '../../../forms/form-meaning';
import type { LaidTable } from '../../../forms/paradigm-layout';
import { canBeParticiple, isParticipleHere } from '../../../forms/past-or-participle';
import { paradigmLanguage, type ParadigmTable } from '../../../forms/paradigms';
import { normalizeWord } from '../../../text/tokenizer';
import type { DictionaryEntry } from '../../../types';
import { useFormTables } from '../../use-language-file';
import { cardHolding, tablesFor } from './FormCard';
import type { ShownParts } from './use-word-parts';

/** The text around the word, which tells a past from a participle spelled alike (past-or-participle.ts). */
type Around = { before: string; after: string } | undefined;

/** `printed`: the word as printed; `lemma`: its dictionary form, the line's; null when no row is wanted. `shown`: the definition shown. */
export function useFormRow(lang: string, printed: string | null, lemma: string | null, entry: DictionaryEntry | null, around?: Around, shown: ShownSense | null = null): ShownParts {
  const key = printed && lemma && paradigmLanguage(lang) && normalizeWord(printed, lang) !== normalizeWord(lemma, lang) && !formSaysNoTime(lang, lemma) ? [lang, printed, lemma, around?.before, around?.after, shown?.text].join('|') : null;
  // Worked out in the same draw as the line: on a computer, a card under its word grows downwards, and a row arriving a
  // moment later moved its level buttons 28 px down under the pointer (full browser run, 21 Dec 2026).
  const tables = useFormTables(lang, key !== null);
  return useMemo(() => (key && tables ? formRowOf(tables, lang, printed!, lemma!, entry, around, shown) : null), [key, entry, tables]);
}

/** What the form adds, as the row shows it, from the language's tables; null where it adds nothing to say. */
function formRowOf(paradigms: ParadigmTable, lang: string, printed: string, lemma: string, entry: DictionaryEntry | null, around: Around, shown: ShownSense | null): ShownParts {
  const compared = comparisonMeaning(paradigms, lang, lemma, printed, around?.after ?? '', shown);
  if (compared) return { kind: 'parts', parts: [{ text: '', meaning: compared }] };
  const tables = tablesFor(paradigms, lemma, printed, lang);
  const described = entry?.definitions.map((definition) => definition.text).join('; ') ?? '';
  const found = tables && cardHolding(tables.tables, printed, lang, described);
  const named = found && formMeaning(found, lang);
  const meaning = named?.startsWith('did') && isDone(tables!, printed, lang, around) ? DONE : named;
  return meaning ? { kind: 'parts', parts: [{ text: '', meaning }] } : null;
}

const DONE = 'done (past participle)';

/** Whether the word is its verb's participle where it stands: "har [åpnet]", not "hun [åpnet]". */
function isDone({ tables }: { tables: readonly LaidTable[] }, printed: string, lang: string, around: Around): boolean {
  if (!around || !isParticipleHere(lang, around.before, around.after)) return false;
  const forms = tables.flatMap((table) => table.groups.flatMap((group) => group.cards.flatMap((card) => card.cells)));
  return canBeParticiple(lang, forms, normalizeWord(printed, lang));
}
