/**
 * One Range per document, for short measures that set it, read it and are done.
 *
 * A Range stays tied to its document until the garbage collector takes it, and the browser moves every such Range at
 * each change to the page. Code that made a new Range per word or per phrase while it changed the page paid, at each
 * change, for all the Ranges made before: showing a 30,000-word section with 20 saved phrases took 3.3 s, 1.6 s of it
 * moving words into their phrase marks (phrases/chunks.ts). Reusing one keeps that cost to a single Range.
 *
 * Only for synchronous use: set the range and read it before any other code can run.
 */
const ranges = new WeakMap<Document, Range>();

export function scratchRange(doc: Document): Range {
  let range = ranges.get(doc);
  if (!range) {
    range = doc.createRange();
    ranges.set(doc, range);
  }
  return range;
}
