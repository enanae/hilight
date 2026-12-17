#!/usr/bin/env node
// Writes each page's "last changed" date into the built sitemap (dist/sitemap.xml), as <lastmod>, at deploy.
//
// Google uses <lastmod> only while it stays accurate, so a page's date is the day its own words last changed in git:
// the author date of the last commit that touched the files the page is made from (author dates survive a history
// rewrite or a rebase; commit dates do not). A shallow clone has no history to ask, so
// there the sitemap is left without dates rather than given wrong ones (deploy.yml checks out the whole history).
//
//   node tools/sitemap-dates.mjs [dist/sitemap.xml]
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const SITE = 'https://enanae.github.io/hilight/';

/**
 * The files each address is made from. The app's address shows index.html (its head tags and the text for crawlers
 * that do not run scripts) and the start screen; each site page is the HTML tools/site-pages/build.mjs wrote.
 */
export function sourcesOf(address) {
  if (!address.startsWith(SITE)) throw new Error(`${address} is not on ${SITE}`);
  const path = address.slice(SITE.length);
  if (path === '') return ['index.html', 'src/app/components/StartScreen.tsx'];
  return [`public/${path}index.html`];
}

/** The sitemap with a <lastmod> after each <loc> that `dateOf` has a date for; old <lastmod> lines are replaced. */
export function withDates(sitemap, dateOf) {
  return sitemap
    .replace(/\n\s*<lastmod>[^<]*<\/lastmod>/g, '')
    .replace(/^(\s*)<loc>([^<]+)<\/loc>$/gm, (line, indent, address) => {
      const date = dateOf(address);
      return date ? `${line}\n${indent}<lastmod>${date}</lastmod>` : line;
    });
}

function isShallow() {
  return execFileSync('git', ['rev-parse', '--is-shallow-repository'], { encoding: 'utf8' }).trim() === 'true';
}

/** The day (YYYY-MM-DD) of the last commit that touched any of `files`, or null when none did. */
function lastChanged(files) {
  const day = execFileSync('git', ['log', '-1', '--format=%as', '--', ...files], { encoding: 'utf8' }).trim();
  return day || null;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = process.argv[2] ?? 'dist/sitemap.xml';
  if (isShallow()) {
    console.warn(`sitemap-dates: this clone is shallow, so ${file} keeps no dates.`);
  } else {
    writeFileSync(file, withDates(readFileSync(file, 'utf8'), (address) => lastChanged(sourcesOf(address))));
    console.log(`sitemap-dates: dated ${file}.`);
  }
}
