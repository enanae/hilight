// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';

// Typed by hand: the project has no @types/node.
const { readFileSync } = await vi.importActual<{ readFileSync(path: string): Uint8Array }>('node:fs');
const { createHash } = await vi.importActual<{
  createHash(algorithm: string): { update(data: Uint8Array): { digest(encoding: 'hex'): string } };
}>('node:crypto');

const FOLDER = 'public/translation-engine';

/** The SHA-256 that the NOTICE file records for `file`, the line after the file's name. */
function recordedHash(notice: string, file: string): string | undefined {
  const section = notice.split(/\n(?=\S)/).find((part) => part.startsWith(file));
  return section?.match(/SHA-256 ([0-9a-f]{64})/)?.[1];
}

describe('files taken from other projects', () => {
  // A changed vendored file (another release, or one tampered with) must come with a new NOTICE entry saying where it is from.
  it.each(['bergamot-translator-v0.6.0.wasm', 'bergamot-translator-v0.6.0.js'])('%s is the file NOTICE names', (file) => {
    const notice = new TextDecoder().decode(readFileSync(`${FOLDER}/NOTICE`));
    const actual = createHash('sha256').update(readFileSync(`${FOLDER}/${file}`)).digest('hex');
    expect(recordedHash(notice, file)).toBe(actual);
  });
});
