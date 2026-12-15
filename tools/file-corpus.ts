/**
 * Runs every file in a folder through the app's own import code (src/import/), as opening it in HiLight would, and
 * reports what came out: the book's chapters and paragraphs, a sample of its text, signs of broken text (symbols,
 * replacement marks, letters from the wrong code page) and the language the app would read it in. Used to test the
 * promise "HiLight opens PDF, Kindle, text and subtitle files" on real-world files, which stay outside the repository.
 *
 *   TOOL=file-corpus npx rolldown -c tools/rolldown-tool.config.mjs
 *   node /tmp/file-corpus.mjs <folder> [--json out.json] [--text <folder for each book's text>]
 *
 * A file's expected language may be given in its name, before the extension: "story.ja.pdf", "film.es.srt".
 */
import { readdirSync, readFileSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { fileCause } from '../src/app/open-failure';
import type { DraftBook } from '../src/import/book-file';
import { readPdf, NoTextError, GarbledTextError } from '../src/import/pdf';
import { hasText, pdfChapters, readableText } from '../src/import/pdf-layout';
import { kindleBook, LockedKindleError } from '../src/import/kindle';
import { subtitlesBook, textBook } from '../src/import/plain-text';
import { languageOfScript } from '../src/text/script';
import { languageOfWords } from '../src/text/language-of-words';
import { titleFromFileName } from '../src/import/book-file';
import { withoutGutenbergNotice } from '../src/import/gutenberg';

// Loaded from the repository's node_modules at run time, not bundled: the tool runs from /tmp.
const modules = join(process.cwd(), 'node_modules');
const { JSDOM } = createRequire(join(modules, 'x.js'))('jsdom') as typeof import('jsdom');
const dom = new JSDOM('');
// jsdom has no innerText; foliate's Kindle reader names contents entries with it.
Object.defineProperty(dom.window.HTMLElement.prototype, 'innerText', { get(this: HTMLElement) { return this.textContent; } });
Object.assign(globalThis, { DOMParser: dom.window.DOMParser, XMLSerializer: dom.window.XMLSerializer, document: dom.window.document, Node: dom.window.Node });
// The Kindle reader escapes ids for selectors (KF8 books); jsdom has no CSS object.
if (!('CSS' in globalThis)) Object.assign(globalThis, { CSS: { escape: (value: string) => value.replace(/[^\w-]/gu, (c) => `\\${c}`) } });

interface Report {
  file: string;
  kind: string;
  expected: string | null;
  outcome: string;
  ms: number;
  layoutMs?: number;
  pages?: number;
  chapters?: number;
  paragraphs?: number;
  characters?: number;
  language?: string | null;
  broken?: { replacement: number; mojibake: number; controls: number };
  chapterTitles?: string[];
  sample?: string;
}

async function pdfDraft(bytes: Uint8Array, name: string, report: Report): Promise<DraftBook> {
  const root = join(modules, 'pdfjs-dist');
  const pdfjs: unknown = await import(pathToFileURL(join(root, 'legacy/build/pdf.mjs')).href);
  const read = await readPdf(pdfjs as never, bytes, { cMapUrl: `${root}/cmaps/`, cMapPacked: true, standardFontDataUrl: `${root}/standard_fonts/`, verbosity: 0 });
  report.pages = read.pages.length;
  if (!hasText(read.pages)) throw new NoTextError();
  if (!readableText(read.pages)) throw new GarbledTextError();
  const title = read.title || titleFromFileName(name);
  const start = performance.now();
  const chapters = pdfChapters(read.pages, read.bookmarks, title);
  report.layoutMs = Math.round(performance.now() - start);
  return { title, author: read.author, chapters };
}

/** Counts of signs that the text came out wrong. */
function brokenSigns(text: string) {
  return {
    replacement: (text.match(/�/gu) ?? []).length,
    // UTF-8 read as a Western code page ("Ã©"), or a legacy code page read as UTF-8's fallback.
    mojibake: (text.match(/Ã[\u0080-¿]|Â[ -¿]|â€|Ð[\u0080-¿]|Ñ[\u0080-¿]|[ƒ‚„†‡‰‹Œ‘’“”•–—˜™š›œŸ]{2,}/gu) ?? []).length,
    controls: (text.match(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/gu) ?? []).length,
  };
}

async function inspect(path: string): Promise<Report> {
  const name = basename(path);
  const expected = /\.([a-z]{2})\.[a-z0-9]{1,5}$/u.exec(name)?.[1] ?? null;
  const bytes = new Uint8Array(readFileSync(path));
  const blob = Object.assign(new Blob([bytes]), { name });
  const kind = await fileCause(blob);
  const report: Report = { file: name, kind, expected, outcome: '', ms: 0 };
  const start = performance.now();
  try {
    let draft: DraftBook | null = null;
    if (kind === 'pdf') draft = await pdfDraft(bytes, name, report);
    else if (kind === 'kindle') draft = await kindleBook(blob, name);
    else if (kind === 'subtitles') draft = subtitlesBook(bytes, name);
    else if (kind === 'text') draft = textBook(bytes, name);
    else report.outcome = kind === 'epub' ? 'epub (not made)' : 'not opened: other';
    if (draft) {
      draft = withoutGutenbergNotice(draft);
      const chapters = draft.chapters.filter((c) => c.paragraphs.length);
      const text = chapters.flatMap((c) => c.paragraphs).join('\n');
      report.outcome = chapters.length ? 'book' : 'not opened: empty';
      report.chapters = chapters.length;
      report.paragraphs = chapters.reduce((n, c) => n + c.paragraphs.length, 0);
      report.characters = text.length;
      const middle = text.slice(Math.max(0, Math.floor(text.length / 2) - 2500), Math.floor(text.length / 2) + 2500);
      report.language = languageOfScript(middle) ?? languageOfWords(middle);
      report.broken = brokenSigns(text);
      report.chapterTitles = chapters.slice(0, 6).map((c) => c.title.slice(0, 40));
      report.sample = (chapters[Math.min(1, chapters.length - 1)]?.paragraphs.slice(0, 3).join(' ¶ ') ?? '').slice(0, 300);
      report.text = text;
    }
  } catch (error) {
    const known = error instanceof NoTextError ? 'scanned' : error instanceof GarbledTextError ? 'unreadable' : error instanceof LockedKindleError ? 'locked' : null;
    report.outcome = `not opened: ${known ?? `error ${(error as Error).name}: ${(error as Error).message.slice(0, 120)}`}`;
  }
  report.ms = Math.round(performance.now() - start);
  return report;
}

async function main() {
  const [folder, ...rest] = process.argv.slice(2);
  if (!folder) throw new Error('usage: file-corpus <folder> [--json out.json] [--text folder]');
  const option = (flag: string) => (rest.includes(flag) ? rest[rest.indexOf(flag) + 1] : undefined);
  const files = readdirSync(folder).filter((f) => statSync(join(folder, f)).isFile() && !f.startsWith('.')).sort();
  const reports: Report[] = [];
  const textFolder = option('--text');
  if (textFolder) mkdirSync(textFolder, { recursive: true });
  for (const file of files) {
    const report = await inspect(join(folder, file));
    const { text, ...shown } = report as Report & { text?: string };
    if (textFolder && text) writeFileSync(join(textFolder, `${file}.txt`), text);
    reports.push(shown);
    const flag = shown.outcome !== 'book' ? '✗' : shown.expected && shown.language !== shown.expected ? '?' : shown.broken && shown.broken.replacement + shown.broken.mojibake > 3 ? '!' : '✓';
    console.log(`${flag} ${file} [${shown.kind}] ${shown.outcome} ${shown.ms} ms${shown.layoutMs !== undefined ? ` (layout ${shown.layoutMs} ms, ${shown.pages} pages)` : ''} · ${shown.chapters ?? 0} ch, ${shown.paragraphs ?? 0} ¶, lang ${shown.language ?? '-'}${shown.expected ? ` (want ${shown.expected})` : ''}${shown.broken ? ` · broken ${shown.broken.replacement}/${shown.broken.mojibake}/${shown.broken.controls}` : ''}`);
    if (shown.chapterTitles) console.log(`    chapters: ${shown.chapterTitles.join(' | ')}`);
    if (shown.sample) console.log(`    ${shown.sample}`);
  }
  const json = option('--json');
  if (json) writeFileSync(json, JSON.stringify(reports, null, 1));
}

await main();
