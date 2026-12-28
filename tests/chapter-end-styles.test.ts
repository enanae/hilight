// What a chapter's end draws with the app's own parts needs their styles in the book's shadow root too: a phrase such as
// "estar [doing]" stood there as "estardoing" (simulated readers, 27 Dec 2026).
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it("draws a grammar pattern's name in the book as Vocabulary does", () => {
  const styles = readFileSync('src/styles/pattern-name.css', 'utf8');
  for (const part of ['.pattern-card-gap', '.pattern-name-slot']) expect(styles).toContain(`${part} {`);
  expect(readFileSync('src/reader/section-view.ts', 'utf8')).toContain("'../styles/pattern-name.css?inline'");
});
