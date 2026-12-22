/**
 * Traditional Chinese text in Simplified characters, character by character:
 * for the on-device translation model, whose Chinese side was trained on
 * Simplified text only (a Traditional character it has rarely seen would
 * otherwise come out garbled or untranslated), and for saving a single
 * character in Simplified when the reader reads Chinese as written on the
 * mainland (see chinese-script.ts). Going this way (Traditional to
 * Simplified) one character nearly always has one answer, so no word list is
 * needed; the few characters that are ambiguous are not in the table and stay
 * as they are (see scripts/build-simplified-table.mjs).
 */
import pairs from './simplified-table';

let table: ReadonlyMap<string, string> | undefined;

function simplifiedOf(): ReadonlyMap<string, string> {
  if (!table) {
    const characters = Array.from(pairs);
    const map = new Map<string, string>();
    for (let i = 0; i + 1 < characters.length; i += 2) map.set(characters[i]!, characters[i + 1]!);
    table = map;
  }
  return table;
}

/** The text with every Traditional character in the table replaced by its Simplified form; anything else is kept. */
export function toSimplified(text: string): string {
  const map = simplifiedOf();
  let simplified = '';
  for (const character of text) simplified += map.get(character) ?? character;
  return simplified;
}

let reverse: ReadonlyMap<string, readonly string[]> | undefined;

/** The Traditional characters the table writes as this Simplified one (发: 發 and 髮); none when it has no other form. */
export function traditionalOf(character: string): readonly string[] {
  if (!reverse) {
    const map = new Map<string, string[]>();
    for (const [traditional, simplified] of simplifiedOf()) {
      const list = map.get(simplified);
      if (list) list.push(traditional);
      else map.set(simplified, [traditional]);
    }
    reverse = map;
  }
  return reverse.get(character) ?? [];
}
