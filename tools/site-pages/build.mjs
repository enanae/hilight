// Writes the static site pages (Features, Compare, Help, Privacy) into public/<page>/index.html, with their shared
// stylesheet and book font in public/site/. Run after changing a page, an icon or a keyboard shortcut, and commit
// what it writes:   node tools/site-pages/build.mjs
//
// The app's own line icons and keyboard shortcuts are read from its source, so the pages show what the app has.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';
import { makeKit, PAGES } from './parts.mjs';
import { featuresPage } from './features.mjs';
import { comparePage } from './compare.mjs';
import { helpPage } from './help.mjs';
import { privacyPage } from './privacy.mjs';

const ROOT = new URL('../../', import.meta.url);
const HERE = new URL('./', import.meta.url);
const ICON_SOURCE = 'src/app/components/Icon.tsx';

const dom = new JSDOM('<!doctype html><div id="r"></div>', { url: 'https://enanae.github.io/hilight/' });
for (const name of ['window', 'document', 'navigator', 'localStorage', 'HTMLElement', 'Node']) {
  Object.defineProperty(globalThis, name, { value: dom.window[name], configurable: true, writable: true });
}

const server = await createServer({ root: ROOT.pathname, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
try {
  const icons = await renderIcons();
  const { SHORTCUTS, SHORTCUT_SECTIONS } = await server.ssrLoadModule('/src/app/shortcuts.ts');
  const shortcuts = SHORTCUT_SECTIONS.map((section) => ({
    section,
    keys: SHORTCUTS.filter((s) => s.section === section).map((s) => ({ label: s.label, help: s.help })),
  }));
  // Which languages are in beta follows their measured scores (Must 4.9), as in the app's language menu.
  // So does which languages are promised expression and grammar help (hasPhraseHelp).
  const { LANGUAGE_SCORES, isBeta, hasPhraseHelp } = await server.ssrLoadModule('/src/app/language-scores.ts');
  const languages = Object.keys(LANGUAGE_SCORES).map((code) => ({ code, beta: isBeta(code), phraseHelp: hasPhraseHelp(code) }));
  const kit = makeKit(icons);
  const bodies = { features: featuresPage(kit, languages), compare: comparePage(kit, languages), help: helpPage(kit, shortcuts, languages), privacy: privacyPage(kit) };
  for (const { slug } of PAGES) {
    const dir = new URL(`public/${slug}/`, ROOT);
    mkdirSync(dir, { recursive: true });
    writeFileSync(new URL('index.html', dir), kit.page({ slug, ...bodies[slug] }));
  }
  writeSharedFiles();
  console.log(`Wrote ${PAGES.map((p) => p.slug).join(', ')}`);
} finally {
  await server.close();
}

/** Every icon the app draws, as SVG markup, by name. */
async function renderIcons() {
  const { h, render } = await server.ssrLoadModule('preact');
  const { Icon } = await server.ssrLoadModule(`/${ICON_SOURCE}`);
  const source = readFileSync(new URL(ICON_SOURCE, ROOT), 'utf8');
  const names = [...source.slice(0, source.indexOf('export type IconName')).matchAll(/^ {2}'?([a-z-]+)'?: /gm)].map((m) => m[1]);
  const holder = document.getElementById('r');
  const icons = {};
  for (const name of names) {
    render(h(Icon, { name, size: 24 }), holder);
    icons[name] = holder.innerHTML;
    render(null, holder);
  }
  return icons;
}

function writeSharedFiles() {
  const site = new URL('public/site/', ROOT);
  mkdirSync(site, { recursive: true });
  copyFileSync(new URL('site.css', HERE), new URL('site.css', site));
  const require = createRequire(new URL('package.json', ROOT));
  copyFileSync(require.resolve('@fontsource-variable/literata/files/literata-latin-opsz-normal.woff2'), new URL('literata.woff2', site));
}
