/** What stood on the screen at each press of a button, kept in the record for the eye simulation. The reader isn't told. */
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { sceneOnPage } from '../../tools/eye/scene-from-page.mjs';

const FILE = 'scenes.jsonl.gz';

/** The screen before a press, or null when it could not be read: a walk goes on without it. */
export function sceneOfPress(page, { x, y, w, h }) {
  const target = { x: x + w / 2, y: y + h / 2, w, h };
  return sceneOnPage(page, { root: 'html', text: '.hl-word', looks: { target } }).catch(() => null);
}

export class SceneFile {
  constructor(record) {
    this.path = join(record, FILE);
  }

  /** Each line is packed by itself and added to the file, so that a walk that is cut short keeps what it has. */
  add(press, scene) {
    if (scene) appendFileSync(this.path, gzipSync(`${JSON.stringify({ press, scene })}\n`));
  }
}

/** The scenes of a record by the number of their press. */
export function scenesIn(record) {
  const path = join(record, FILE);
  if (!existsSync(path)) return new Map();
  const lines = gunzipSync(readFileSync(path)).toString().trim().split('\n');
  return new Map(lines.map((line) => JSON.parse(line)).map(({ press, scene }) => [press, scene]));
}
