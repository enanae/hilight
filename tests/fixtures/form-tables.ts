/**
 * Small tables of word forms in the encoding of public/forms/ ("#hilight-forms 1 lemma-edits"),
 * for the unit tests. Lines sorted by code point, as the build writes them.
 */
export const SPANISH = [
  '#hilight-forms 1 lemma-edits',
  'casa 4|0 4s',
  'casar 4|1 4ba 4ban 4mos',
  'comer 3o|1 4mos 3iendo 4n',
  'como 4|0',
  'de',
  'ir 0fue|0 0va 0voy 0iba',
  'poder 0puedo 0pudo 4mos 0podía 0puede',
  'ser 0fue|1 0es 0soy 0era',
].join('\n') + '\n';

/** Norsk ordbank's shape: "dragen" is a base word of its own as well as a form of "drage". */
export const NORWEGIAN = [
  '#hilight-forms 1 lemma-edits',
  'drage 5n|1 5ne 5r',
  'dragen 6|0 5t 4ne',
  'hus 3et 3ene',
  'ledelse 7n 7r 7ne',
  'militær 7e',
  'verden',
].join('\n') + '\n';

/** The Wiktionary supplement: what the first table lacks. */
export const NORWEGIAN_SUPPLEMENT = ['#hilight-forms 1 lemma-edits', 'node 4r 4ne', 'utsagn'].join('\n') + '\n';

/** Without vowel marks, as the table keys are: كتب is a form (plural) of كتاب. */
export const ARABIC = ['#hilight-forms 1 lemma-edits', 'كتاب 2ب'].join('\n') + '\n';

/** Wiktionary's Bokmål table: "dragen" only as a form of "drage". Loaded before the word bank's. */
export const NORWEGIAN_WIKTIONARY = ['#hilight-forms 1 lemma-edits', 'drage 5n 5ne 5r', 'hus 3et 3ene'].join('\n') + '\n';
