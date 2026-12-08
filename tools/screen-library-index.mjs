/**
 * The record of the project's screenshot library: which picture of each screen is the current one, and the commit it
 * was taken at. Pure functions, so they can be tested without a browser; tools/screen-library.mjs does the files.
 *
 * An entry is one screen state at one size in one colour scheme:
 *   { key, size, theme, files: ['20-settings-1.png', …], commit, onMain, branch, shotAt, by, failed? }
 */

export const THEMES = ['light', 'sepia', 'dark'];
export const SIZES = ['phone', 'desktop'];
/** The folder a size's pictures go in. "Laptop" is the word readers and Ane use for the desktop size. */
export const SIZE_FOLDERS = { phone: 'phone', desktop: 'laptop' };

const entryId = ({ key, size, theme }) => `${theme}/${size}/${key}`;

/** The folder of one entry's pictures, relative to the library: light/phone, dark/laptop… */
export function entryFolder({ size, theme }) {
  return `${theme}/${SIZE_FOLDERS[size] ?? size}`;
}

/**
 * The run's results (screens.mjs results.json) as entries: one per state and size, with every part's file. A state
 * the run could not reach becomes an entry with `failed` and no files.
 */
export function entriesFromRun({ theme, results }, stamp) {
  const byId = new Map();
  for (const r of results) {
    const id = entryId({ key: r.key, size: r.size, theme });
    const entry = byId.get(id) ?? { key: r.key, size: r.size, theme, files: [], ...stamp };
    if (r.skipped) entry.failed = r.skipped;
    else entry.files.push(r.file);
    byId.set(id, entry);
  }
  for (const entry of byId.values()) {
    entry.files.sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
    if (entry.files.length > 0) delete entry.failed;
  }
  return [...byId.values()];
}

/**
 * The library's entries after a run: a new picture replaces the old one of the same state, size and scheme. A state
 * the run could not reach keeps its old picture, marked with why the new one failed, so nobody mistakes it for current.
 * Returns the merged entries and the files to remove from the library (old parts no longer taken).
 */
export function mergeEntries(current, incoming) {
  const merged = new Map(current.map((e) => [entryId(e), e]));
  const remove = [];
  for (const entry of incoming) {
    const old = merged.get(entryId(entry));
    if (entry.files.length === 0) {
      if (old) merged.set(entryId(entry), { ...old, failed: `${entry.failed} (tried at ${entry.commit})` });
      else merged.set(entryId(entry), entry);
      continue;
    }
    if (old) for (const file of old.files) if (!entry.files.includes(file)) remove.push(`${entryFolder(old)}/${file}`);
    merged.set(entryId(entry), entry);
  }
  return { entries: sortEntries([...merged.values()]), remove };
}

function sortEntries(entries) {
  const order = (e) => [THEMES.indexOf(e.theme), SIZES.indexOf(e.size), e.files[0] ?? e.key];
  return entries.sort((a, b) => {
    const [ta, sa, fa] = order(a);
    const [tb, sb, fb] = order(b);
    return ta - tb || sa - sb || String(fa).localeCompare(String(fb), 'en', { numeric: true });
  });
}

const day = (iso) => iso.slice(0, 16).replace('T', ' ');

/** One table cell: when and at which commit a screen was taken, or that it is missing. */
function cell(entry) {
  if (!entry) return 'not taken';
  if (entry.files.length === 0) return `could not be taken: ${entry.failed}`;
  const where = entry.onMain ? entry.commit : `${entry.commit} (branch ${entry.branch}, not on main yet)`;
  const failed = entry.failed ? `; last try failed: ${entry.failed}` : '';
  return `${day(entry.shotAt)}, ${where}${failed}`;
}

/**
 * INDEX.md: every screen in the catalog, what it shows, and for each size and scheme when its picture was taken, at
 * which commit and by which thread. `catalog` is screens-catalog.mjs CATALOG.
 */
export function renderIndex(entries, catalog, now = new Date().toISOString()) {
  const byId = new Map(entries.map((e) => [entryId(e), e]));
  const themes = THEMES.filter((theme) => entries.some((e) => e.theme === theme));
  const lines = [
    '# Current screenshots of HiLight',
    '',
    `Updated ${day(now)} UTC by \`node tools/screen-library.mjs\` in the hilight repo. Do not edit by hand.`,
    '',
    'Each screen has one current picture per size and colour scheme, in `<scheme>/<phone|laptop>/<file>`.',
    'A picture shows the app at the commit named beside it. Before you take new pictures, look here:',
    'if the screen you need was taken after the last change to it, use the picture that is here.',
    '',
  ];
  for (const [key, , sizes, what] of catalog) {
    lines.push(`## ${key}`, '', what, '');
    for (const size of sizes) {
      for (const theme of themes) {
        const entry = byId.get(entryId({ key, size, theme }));
        const files = entry?.files.length ? entry.files.map((f) => `\`${entryFolder(entry)}/${f}\``).join(', ') : '';
        const by = entry?.by ? `, by "${entry.by}"` : '';
        lines.push(`- ${SIZE_FOLDERS[size]}, ${theme}: ${cell(entry)}${entry?.files.length ? by : ''}${files ? `. ${files}` : ''}`);
      }
    }
    lines.push('');
  }
  return lines.join('\n');
}
