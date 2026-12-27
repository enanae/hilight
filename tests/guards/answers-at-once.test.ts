// @vitest-environment node
/**
 * Every button shows at once that it was pressed (Ane, 25 Dec 2026: "ensure all button keypress or click actions are
 * immediately responsive"). A button whose press starts work that is waited for (a save, a file, a download) passes it
 * to whileWorking (src/app/while-working.ts), which keeps the button's pressed look until the work is over. Written as
 * `onClick={() => void save()}` or `onClick={async () => ...}`, nothing would show until the work ended.
 */
import { describe, expect, it, vi } from 'vitest';

const { globSync, readFileSync } = await vi.importActual<{
  globSync(pattern: string): string[];
  readFileSync(path: string, encoding: 'utf8'): string;
}>('node:fs');

/**
 * Work that shows itself at once another way: a page turned is drawn by the reader from the press on, and Listen follows
 * voiceWorking (src/app/listen.ts).
 */
const SHOWS_ITSELF = /^(?:reader\.page(?:Forward|Back)|listen)\(/;
const STARTS_WORK = /onClick=\{(?:async\b|[^\n]*?\(\w*\) => void )([^\n]*)/g;

/** The onClick handlers that start work and drop its promise, so that nothing shows while it goes on. */
function silentButtons(code: string): string[] {
  return [...code.matchAll(STARTS_WORK)].filter(([, work = '']) => !SHOWS_ITSELF.test(work)).map(([handler]) => handler);
}

describe('a button that starts work', () => {
  it('is caught in each way its work can be dropped', () => {
    for (const code of ['onClick={() => void save()}', 'onClick={(event) => void save(event)}', 'onClick={async () => {', 'onClick={full ? () => void save() : close}']) {
      expect(silentButtons(code), code).toHaveLength(1);
    }
    for (const code of ['onClick={whileWorking(() => save())}', 'onClick={() => setOpen(true)}', 'onClick={() => void reader.pageForward()}']) {
      expect(silentButtons(code), code).toEqual([]);
    }
  });

  it('shows at once that it was pressed, everywhere in the app', () => {
    const files = globSync('src/**/*.tsx');
    expect(files.length).toBeGreaterThan(50);
    expect(files.flatMap((path) => silentButtons(readFileSync(path, 'utf8')).map((handler) => `${path}: ${handler}`))).toEqual([]);
  });
});
