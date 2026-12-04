#!/usr/bin/env node
/**
 * Draws the pictures the Home Screen shows (app icon round 1, stories I1 to I3,
 * locked 4 Dec 2026) into public/:
 *
 *   - favicon.ico, favicon-16.png, favicon-32.png: the tab icon, "Hi" with the band, drawn
 *     pixel by pixel on a 16 px and a 32 px grid so its strokes stay sharp (I2);
 *   - icon-monochrome.png: the one-colour icon Android tints (the manifest's "monochrome" purpose), from
 *     icon-tinted.svg's shapes: letters opaque, the band half see-through, no ground (I1);
 *   - launch/*.png: the iPhone's and iPad's launch pictures, the reading screen's empty frame in light
 *     and dark, one for each screen size and orientation (I3), and prints the <link> tags for index.html.
 *
 *   node tools/home-screen-images.mjs
 *
 * The launch pictures are drawn by headless Chrome (the e2e suite's own, e2e/lib/chrome.mjs) at each
 * device's size and pixel ratio. The frame has the reading screen's heights (reading-screen.css: the running
 * head 2rem, the footline 3.25rem and the home indicator under it; book-theme.css: the column), so
 * nothing moves when the app takes over; the title and the text are grey bars of the studies page's thickness. The footline
 * is on --surface, as the app's own, where the studies page left it on the page's colour.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync, crc32 } from 'node:zlib';
import { Connection } from '../e2e/lib/cdp.mjs';
import { findChrome, launchChrome } from '../e2e/lib/chrome.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = join(ROOT, 'public');
const LAUNCH = join(PUBLIC, 'launch');

// ─── Colours ───────────────────────────────────────────────────────────

/** The icon's colours: public/icon.svg's paper, ink and band (the learning tint). */
const ICON = { paper: [0xfb, 0xfa, 0xf6], ink: [0x1c, 0x1b, 0x18], band: [0xfd, 0xe3, 0xa0] };

/**
 * The launch frame's colours per scheme: the page and the footline are theme-tokens.css's --bg and
 * --surface, the rules and the grey bars the studies page's (light: --border; dark a step lighter than
 * --border, so the bars show on the dark page).
 */
const SCHEMES = {
  light: { bg: '#fbfaf7', surface: '#f3f0e9', grey: '#e3dfd6' },
  dark: { bg: '#141416', surface: '#232327', grey: '#34343a' },
};

// ─── The tab icon (I2) ─────────────────────────────────────────────────

/**
 * Each size's drawing: the band, then the ink rectangles [x0, y0, x1, y1] (inclusive), in pixels.
 * "H" with slab serifs and its bar on the band's top edge, "i" with its dot; the band behind the lower half.
 */
const TAB_ICONS = {
  16: {
    band: [1, 8, 14, 12],
    ink: [
      [1, 4, 4, 4], [6, 4, 9, 4], [2, 5, 3, 10], [7, 5, 8, 10], [4, 7, 6, 7], [1, 11, 4, 11], [6, 11, 9, 11],
      [11, 3, 12, 4], [10, 6, 12, 6], [11, 7, 12, 10], [10, 11, 13, 11],
    ],
  },
  32: {
    band: [2, 16, 29, 25],
    ink: [
      [2, 8, 9, 9], [13, 8, 20, 9], [4, 10, 7, 21], [15, 10, 18, 21], [8, 14, 14, 15], [2, 22, 9, 23], [13, 22, 20, 23],
      [23, 6, 26, 9], [21, 12, 26, 13], [23, 14, 26, 21], [21, 22, 28, 23],
    ],
  },
};

/** The tab icon of `size` as rows of RGB pixels. */
function tabIcon(size) {
  const { band, ink } = TAB_ICONS[size];
  const rows = Array.from({ length: size }, () => Array.from({ length: size }, () => ICON.paper));
  const fill = ([x0, y0, x1, y1], colour) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) rows[y][x] = colour;
  };
  fill(band, ICON.band);
  for (const rect of ink) fill(rect, ICON.ink);
  return rows;
}

/** A PNG of RGB rows. */
function png(rows) {
  const height = rows.length;
  const width = rows[0].length;
  const raw = Buffer.alloc(height * (1 + width * 3));
  rows.forEach((row, y) => {
    const start = y * (1 + width * 3);
    raw[start] = 0; // no filter
    row.forEach(([r, g, b], x) => raw.set([r, g, b], start + 1 + x * 3));
  });
  const chunk = (type, data) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8); // 8 bits, RGB
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', header), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

/** An .ico holding the given square PNGs (the PNG form every current browser reads). */
function ico(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(1, 2); // icon
  header.writeUInt16LE(images.length, 4);
  let offset = 6 + 16 * images.length;
  const entries = images.map(({ size, data }) => {
    const entry = Buffer.alloc(16);
    entry[0] = size;
    entry[1] = size;
    entry.writeUInt16LE(1, 4); // planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(data.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += data.length;
    return entry;
  });
  return Buffer.concat([header, ...entries, ...images.map(({ data }) => data)]);
}

function writeTabIcons() {
  const images = [16, 32].map((size) => ({ size, data: png(tabIcon(size)) }));
  for (const { size, data } of images) writeFileSync(join(PUBLIC, `favicon-${size}.png`), data);
  writeFileSync(join(PUBLIC, 'favicon.ico'), ico(images));
}

// ─── The launch pictures (I3) ──────────────────────────────────────────

/**
 * Each current iPhone and iPad screen, portrait: CSS size, pixel ratio, and the safe areas in portrait
 * (status bar, home indicator) and in landscape (sides, home indicator; an iPad keeps its status bar).
 * Screens that share a size and ratio share a picture (the first name stands for them).
 */
const SCREENS = [
  { name: 'iphone-17-pro-max', width: 440, height: 956, ratio: 3, top: 62, bottom: 34, side: 62, landBottom: 21 },
  { name: 'iphone-air', width: 420, height: 912, ratio: 3, top: 62, bottom: 34, side: 62, landBottom: 21 },
  { name: 'iphone-17-pro', width: 402, height: 874, ratio: 3, top: 62, bottom: 34, side: 62, landBottom: 21 },
  { name: 'iphone-16-plus', width: 430, height: 932, ratio: 3, top: 59, bottom: 34, side: 59, landBottom: 21 },
  { name: 'iphone-16', width: 393, height: 852, ratio: 3, top: 59, bottom: 34, side: 59, landBottom: 21 },
  { name: 'iphone-14-plus', width: 428, height: 926, ratio: 3, top: 47, bottom: 34, side: 47, landBottom: 21 },
  { name: 'iphone-16e', width: 390, height: 844, ratio: 3, top: 47, bottom: 34, side: 47, landBottom: 21 },
  { name: 'iphone-13-mini', width: 375, height: 812, ratio: 3, top: 50, bottom: 34, side: 50, landBottom: 21 },
  { name: 'iphone-11-pro-max', width: 414, height: 896, ratio: 3, top: 44, bottom: 34, side: 44, landBottom: 21 },
  { name: 'iphone-11', width: 414, height: 896, ratio: 2, top: 48, bottom: 34, side: 48, landBottom: 21 },
  { name: 'iphone-8-plus', width: 414, height: 736, ratio: 3, top: 20, bottom: 0, side: 0, landBottom: 0 },
  { name: 'iphone-se', width: 375, height: 667, ratio: 2, top: 20, bottom: 0, side: 0, landBottom: 0 },
  { name: 'ipad-pro-13', width: 1032, height: 1376, ratio: 2, top: 24, bottom: 20, side: 0, landBottom: 20 },
  { name: 'ipad-pro-12-9', width: 1024, height: 1366, ratio: 2, top: 24, bottom: 20, side: 0, landBottom: 20 },
  { name: 'ipad-pro-11', width: 834, height: 1210, ratio: 2, top: 24, bottom: 20, side: 0, landBottom: 20 },
  { name: 'ipad-pro-11-2018', width: 834, height: 1194, ratio: 2, top: 24, bottom: 20, side: 0, landBottom: 20 },
  { name: 'ipad-air-11', width: 820, height: 1180, ratio: 2, top: 24, bottom: 20, side: 0, landBottom: 20 },
  { name: 'ipad-air-10-5', width: 834, height: 1112, ratio: 2, top: 20, bottom: 0, side: 0, landBottom: 0 },
  { name: 'ipad-10-2', width: 810, height: 1080, ratio: 2, top: 20, bottom: 0, side: 0, landBottom: 0 },
  { name: 'ipad-mini', width: 744, height: 1133, ratio: 2, top: 24, bottom: 20, side: 0, landBottom: 20 },
  { name: 'ipad-9-7', width: 768, height: 1024, ratio: 2, top: 20, bottom: 0, side: 0, landBottom: 0 },
];

/** style.css's --top-blur in a Home Screen app on an iPhone or iPad, in CSS px. */
const TOP_BLUR = 32;

/** The lengths of the text's lines, in % of the column, as on the studies page; 0 is the gap between paragraphs. */
const LINES = [92, 88, 95, 60, 0, 90, 94, 85, 91, 70, 0, 93, 89, 92, 40, 0];

/** One screen's frame as an HTML page of its CSS size. */
function frameHtml({ width, height, top, bottom, side }, scheme) {
  const colours = SCHEMES[scheme];
  const wide = width >= 1024;
  const pad = width <= 600 ? 16 : 24;
  const size = wide ? 21 : 18;
  const pitch = size * 1.6;
  const column = Math.min(34 * size, width - 2 * side - 2 * pad);
  const head = 32;
  const foot = 52;
  const bar = 13;
  // The band the page leaves under the status bar in a Home Screen app, clear of iOS's own blur (style.css, --top-blur).
  const blur = TOP_BLUR;
  const textTop = top + blur + head + 24 + (pitch - bar) / 2;
  const textBottom = height - bottom - foot - 16;
  const count = Math.max(0, Math.floor((textBottom - textTop) / pitch));
  const lines = Array.from({ length: count }, (_, i) => LINES[i % LINES.length])
    .map((length, i) => (length ? `<i style="top:${(textTop + i * pitch).toFixed(1)}px;width:${(column * length) / 100}px"></i>` : ''))
    .join('');
  return `<!doctype html><html><head><style>
*{margin:0;box-sizing:border-box}
html,body{width:${width}px;height:${height}px;overflow:hidden;background:${colours.bg}}
.head{position:absolute;left:0;right:0;top:${top + blur}px;height:${head}px;border-bottom:1px solid ${colours.grey};display:flex;align-items:center;justify-content:center}
.head b{display:block;width:${Math.min(240, width * 0.35)}px;height:14px;border-radius:7px;background:${colours.grey}}
i{position:absolute;left:${(width - column) / 2}px;height:${bar}px;border-radius:${bar / 2}px;background:${colours.grey}}
.foot{position:absolute;left:0;right:0;bottom:0;height:${foot + bottom}px;padding:0 ${16 + side}px ${bottom}px;background:${colours.surface};border-top:1px solid ${colours.grey};display:flex;align-items:center;gap:10px}
.foot b{display:block;flex:none;height:11px;border-radius:5.5px;background:${colours.grey}}
.foot span{flex:1;height:7px;border-radius:3.5px;background:${colours.grey}}
</style></head><body><div class="head"><b></b></div>${lines}<div class="foot"><b style="width:${Math.min(160, width * 0.22)}px"></b><span></span><b style="width:37px"></b></div></body></html>`;
}

/** Both orientations of a screen, with the safe areas of each. */
function orientations(screen) {
  return [
    { orientation: 'portrait', width: screen.width, height: screen.height, top: screen.top, bottom: screen.bottom, side: 0 },
    {
      orientation: 'landscape',
      width: screen.height,
      height: screen.width,
      top: screen.name.startsWith('ipad') ? screen.top : 0,
      bottom: screen.landBottom,
      side: screen.side,
    },
  ];
}

async function writeLaunchPictures() {
  rmSync(LAUNCH, { recursive: true, force: true });
  mkdirSync(LAUNCH, { recursive: true });
  const chrome = await launchChrome(findChrome());
  const connection = await Connection.open(chrome.url);
  const links = [];
  try {
    const { targetId } = await connection.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await connection.send('Target.attachToTarget', { targetId, flatten: true });
    const session = connection.session(sessionId);
    await session.send('Page.enable');
    for (const screen of SCREENS) {
      for (const view of orientations(screen)) {
        for (const scheme of Object.keys(SCHEMES)) {
          await session.send('Emulation.setDeviceMetricsOverride', { width: view.width, height: view.height, deviceScaleFactor: screen.ratio, mobile: false });
          const loaded = session.once('Page.loadEventFired', { timeout: 10_000 });
          await session.send('Page.navigate', { url: `data:text/html;base64,${Buffer.from(frameHtml(view, scheme)).toString('base64')}` });
          await loaded;
          const { data } = await session.send('Page.captureScreenshot', { format: 'png' });
          const file = `${screen.name}-${view.orientation}-${scheme}.png`;
          writeFileSync(join(LAUNCH, file), Buffer.from(data, 'base64'));
          const media = `(device-width: ${screen.width}px) and (device-height: ${screen.height}px) and (-webkit-device-pixel-ratio: ${screen.ratio}) and (orientation: ${view.orientation}) and (prefers-color-scheme: ${scheme})`;
          links.push(`  <link rel="apple-touch-startup-image" media="${media}" href="/launch/${file}" />`);
        }
      }
    }
  } finally {
    connection.close?.();
    await chrome.stop();
  }
  return links;
}

// ─── The one-colour icon for Android (I1) ──────────────────────────────

/** icon-tinted.svg's shapes on no ground: Android draws the icon's alpha in the reader's tint. */
async function writeMonochromeIcon() {
  const tinted = readFileSync(join(PUBLIC, 'icon-tinted.svg'), 'utf8');
  const shapes = tinted
    .replace(/<rect width="512" height="512"[^>]*\/>/, '')
    .replace(/fill="#8a8a90"/, 'fill="#ffffff" fill-opacity="0.45"')
    .replace(/fill="#e9e9ec"/, 'fill="#ffffff"');
  const html = `<!doctype html><html><head><style>html,body{margin:0;background:transparent}svg{display:block;width:512px;height:512px}</style></head><body>${shapes}</body></html>`;
  const chrome = await launchChrome(findChrome());
  const connection = await Connection.open(chrome.url);
  try {
    const { targetId } = await connection.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await connection.send('Target.attachToTarget', { targetId, flatten: true });
    const session = connection.session(sessionId);
    await session.send('Page.enable');
    await session.send('Emulation.setDeviceMetricsOverride', { width: 512, height: 512, deviceScaleFactor: 1, mobile: false });
    await session.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
    const loaded = session.once('Page.loadEventFired', { timeout: 10_000 });
    await session.send('Page.navigate', { url: `data:text/html;base64,${Buffer.from(html).toString('base64')}` });
    await loaded;
    const { data } = await session.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(PUBLIC, 'icon-monochrome.png'), Buffer.from(data, 'base64'));
  } finally {
    connection.close?.();
    await chrome.stop();
  }
}

writeTabIcons();
await writeMonochromeIcon();
const links = await writeLaunchPictures();
console.log(links.join('\n'));
