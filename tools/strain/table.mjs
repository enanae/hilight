/** Prints a table in the terminal: words to the left, numbers to the right. */
export function printTable(headings, rows, wordColumns = 2) {
  const widths = headings.map((h, i) => Math.max(h.length, ...rows.map((r) => String(r[i]).length)));
  const line = (cells) => cells.map((c, i) => (i < wordColumns ? String(c).padEnd(widths[i]) : String(c).padStart(widths[i]))).join('  ');
  console.log([line(headings), line(widths.map((w) => '-'.repeat(w))), ...rows.map(line)].join('\n'));
}
