/**
 * How long laying out a PDF takes in node: each page on its own (as the app does while reading the file) and the
 * book as a whole afterwards, which runs in one go.
 *
 *   TOOL=pdf-layout-profile npx rolldown -c tools/rolldown-tool.config.mjs
 *   node /tmp/pdf-layout-profile.mjs <file.pdf> [times the pages are repeated]
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';
import { readPdf } from '../src/import/pdf';
import { chaptersOfLines, layoutPage } from '../src/import/pdf-layout';

const root = join(process.cwd(), 'node_modules/pdfjs-dist');
const pdfjs: unknown = await import(pathToFileURL(join(root, 'legacy/build/pdf.mjs')).href);
const [file, times = '1'] = process.argv.slice(2);
const read = await readPdf(pdfjs as never, new Uint8Array(readFileSync(file!)), { cMapUrl: `${root}/cmaps/`, cMapPacked: true, verbosity: 0 });
const pages = Array.from({ length: Number(times) }, () => read.pages).flat();
for (let round = 0; round < 3; round++) {
  let longestPage = 0;
  const start = performance.now();
  const lines = pages.map((page, index) => {
    const t = performance.now();
    const laid = layoutPage(page, index);
    longestPage = Math.max(longestPage, performance.now() - t);
    return laid;
  });
  const pagesDone = performance.now();
  chaptersOfLines(lines, read.bookmarks, 'x');
  console.log(`${pages.length} pages: pages ${Math.round(pagesDone - start)} ms (longest ${longestPage.toFixed(1)} ms), whole book ${Math.round(performance.now() - pagesDone)} ms`);
}
