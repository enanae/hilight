#!/usr/bin/env node
/**
 * Compare two runs of the screenshot tool (screens.mjs) pixel by pixel.
 *
 *   npm run screens:compare -- <before-dir> <after-dir> [--diff <dir>]
 *
 * For every PNG under <before-dir> (phone/ and desktop/) with a file of the same
 * name under <after-dir>, prints the number of pixels whose RGBA differs, and
 * lists the files that are in one run only. With --diff, writes for each file
 * that differs a PNG of the after image with the differing pixels in magenta.
 * Exit code: 0 no differences, 1 some differ, 2 bad arguments.
 *
 * Decodes PNGs with node:zlib (8-bit greyscale, RGB, RGBA, grey+alpha or
 * palette, not interlaced: what Chrome writes); no npm packages.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { deflateSync, inflateSync } from 'node:zlib';

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const CHANNELS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

/** Decode a PNG, given as its file's path or its bytes, into { width, height, rgba } (one byte per channel). */
export function decodePng(source) {
  const data = Buffer.isBuffer(source) ? source : readFileSync(source);
  const path = Buffer.isBuffer(source) ? 'a picture' : source;
  if (!data.subarray(0, 8).equals(SIGNATURE)) throw new Error(`${path}: not a PNG`);
  let width = 0, height = 0, depth = 0, type = 0, interlace = 0, palette = null, alpha = null;
  const idat = [];
  for (let at = 8; at < data.length; ) {
    const length = data.readUInt32BE(at);
    const kind = data.toString('latin1', at + 4, at + 8);
    const body = data.subarray(at + 8, at + 8 + length);
    if (kind === 'IHDR') {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      depth = body[8];
      type = body[9];
      interlace = body[12];
    } else if (kind === 'PLTE') palette = body;
    else if (kind === 'tRNS') alpha = body;
    else if (kind === 'IDAT') idat.push(body);
    else if (kind === 'IEND') break;
    at += 12 + length;
  }
  if (depth !== 8 || interlace !== 0 || !(type in CHANNELS)) throw new Error(`${path}: unsupported PNG (bit depth ${depth}, colour type ${type}, interlace ${interlace})`);
  const channels = CHANNELS[type];
  const stride = width * channels;
  const raw = inflateSync(Buffer.concat(idat));
  const pixels = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const out = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? pixels[out + x - channels] : 0;
      const b = y > 0 ? pixels[out - stride + x] : 0;
      const c = x >= channels && y > 0 ? pixels[out - stride + x - channels] : 0;
      let v = line[x];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      pixels[out + x] = v & 255;
    }
  }
  const rgba = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const s = i * channels, d = i * 4;
    if (type === 6) pixels.copy(rgba, d, s, s + 4);
    else if (type === 2) (rgba[d] = pixels[s], rgba[d + 1] = pixels[s + 1], rgba[d + 2] = pixels[s + 2], rgba[d + 3] = 255);
    else if (type === 0) (rgba[d] = rgba[d + 1] = rgba[d + 2] = pixels[s], rgba[d + 3] = 255);
    else if (type === 4) (rgba[d] = rgba[d + 1] = rgba[d + 2] = pixels[s], rgba[d + 3] = pixels[s + 1]);
    else {
      const p = pixels[s];
      (rgba[d] = palette[p * 3], rgba[d + 1] = palette[p * 3 + 1], rgba[d + 2] = palette[p * 3 + 2], rgba[d + 3] = alpha && p < alpha.length ? alpha[p] : 255);
    }
  }
  return { width, height, rgba };
}

function crc32(buffer) {
  let c = ~0;
  for (const byte of buffer) {
    c ^= byte;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  }
  return ~c >>> 0;
}

function encodePng({ width, height, rgba }) {
  const chunk = (kind, body) => {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(body.length, 0);
    head.write(kind, 4, 'latin1');
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), body])), 0);
    return Buffer.concat([head, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  return Buffer.concat([SIGNATURE, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

/** The number of pixels that differ, and an image marking them (null when none differ or the sizes differ). */
export function comparePngs(beforePath, afterPath) {
  const a = decodePng(beforePath);
  const b = decodePng(afterPath);
  if (a.width !== b.width || a.height !== b.height) return { sizeChanged: `${a.width}×${a.height} → ${b.width}×${b.height}`, differing: a.width * a.height, total: a.width * a.height, mark: null };
  let differing = 0;
  const mark = Buffer.from(b.rgba);
  for (let i = 0; i < a.rgba.length; i += 4) {
    if (a.rgba[i] !== b.rgba[i] || a.rgba[i + 1] !== b.rgba[i + 1] || a.rgba[i + 2] !== b.rgba[i + 2] || a.rgba[i + 3] !== b.rgba[i + 3]) {
      differing++;
      (mark[i] = 255, mark[i + 1] = 0, mark[i + 2] = 255, mark[i + 3] = 255);
    }
  }
  return { differing, total: a.width * a.height, mark: differing ? { width: b.width, height: b.height, rgba: mark } : null };
}

function pngsUnder(dir) {
  const found = [];
  const walk = (d) => {
    for (const name of readdirSync(d).sort()) {
      const path = join(d, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (name.endsWith('.png')) found.push(relative(dir, path));
    }
  };
  walk(dir);
  return found;
}

function main(argv) {
  const dirs = [];
  let diffDir = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--diff') diffDir = argv[++i];
    else dirs.push(argv[i]);
  }
  if (dirs.length !== 2 || dirs.some((d) => !existsSync(d)) || (argv.includes('--diff') && !diffDir)) {
    console.log('Usage: npm run screens:compare -- <before-dir> <after-dir> [--diff <dir>]');
    return 2;
  }
  const [before, after] = dirs;
  const left = pngsUnder(before);
  const right = new Set(pngsUnder(after));
  let changed = 0;
  for (const file of left) {
    if (!right.has(file)) {
      console.log(`${file}: only in ${before}`);
      changed++;
      continue;
    }
    right.delete(file);
    const result = comparePngs(join(before, file), join(after, file));
    if (result.sizeChanged) console.log(`${file}: size changed, ${result.sizeChanged}`);
    else console.log(`${file}: ${result.differing} of ${result.total} pixels differ`);
    if (result.differing) {
      changed++;
      if (diffDir && result.mark) {
        const out = join(diffDir, file);
        mkdirSync(join(out, '..'), { recursive: true });
        writeFileSync(out, encodePng(result.mark));
      }
    }
  }
  for (const file of right) {
    console.log(`${file}: only in ${after}`);
    changed++;
  }
  console.log(`\n${left.length} files compared; ${changed} differ or are missing on one side.`);
  return changed ? 1 : 0;
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = main(process.argv.slice(2));
