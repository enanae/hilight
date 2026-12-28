#!/usr/bin/env node
/**
 * Marks a checkout of HiLight as the dev site, before it is built (dev-site.yml, docs/dev-site.md): the name
 * "HiLight dev", icons of another colour, the page shown on a device's first visit, and nothing for search engines.
 * It changes the files in place, so run it only on a checkout made for this. The live site's build never runs it,
 * so nothing of this can be in the live site.
 *
 *   node tools/dev-site/mark.mjs [folder of the checkout]
 *
 * The mark inside the app, with the commit, comes from HILIGHT_DEV_COMMIT at build time (vite.config.ts).
 */
import { copyFileSync, globSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ICONS = join(HERE, 'icons');
const DEV_NAME = 'HiLight dev';
const APP_SCRIPT = /<script type="module" src="\/src\/main\.tsx"><\/script>/;

/** `text` with `pattern` replaced; an error when it is not there, so that a changed page cannot go out half marked. */
function replaceOnce(text, pattern, replacement) {
  if (!pattern.test(text)) throw new Error(`dev site: ${pattern} was not found`);
  return text.replace(pattern, () => replacement);
}

/** A page that search engines leave out. */
export function hideFromSearch(html) {
  const hidden = replaceOnce(html, /<meta name="robots"[^>]*>/, '<meta name="robots" content="noindex, nofollow" />');
  return hidden.replace(/\s*<link rel="canonical"[^>]*>/, '').replace(/\s*<meta name="google-site-verification"[^>]*>/, '');
}

/** The app's page as the dev site has it. */
export function markAppPage(html, firstPage) {
  const changes = [
    [/<title>[^<]*<\/title>/, `<title>${DEV_NAME}</title>`],
    [/<meta name="apple-mobile-web-app-title"[^>]*>/, `<meta name="apple-mobile-web-app-title" content="${DEV_NAME}" />`],
    // Before the app's script, not right after #app: the styles go by #boot-frame following it (loading.css).
    [APP_SCRIPT, `${firstPage.trim()}\n  <script type="module" src="/src/main.tsx"></script>`],
  ];
  return changes.reduce((page, [pattern, replacement]) => replaceOnce(page, pattern, replacement), hideFromSearch(html));
}

/** The manifest with the name a Home Screen shows. */
export function markManifest(json) {
  return `${JSON.stringify({ ...JSON.parse(json), name: DEV_NAME, short_name: DEV_NAME }, null, 2)}\n`;
}

function change(file, edit) {
  writeFileSync(file, edit(readFileSync(file, 'utf8')));
}

export function markCheckout(root) {
  const inPublic = join(root, 'public');
  const firstPage = readFileSync(join(HERE, 'first-page.html'), 'utf8');
  change(join(root, 'index.html'), (html) => markAppPage(html, firstPage));
  for (const page of globSync('*/index.html', { cwd: inPublic })) change(join(inPublic, page), hideFromSearch);
  change(join(inPublic, 'manifest.webmanifest'), markManifest);
  for (const icon of readdirSync(ICONS)) copyFileSync(join(ICONS, icon), join(inPublic, icon));
  mkdirSync(join(inPublic, 'home-screen-test'), { recursive: true });
  copyFileSync(join(HERE, 'home-screen-test.html'), join(inPublic, 'home-screen-test', 'index.html'));
  rmSync(join(inPublic, 'sitemap.xml'), { force: true });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) markCheckout(resolve(process.argv[2] ?? '.'));
