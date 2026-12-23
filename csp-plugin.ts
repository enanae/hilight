/**
 * Build step for the Content Security Policy (safety epic, story S9): the
 * browser's own list of where the page may load code, pictures and sounds
 * from, so that anything a sanitiser misses in a book still cannot run or
 * reach the web. GitHub Pages cannot send headers, so the policy is a <meta>
 * tag, put right after the charset at build time (the dev server injects scripts of
 * its own and goes without it). Inline scripts are allowed by their hash.
 */
import type { Plugin } from 'vite';
import { rewritePage, withMeta } from './built-page.ts';

/**
 * The policy for a page whose inline scripts have these hashes ('sha256-…').
 * Requests (connect-src) may go to any https address: the reader can set a
 * dictionary of their own (src/dictionary/custom.ts), whose address the build
 * cannot know. The hosts the app itself asks are listed in
 * src/outside-hosts.json and checked by the tests instead.
 */
export function contentSecurityPolicy(scriptHashes: string[]): string {
  const directives: [string, string[]][] = [
    ['default-src', ["'self'"]],
    // The word analysers are WebAssembly, compiled on the page.
    ['script-src', ["'self'", "'wasm-unsafe-eval'", ...scriptHashes.map((hash) => `'${hash}'`)]],
    // The reader sets the book's own styles in <style> elements, and the app sets sizes in style attributes.
    ['style-src', ["'self'", "'unsafe-inline'"]],
    ['img-src', ["'self'", 'blob:', 'data:']],
    ['media-src', ["'self'", 'blob:', 'data:']],
    ['font-src', ["'self'", 'data:']],
    ['connect-src', ["'self'", 'https:', 'blob:', 'data:']],
    // A PDF opened beside the book is shown from a blob: address.
    ['frame-src', ["'self'", 'blob:']],
    ['worker-src', ["'self'"]],
    ['manifest-src', ["'self'"]],
    ['object-src', ["'none'"]],
    ['base-uri', ["'self'"]],
    ['form-action', ["'self'"]],
  ];
  return directives.map(([name, sources]) => `${name} ${sources.join(' ')}`).join('; ');
}

/**
 * The contents of each inline <script> (one without src) in `html`, in order. Data blocks
 * (type="application/ld+json") are left out: the browser never runs them, so they need no hash.
 */
export function inlineScripts(html: string): string[] {
  return [...html.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*\btype="application\/ld\+json")[^>]*>([\s\S]*?)<\/script>/gi)].map(
    (match) => match[1] ?? '',
  );
}

/** 'sha256-…', the hash a policy names to allow an inline script with exactly this text. */
export async function scriptHash(script: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(script)));
  return `sha256-${btoa(String.fromCharCode(...digest))}`;
}

export function csp(): Plugin {
  return {
    name: 'hilight-csp',
    apply: 'build',
    generateBundle: {
      // After Vite has put its own inline scripts in the page (the import map).
      order: 'post',
      async handler(_options, bundle) {
        await rewritePage(bundle, async (html) => {
          const hashes = await Promise.all(inlineScripts(html).map(scriptHash));
          return withMeta(html, `<meta http-equiv="Content-Security-Policy" content="${contentSecurityPolicy(hashes)}" />`);
        });
      },
    },
  };
}
