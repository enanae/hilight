/**
 * The row of parts for a word with other words written onto it (Ane, 18 Dec 2026: "isn't there grammar in the Arabic
 * text?", then "any other languages missing the same?"): Arabic وَ "and" + جَدَّة + ـي "my", Turkish ev + -ler + -den,
 * Indonesian di- + ambil + -nya, Finnish talossa + -ni + -kin, Spanish dá + -me + -lo, Portuguese viu + -a. Korean, Japanese and Chinese have their endings row
 * (korean-endings.ts) and keep it. What the word's own form adds (form-meaning.ts) is asked for the word without what
 * is written onto it, and shown with it.
 */
import type { WordPart } from '../../../families/word-parts';
import { isListed } from '../../../forms/registry';
import { printOfForm } from '../../../dictionary/arabic-vowels';
import { arabicPieces } from '../../../text/arabic-pieces';
import { finnishSplit, finnishVerbEnding } from '../../../text/finnish-pieces';
import { indonesianPieces } from '../../../text/indonesian-pieces';
import { pronounsAfterVerb } from '../../../text/portuguese-pronouns';
import { romancePieces } from '../../../text/romance-pieces';
import { turkishPieces, turkishWithout } from '../../../text/turkish-pieces';
import type { ShownParts } from './use-word-parts';
import { primaryLanguage } from '../../../text/word-key';

export interface JoinedSplit {
  /** The word as printed without what is written onto it, for the form tables (talossa of talossanikin, comer of comê-lo). */
  core: string;
  /** The parts to show, in the order they are written; the form's meaning goes in at `formAt`. */
  parts: WordPart[];
  /** The place of the word itself among the parts, where its form's meaning goes; null where the parts already say it all (Turkish, Indonesian). */
  formAt: number | null;
}

/**
 * The split of a printed word into the word and what is written onto it. `found`: the form the dictionary found it
 * under (Arabic جدة for وَجَدَّتِي); `lemma`: the dictionary form the panel shows; `partOfSpeech`: its sense's word class;
 * `after`: the text right after the word, where Portuguese prints a verb's pronouns. Null when nothing is written onto it.
 */
export function joinedSplit(language: string, printed: string, found: string | null, lemma: string | null, partOfSpeech: string | null = null, after = ''): JoinedSplit | null {
  switch (primaryLanguage(language)) {
    case 'ar': {
      const parts = found ? arabicPieces(printed, found, partOfSpeech) : null;
      const at = parts ? parts.findIndex((part) => part.meaning === null) : -1;
      // The form tables are asked for the word without its pieces, with the print's vowels (أَقْرَأُ of سَأَقْرَأُ).
      return parts && at >= 0 ? { core: (found && printOfForm(printed, found)) ?? printed, parts, formAt: at } : null;
    }
    case 'tr': {
      const parts = lemma ? (turkishWithout(printed, (verb) => isListed('tr', verb)) ?? turkishPieces(printed, lemma, partOfSpeech)) : null;
      return parts ? { core: printed, parts, formAt: null } : null;
    }
    case 'id': {
      const parts = lemma ? indonesianPieces(printed, lemma, partOfSpeech) : null;
      return parts ? { core: printed, parts, formAt: null } : null;
    }
    case 'fi': {
      const verb = lemma ? finnishVerbEnding(printed, lemma, partOfSpeech) : null;
      if (verb) return { core: printed, parts: verb, formAt: null };
      const split = lemma ? finnishSplit(printed, lemma, partOfSpeech) : null;
      return split ? { core: split.core, parts: [{ text: split.core, meaning: null }, ...split.ends], formAt: 0 } : null;
    }
    case 'pt': {
      const found = lemma ? pronounsAfterVerb(printed, after, lemma) : null;
      return found ? { core: found.verbForm, parts: found.parts, formAt: 0 } : null;
    }
    case 'es':
    case 'it': {
      const parts = lemma ? romancePieces(language, printed, lemma) : null;
      return parts ? { core: parts[0]!.text, parts, formAt: 0 } : null;
    }
    default:
      return null;
  }
}

/**
 * The row: the split's parts with the form's meaning after the word itself (a Finnish case: talossa "in"). Where the
 * form row says what the word's own form is, it stands in the word's place (Finnish "in (inessive)" for talossa).
 */
export function joinedRow(split: JoinedSplit, formRow: ShownParts): ShownParts {
  const form = formRow?.kind === 'parts' && split.formAt !== null ? formRow.parts : [];
  const parts = [...split.parts];
  const at = split.formAt;
  if (form.length > 0 && at !== null && parts[at]) {
    const word = parts[at]!;
    // A form row's part has its meaning alone: the word's own text goes with it.
    parts.splice(at, 1, ...form.map((part, i) => (i === 0 && part.text === '' ? { text: word.text, meaning: part.meaning } : part)));
  }
  return { kind: 'parts', parts };
}
