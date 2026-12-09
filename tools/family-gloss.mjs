/**
 * The short gloss a family file keeps for each word, shared by tools/build-families.mjs and
 * tools/build-character-families.mjs.
 */

/** A gloss longer than this is cut at a comma or a space. */
const GLOSS_MAX = 40;

/** A gloss for a circle: the first sense's, without brackets, cut short. */
export function shortGloss(text) {
  const plain = String(text ?? '')
    // The full stops of "e.g." and "i.e." do not end the gloss.
    .replace(/\b(e\.g|i\.e|cf|etc|esp|usu)\./gi, (abbreviation) => abbreviation.replace(/\./g, '\u0000'))
    .replace(/\([^)]*\)/g, '')
    .split(/[;:.]/)[0]
    .replace(/\u0000/g, '.')
    .replace(/[()]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    // A gender letter left at the end ("warmth c").
    .replace(/\s\p{Ll}$/u, '')
    .replace(/[,\s]+$/, '');
  if (plain.length <= GLOSS_MAX) return plain;
  const cut = plain.slice(0, GLOSS_MAX);
  const at = Math.max(cut.lastIndexOf(','), cut.lastIndexOf(' '));
  return `${cut.slice(0, at > 0 ? at : GLOSS_MAX).replace(/[,\s]+$/, '')}…`;
}
