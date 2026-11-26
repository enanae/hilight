/** Counts as the interface shows them: "8,210", the same in every panel, bar and toast. */
const COUNT = new Intl.NumberFormat('en-US');

export function formatCount(n: number): string {
  return COUNT.format(n);
}
