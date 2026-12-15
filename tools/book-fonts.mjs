// Writes src/styles/book-fonts/<script>.css: the @font-face rules of each script's book face, from its @fontsource
// package, only for that script's letters (CJK faces come in about a hundred slices by unicode-range, so a book
// downloads only the slices its characters fall in). Latin, Greek and Cyrillic slices are left out: those letters
// stay in Literata. Run after changing a face or a weight: node tools/book-fonts.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const WEIGHTS = ['400', '600'];
/** Script file → faces in it; `keep` picks the slices by their file name. */
export const BOOK_FONTS = {
  ko: [{ pkg: 'noto-serif-kr', keep: /-\d+-\d+-normal/ }],
  ja: [{ pkg: 'zen-old-mincho', keep: /-\d+-\d+-normal/ }],
  zh: [
    { pkg: 'noto-serif-sc', keep: /-\d+-\d+-normal/ },
    { pkg: 'noto-serif-tc', keep: /-\d+-\d+-normal/ },
  ],
  ar: [{ pkg: 'scheherazade-new', keep: /-arabic-/ }],
  hi: [{ pkg: 'eczar', keep: /-devanagari-/ }],
  th: [{ pkg: 'noto-sans-thai-looped', keep: /-looped-thai-/ }],
};

for (const [script, faces] of Object.entries(BOOK_FONTS)) {
  const rules = [];
  for (const { pkg, keep } of faces) {
    for (const weight of WEIGHTS) {
      const css = readFileSync(join(ROOT, 'node_modules', '@fontsource', pkg, `${weight}.css`), 'utf8');
      for (const block of css.match(/@font-face\s*{[^}]*}/g) ?? []) {
        const file = block.match(/files\/([^)]+)\.woff2/)?.[1];
        if (!file || !keep.test(file)) continue;
        const family = block.match(/font-family:\s*'([^']+)'/)[1];
        const range = block.match(/unicode-range:\s*([^;]+);/)?.[1].replace(/\s+/g, '');
        rules.push(
          `@font-face{font-family:'${family}';font-style:normal;font-display:swap;font-weight:${weight};` +
            `src:url(@fontsource/${pkg}/files/${file}.woff2) format('woff2')${range ? `;unicode-range:${range}` : ''}}`,
        );
      }
    }
  }
  const head = `/* Written by tools/book-fonts.mjs from ${faces.map((f) => '@fontsource/' + f.pkg).join(', ')} (SIL Open Font License). Do not edit. */\n`;
  writeFileSync(join(ROOT, 'src', 'styles', 'book-fonts', `${script}.css`), head + rules.join('\n') + '\n');
  console.log(script, rules.length, 'rules');
}
