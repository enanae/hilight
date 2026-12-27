/**
 * Build step that makes the page itself (index.html) quicker to fetch, since nothing else is fetched before it: the
 * comments are left out, and the import map's 330 files are put in the order of their names, which compresses better.
 * 16.8 kB became 15.3 kB (27 Dec 2026).
 */
import type { Plugin } from 'vite';
import { rewritePage } from './built-page.ts';

const IMPORT_MAP = /(<script type="importmap">)([\s\S]*?)(<\/script>)/;

function inOrder(map: string): string {
  const { imports, ...rest } = JSON.parse(map) as { imports: Record<string, string> };
  return JSON.stringify({ imports: Object.fromEntries(Object.entries(imports).sort(([a], [b]) => (a < b ? -1 : 1))), ...rest });
}

export function smallerPage(html: string): string {
  return html.replace(/[ \t]*<!--[\s\S]*?-->\n?/g, '').replace(IMPORT_MAP, (_, open: string, map: string, close: string) => `${open}${inOrder(map)}${close}`);
}

export function smallPage(): Plugin {
  return {
    name: 'hilight-small-page',
    apply: 'build',
    generateBundle: {
      // After Vite has put the import map in the page.
      order: 'post',
      handler: (_options, bundle) => rewritePage(bundle, smallerPage),
    },
  };
}
