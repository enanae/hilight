/**
 * CC-CEDICT's senses worded for a reader (25 Dec 2026). The dictionary's notes come before the word they are about, in
 * the terms of its editors: 日 was "(bound form) sun; day", 獲 "(literary) to get", 河 "river (CL:條|条[tiáo],道[dào])". The
 * English comes first here, a note on its use after it, and the notes only an editor needs are left out.
 *
 * Pure.
 */

/** Notes that say nothing to a reader: the character is seldom a word of its own; the sense is both literal and figurative. */
const EDITORS_NOTE = /^\((?:bound form|lit\. and fig\.)\)\s*/u;
/** A noun's measure words in brackets. */
const MEASURE_WORDS = /\s*\(CL:[^()]*\)/gu;
/** A note in brackets, then the sense it is about, with no other bracket: "(literary) to get". */
const NOTE_FIRST = /^(\([^()]+\)) ([^()]+)$/u;

function readableSense(sense: string): string {
  const plain = sense.replace(MEASURE_WORDS, '').replace(EDITORS_NOTE, '');
  return plain.replace(NOTE_FIRST, '$2 $1');
}

/** A gloss, one line for each reading, its senses parted by "; ", each worded for a reader. */
export function readableGloss(gloss: string): string {
  if (!gloss.includes('(')) return gloss;
  return gloss
    .split('\n')
    .map((line) => {
      const tab = line.indexOf('\t') + 1;
      return line.slice(0, tab) + line.slice(tab).split('; ').map(readableSense).join('; ');
    })
    .join('\n');
}
