/**
 * Build step that writes the build's name into the page (<meta name="build">), for the app to tell one version
 * from another (src/app/this-version.ts). It changes with any change to any script or style.
 *
 * The app went by its main script's name until 23 Dec 2026. That name changed with every version only because each
 * script named the others by their contents, so that one changed sentence gave 73 files new names, and every update
 * downloaded them all again. With the import map (vite.config.ts, chunkImportMap) only a file that changed has a new name.
 */
import type { Plugin } from 'vite';
import { rewritePage, withMeta } from './built-page.ts';

/** The name of the build with these files: a hash of their names, which carry a hash of what each holds. */
export async function buildName(files: Iterable<string>): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode([...files].sort().join('\n')));
  return [...new Uint8Array(digest).slice(0, 6)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function buildNameInPage(): Plugin {
  return {
    name: 'hilight-build-name',
    apply: 'build',
    generateBundle: {
      order: 'post',
      async handler(_options, bundle) {
        const name = await buildName(Object.keys(bundle));
        await rewritePage(bundle, (html) => withMeta(html, `<meta name="build" content="${name}" />`));
      },
    },
  };
}
