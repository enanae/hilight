/**
 * Build step that writes a hash of the code and lists that split text into words into the page
 * (<meta name="splitting">), for what is kept of a book's words to be used again by a later version of HiLight that
 * splits text the same way (src/app/this-version.ts). By the version alone, every book was read through again after
 * each update, a million characters in 4 to 13 seconds of a phone's work (23 Dec 2026).
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import type { Plugin } from 'vite';
import { rewritePage, withMeta } from './built-page.ts';

/** Everything these import, lists and language packs loaded later included, decides how a book is read into words. */
const READ_BY = ['src/epub/epub.ts', 'src/vocab/book-read.ts', 'src/vocab/book-scan.ts', 'src/text/splitting-key.ts', 'src/text/analysers/index.ts'];
/** Tables of word forms and lists of words, fetched as files of their own. */
const FETCHED = ['public/forms', 'public/words'];

export interface ModuleLinks {
  code: string | null;
  importedIds: readonly string[];
  dynamicallyImportedIds: readonly string[];
}

/** The modules reached from `entries`, those loaded later too. Throws for one the build does not know. */
export function reachedFrom(entries: readonly string[], linksOf: (id: string) => ModuleLinks | null): Map<string, string> {
  const reached = new Map<string, string>();
  const waiting = [...entries];
  while (waiting.length > 0) {
    const id = waiting.pop()!;
    if (reached.has(id)) continue;
    const links = linksOf(id);
    if (!links) throw new Error(`${id} is not in the build`);
    reached.set(id, links.code ?? '');
    waiting.push(...links.importedIds, ...links.dynamicallyImportedIds);
  }
  return reached;
}

/** A hash of what the modules and files hold, whatever order they come in and wherever the project lies. */
export function hashOfContents(contents: Iterable<string | Uint8Array>): string {
  const each = [...contents].map((content) => createHash('sha256').update(content).digest('hex')).sort();
  return createHash('sha256').update(each.join('\n')).digest('hex').slice(0, 12);
}

/** The files that modules imported only for their address (`?url`), such as a language pack's WebAssembly. */
const addressedFiles = (modules: Iterable<string>): string[] =>
  [...modules].filter((id) => id.endsWith('?url')).map((id) => id.slice(0, -'?url'.length));

/**
 * The names of the built workers whose code lies beside the modules. A worker is built apart from the page, so the
 * modules do not lead to it; its name carries a hash of what it holds. Throws for one that was not built.
 */
export function workersBeside(modules: Iterable<string>, filesIn: (folder: string) => string[], built: readonly string[]): string[] {
  const folders = new Set([...modules].filter((id) => id.includes('/src/')).map((id) => dirname(id)));
  const workers = [...folders].flatMap(filesIn).filter((file) => file.endsWith('.worker.ts'));
  return workers.map((worker) => {
    const name = built.find((file) => basename(file).startsWith(`${worker.slice(0, -'.ts'.length)}-`));
    if (!name) throw new Error(`${worker} is not in the build`);
    return name;
  });
}

export function splittingCodeInPage(): Plugin {
  let root = '';
  return {
    name: 'hilight-splitting-code',
    apply: 'build',
    configResolved(config) {
      root = config.root;
    },
    generateBundle: {
      order: 'post',
      async handler(_options, bundle) {
        const modules = reachedFrom(READ_BY.map((file) => join(root, file)), (id) => this.getModuleInfo(id));
        const workers = workersBeside(modules.keys(), (folder) => readdirSync(folder), Object.keys(bundle));
        const fetched = FETCHED.flatMap((folder) => readdirSync(join(root, folder)).map((file) => join(root, folder, file)));
        const files = [...fetched, ...addressedFiles(modules.keys())].map((file) => readFileSync(file));
        const hash = hashOfContents([...modules.values(), ...workers, ...files]);
        await rewritePage(bundle, (html) => withMeta(html, `<meta name="splitting" content="${hash}" />`));
      },
    },
  };
}
