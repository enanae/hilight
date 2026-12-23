/** The built page (index.html) as the build's own steps change it, once Vite has written it (csp-plugin.ts, build-name-plugin.ts). */
import type { Rolldown } from 'vite';

const PAGE = 'index.html';

/** Changes the built page with `change`. */
export async function rewritePage(bundle: Rolldown.OutputBundle, change: (html: string) => string | Promise<string>): Promise<void> {
  const page = bundle[PAGE];
  if (page?.type !== 'asset') throw new Error(`${PAGE} is not in the bundle`);
  const html = typeof page.source === 'string' ? page.source : new TextDecoder().decode(page.source);
  page.source = await change(html);
}

/** The page with this <meta> right after the charset, which must come within the page's first 1,024 bytes. */
export function withMeta(html: string, meta: string): string {
  return html.replace(/(<meta charset[^>]*>)/i, `$1\n  ${meta}`);
}
