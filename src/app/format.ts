/** Counts as the interface shows them: "8,210", the same in every panel, bar and toast. */
const COUNT = new Intl.NumberFormat('en-US');

export function formatCount(n: number): string {
  return COUNT.format(n);
}

/** "Start with 4 words", "Start with 1 phrase"; with nothing to practise, the verb alone (story M8). */
export function startLabel(verb: string, count: number, unit: 'words' | 'phrases' | 'words and phrases'): string {
  if (count === 0) return verb;
  const noun = count !== 1 ? unit : unit === 'words and phrases' ? 'word or phrase' : unit.slice(0, -1);
  return `${verb} with ${formatCount(count)} ${noun}`;
}

/** "3 words", "1 word", "3 words and 1 phrase", "1 phrase"; nothing for none of either. */
export function wordsAndPhrases(words: number, phrases: number): string {
  const counted = (count: number, noun: string) => (count === 0 ? [] : [`${formatCount(count)} ${noun}${count === 1 ? '' : 's'}`]);
  return joinAnd([...counted(words, 'word'), ...counted(phrases, 'phrase')]);
}

/** "a, b and c". */
export function joinAnd(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}
